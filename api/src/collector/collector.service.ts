import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { PrismaService } from '../prisma/prisma.service.js';
import { PricesService } from '../prices/prices.service.js';
import { REDIS } from '../redis/redis.module.js';
import { AppException, ErrorCode } from '../common/errors.js';
import { PRICE_SOURCE_ADAPTER, type PricePoint, type PriceSourceAdapter } from './adapters/price-source.adapter.js';
import { validatePricePoint } from './price-validation.js';

/** Log an alert once this many collection attempts in a row have failed. */
export const ALERT_AFTER_FAILURES = 3;
const FAILURES_KEY = 'collector:consecutive-failures';

export type CollectResult = { fetched: number; inserted: number; rejected: number };

@Injectable()
export class CollectorService {
  private readonly logger = new Logger(CollectorService.name);

  constructor(
    @Inject(PRICE_SOURCE_ADAPTER) private readonly adapter: PriceSourceAdapter,
    private readonly prisma: PrismaService,
    private readonly prices: PricesService,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  /** Fetch, validate and store. Idempotent thanks to the unique (source, productCode, sourceUpdatedAt). */
  collectOnce(): Promise<CollectResult> {
    return this.collectAndStore(() => this.adapter.fetchLatest());
  }

  /** Runner-fetched prices: no outbound source request is made by the API. */
  ingest(points: PricePoint[]): Promise<CollectResult> {
    return this.collectAndStore(() => Promise.resolve(points), true);
  }

  private async collectAndStore(load: () => Promise<PricePoint[]>, submitted = false): Promise<CollectResult> {
    try {
      const points = await load();
      let inserted = 0;
      let rejected = 0;
      for (const p of points) {
        const problems = validatePricePoint(p, await this.prices.lastStored(p.productCode, this.adapter.source));
        if (problems.length > 0) {
          if (submitted) {
            throw new AppException(HttpStatus.UNPROCESSABLE_ENTITY, ErrorCode.ValidationError, 'Rejected submitted price', {
              details: problems.map((message) => ({ path: 'points', message })),
            });
          }
          rejected++;
          this.logger.warn(`Rejected ${this.adapter.source} ${p.productCode} price: ${problems.join('; ')}`);
          continue;
        }
        const { count } = await this.prisma.goldPrice.createMany({
          data: [{ source: this.adapter.source, productCode: p.productCode, buyPrice: p.buyPrice.toString(), sellPrice: p.sellPrice.toString(), sourceUpdatedAt: p.sourceUpdatedAt }],
          skipDuplicates: true,
        });
        inserted += count;
        if (count > 0) await this.prices.invalidate(p.productCode);
        await this.prices.recordCollectorSuccess(p.productCode);
      }
      if (points.length === 0 || rejected === points.length) throw new Error('no valid price points from the source');
      await this.redis.del(FAILURES_KEY).catch(() => undefined);
      this.logger.log(`Collected from ${this.adapter.source}: fetched=${points.length} inserted=${inserted} rejected=${rejected}`);
      return { fetched: points.length, inserted, rejected };
    } catch (e) {
      await this.recordFailure(e);
      throw e;
    }
  }

  private async recordFailure(e: unknown): Promise<void> {
    const failures = await this.redis.incr(FAILURES_KEY).catch(() => ALERT_AFTER_FAILURES);
    const reason = e instanceof Error ? e.message : 'unknown error';
    if (failures >= ALERT_AFTER_FAILURES) {
      // TODO(phase 4): forward to Sentry or equivalent
      this.logger.error(`ALERT: price collection from ${this.adapter.source} failed ${failures} times in a row: ${reason}. Serving the last known price.`);
    } else {
      this.logger.warn(`Price collection from ${this.adapter.source} failed (${failures} in a row): ${reason}`);
    }
  }
}
