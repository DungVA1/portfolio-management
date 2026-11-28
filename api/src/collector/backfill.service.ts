import { Inject, Injectable, Logger } from '@nestjs/common';
import { fromVnWallClock, vnDayKey } from '../common/timezone.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { PricesService } from '../prices/prices.service.js';
import { PRICE_SOURCE_ADAPTER, PriceSourceError, type PriceSourceAdapter } from './adapters/price-source.adapter.js';
import { planBackfill, type BackfillPlan } from './backfill.js';

export type BackfillResult = BackfillPlan & { inserted: number; alreadyStored: number; fetchFailures: { day: string; error: string }[] };

/** One-off history import (PLAN.md section 7: "Provide a one-off backfill command"). Idempotent. */
@Injectable()
export class BackfillService {
  private readonly logger = new Logger(BackfillService.name);

  constructor(
    @Inject(PRICE_SOURCE_ADAPTER) private readonly adapter: PriceSourceAdapter,
    private readonly prisma: PrismaService,
    private readonly prices: PricesService,
  ) {}

  async run(from: string, to: string, opts: { dryRun?: boolean } = {}): Promise<BackfillResult> {
    if (!this.adapter.fetchHistory || !this.adapter.historySource) {
      throw new PriceSourceError(`Source ${this.adapter.source} does not provide history`);
    }
    const historySource = this.adapter.historySource;
    const fetchFailures: { day: string; error: string }[] = [];
    const storedDays = await this.storedDays(from, to);
    if (storedDays.size) this.logger.log(`${storedDays.size} day(s) in range already have prices; not requesting them again`);
    const points = await this.adapter.fetchHistory(from, to, (day, point, error) => {
      if (point) this.logger.log(`${day}: buy ${point.buyPrice.toString()} / sell ${point.sellPrice.toString()} VND per luong`);
      else {
        fetchFailures.push({ day, error: error ?? 'unknown error' });
        this.logger.warn(`${day}: skipped (${error ?? 'unknown error'})`);
      }
    }, storedDays);

    const productCodes = [...new Set(points.map((p) => p.productCode))];
    const result: BackfillResult = { accepted: [], skipped: [], rejected: [], inserted: 0, alreadyStored: storedDays.size, fetchFailures };
    for (const productCode of productCodes) {
      const productPoints = points.filter((p) => p.productCode === productCode);
      const first = productPoints.reduce((min, p) => (p.sourceUpdatedAt < min ? p.sourceUpdatedAt : min), productPoints[0]!.sourceUpdatedAt);
      const last = productPoints.reduce((max, p) => (p.sourceUpdatedAt > max ? p.sourceUpdatedAt : max), first);
      // days in range that the live collector already recorded (real timestamps win)
      const collected = await this.prisma.goldPrice.findMany({
        where: { productCode, source: this.adapter.source, sourceUpdatedAt: { gte: new Date(first.getTime() - 86_400_000), lte: new Date(last.getTime() + 86_400_000) } },
        select: { sourceUpdatedAt: true },
      });
      const previous = await this.prisma.goldPrice.findFirst({
        where: { productCode, sourceUpdatedAt: { lt: first } },
        orderBy: { sourceUpdatedAt: 'desc' },
        select: { buyPrice: true, sellPrice: true },
      });
      const plan = planBackfill(productPoints, new Set(collected.map((c) => vnDayKey(c.sourceUpdatedAt))), previous);
      result.accepted.push(...plan.accepted);
      result.skipped.push(...plan.skipped);
      result.rejected.push(...plan.rejected);
      for (const r of plan.rejected) this.logger.warn(`${r.day}: rejected (${r.problems.join('; ')})`);

      if (!opts.dryRun && plan.accepted.length) {
        const { count } = await this.prisma.goldPrice.createMany({
          data: plan.accepted.map((p) => ({ source: historySource, productCode, buyPrice: p.buyPrice.toString(), sellPrice: p.sellPrice.toString(), sourceUpdatedAt: p.sourceUpdatedAt })),
          skipDuplicates: true,
        });
        result.inserted += count;
        await this.prices.invalidate(productCode);
      }
    }
    return result;
  }

  /** Vietnam calendar days in [from, to] that already have any stored price (any source). */
  private async storedDays(from: string, to: string): Promise<Set<string>> {
    const [fy, fm, fd] = from.split('-').map(Number) as [number, number, number];
    const [ty, tm, td] = to.split('-').map(Number) as [number, number, number];
    const rows = await this.prisma.goldPrice.findMany({
      where: { sourceUpdatedAt: { gte: fromVnWallClock(fy, fm, fd, 0, 0), lt: fromVnWallClock(ty, tm, td + 1, 0, 0) } },
      select: { sourceUpdatedAt: true },
    });
    return new Set(rows.map((r) => vnDayKey(r.sourceUpdatedAt)));
  }
}
