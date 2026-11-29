import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { dec, money, type Dec } from '../common/decimal.js';
import { AppException, ErrorCode } from '../common/errors.js';
import { luongPriceToChi } from '../common/units.js';
import type { CurrentPrice } from '../analytics/valuation.js';
import type { PricePointLuong } from '../analytics/timeline.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { REDIS } from '../redis/redis.module.js';
import { downsampleDaily, granularityFor, PRICE_RANGES, rangeStart, type Granularity, type PriceRange } from './price-range.js';

export const PRODUCTS = ['SJC_1L'] as const;
export type ProductCode = (typeof PRODUCTS)[number];

/** A price is stale when the collector has not succeeded for this long. */
export const STALE_AFTER_MS = 12 * 3_600_000;
const LATEST_TTL_S = 60;
const HISTORY_TTL_S = 300;

const latestKey = (product: string) => `prices:latest:${product}`;
const historyKey = (product: string, range: PriceRange) => `prices:history:v2:${product}:${range}`;
const lastSuccessKey = (product: string) => `collector:last-success:${product}`;

type StoredLatest = { source: string; buyPrice: string; sellPrice: string; sourceUpdatedAt: string };

export type LatestPriceDto = {
  productCode: string;
  source: string;
  buyPrice: string;
  sellPrice: string;
  buyPricePerChi: string;
  sellPricePerChi: string;
  spread: string;
  spreadPerChi: string;
  sourceUpdatedAt: string;
  lastCheckedAt: string | null;
  stale: boolean;
};

type HistoryPoint = { t: string; buyPrice: string; sellPrice: string };

export type PriceHistoryDto = {
  productCode: string;
  range: PriceRange;
  granularity: Granularity;
  points: HistoryPoint[];
  previousPoint: HistoryPoint | null;
};

/**
 * Pure price data service (PLAN.md section 13: usable as an LLM tool later). Redis is a cache only;
 * on Redis errors it falls back to the database so users always get the last known price.
 */
@Injectable()
export class PricesService {
  private readonly logger = new Logger(PricesService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async latest(product: ProductCode): Promise<LatestPriceDto> {
    const row = await this.cached(latestKey(product), LATEST_TTL_S, () => this.loadLatest(product));
    if (!row) throw new AppException(HttpStatus.SERVICE_UNAVAILABLE, ErrorCode.PriceNotAvailable, 'No price has been collected yet');
    const lastCheckedAt = await this.lastSuccess(product);
    const buy = dec(row.buyPrice);
    const sell = dec(row.sellPrice);
    return {
      productCode: product,
      source: row.source,
      buyPrice: money(buy),
      sellPrice: money(sell),
      buyPricePerChi: money(luongPriceToChi(buy)),
      sellPricePerChi: money(luongPriceToChi(sell)),
      spread: money(sell.minus(buy)),
      spreadPerChi: money(luongPriceToChi(sell.minus(buy))),
      sourceUpdatedAt: row.sourceUpdatedAt,
      lastCheckedAt: lastCheckedAt?.toISOString() ?? null,
      stale: isStale(lastCheckedAt),
    };
  }

  /** Current price per chi for valuation, or null when nothing was ever collected. */
  async currentPrice(product: ProductCode): Promise<CurrentPrice | null> {
    const row = await this.cached(latestKey(product), LATEST_TTL_S, () => this.loadLatest(product));
    if (!row) return null;
    return {
      buyPricePerChi: luongPriceToChi(dec(row.buyPrice)),
      sellPricePerChi: luongPriceToChi(dec(row.sellPrice)),
      sourceUpdatedAt: new Date(row.sourceUpdatedAt),
      stale: isStale(await this.lastSuccess(product)),
    };
  }

  async history(product: ProductCode, range: PriceRange, now = new Date()): Promise<PriceHistoryDto> {
    const history = await this.cached(historyKey(product, range), HISTORY_TTL_S, async () => {
      const from = rangeStart(range, now);
      const select = { buyPrice: true, sellPrice: true, sourceUpdatedAt: true } as const;
      const [before, rows] = await Promise.all([
        from
          ? this.prisma.goldPrice.findFirst({
              where: { productCode: product, sourceUpdatedAt: { lt: from } },
              orderBy: { sourceUpdatedAt: 'desc' },
              select,
            })
          : null,
        this.prisma.goldPrice.findMany({
          where: { productCode: product, ...(from ? { sourceUpdatedAt: { gte: from } } : {}) },
          orderBy: { sourceUpdatedAt: 'asc' },
          select,
        }),
      ]);
      const sampled = granularityFor(range) === 'daily' ? downsampleDaily(rows, (r) => r.sourceUpdatedAt) : rows;
      const toPoint = (r: (typeof rows)[number]): HistoryPoint => ({
        t: r.sourceUpdatedAt.toISOString(),
        buyPrice: money(r.buyPrice),
        sellPrice: money(r.sellPrice),
      });
      return { points: sampled.map(toPoint), previousPoint: before ? toPoint(before) : null };
    });
    return {
      productCode: product, range, granularity: granularityFor(range),
      points: history?.points ?? [], previousPoint: history?.previousPoint ?? null,
    };
  }

  /** Price points from `from` (plus the last one before it) for portfolio timelines. */
  async pointsForTimeline(product: ProductCode, from: Date | null): Promise<PricePointLuong[]> {
    const select = { buyPrice: true, sellPrice: true, sourceUpdatedAt: true } as const;
    const [before, rows] = await Promise.all([
      from
        ? this.prisma.goldPrice.findFirst({
            where: { productCode: product, sourceUpdatedAt: { lt: from } },
            orderBy: { sourceUpdatedAt: 'desc' },
            select,
          })
        : null,
      this.prisma.goldPrice.findMany({
        where: { productCode: product, ...(from ? { sourceUpdatedAt: { gte: from } } : {}) },
        orderBy: { sourceUpdatedAt: 'asc' },
        select,
      }),
    ]);
    return [...(before ? [before] : []), ...rows].map((r) => ({ t: r.sourceUpdatedAt, buyPrice: dec(r.buyPrice), sellPrice: dec(r.sellPrice) }));
  }

  async lastStored(product: string, source: string): Promise<{ buyPrice: Dec; sellPrice: Dec } | null> {
    const row = await this.prisma.goldPrice.findFirst({
      where: { productCode: product, source },
      orderBy: { sourceUpdatedAt: 'desc' },
      select: { buyPrice: true, sellPrice: true },
    });
    return row ? { buyPrice: dec(row.buyPrice), sellPrice: dec(row.sellPrice) } : null;
  }

  async recordCollectorSuccess(product: string, at = new Date()): Promise<void> {
    await this.redis.set(lastSuccessKey(product), at.toISOString()).catch((e: unknown) => this.warn('record success', e));
  }

  async invalidate(product: string): Promise<void> {
    const keys = [latestKey(product), ...PRICE_RANGES.map((r) => historyKey(product, r))];
    await this.redis.del(...keys).catch((e: unknown) => this.warn('invalidate', e));
  }

  private async loadLatest(product: string): Promise<StoredLatest | null> {
    const row = await this.prisma.goldPrice.findFirst({
      where: { productCode: product },
      orderBy: { sourceUpdatedAt: 'desc' },
    });
    return row
      ? { source: row.source, buyPrice: row.buyPrice.toString(), sellPrice: row.sellPrice.toString(), sourceUpdatedAt: row.sourceUpdatedAt.toISOString() }
      : null;
  }

  private async lastSuccess(product: string): Promise<Date | null> {
    const v = await this.redis.get(lastSuccessKey(product)).catch(() => null);
    return v ? new Date(v) : null;
  }

  private async cached<T>(key: string, ttlSeconds: number, load: () => Promise<T | null>): Promise<T | null> {
    const hit = await this.redis.get(key).catch((e: unknown) => {
      this.warn('cache read', e);
      return null;
    });
    if (hit) return JSON.parse(hit) as T;
    const value = await load();
    if (value !== null) {
      await this.redis.set(key, JSON.stringify(value), 'EX', ttlSeconds).catch((e: unknown) => this.warn('cache write', e));
    }
    return value;
  }

  private warn(op: string, e: unknown) {
    this.logger.warn(`Redis ${op} failed: ${e instanceof Error ? e.message : 'unknown error'}`);
  }
}

export function isStale(lastCheckedAt: Date | null, now = new Date()): boolean {
  return !lastCheckedAt || now.getTime() - lastCheckedAt.getTime() > STALE_AFTER_MS;
}
