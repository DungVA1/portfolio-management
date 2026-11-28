import { InjectQueue, Processor, WorkerHost } from '@nestjs/bullmq';
import { Inject, Logger, OnApplicationBootstrap } from '@nestjs/common';
import type { Job, Queue } from 'bullmq';
import { ENV } from '../config/env.module.js';
import type { Env } from '../config/env.js';
import { CollectorService } from './collector.service.js';

export const PRICE_QUEUE = 'prices';
export const COLLECT_JOB = 'collect';
/** End-of-day snapshot, Vietnam time (PLAN.md section 7). */
export const EOD_CRON = '55 23 * * *';

const JOB_OPTS = {
  attempts: 3,
  backoff: { type: 'exponential' as const, delay: 60_000 },
  removeOnComplete: 100,
  removeOnFail: 500,
};

@Processor(PRICE_QUEUE, { concurrency: 1 })
export class CollectorProcessor extends WorkerHost implements OnApplicationBootstrap {
  private readonly logger = new Logger(CollectorProcessor.name);

  constructor(
    private readonly collector: CollectorService,
    @InjectQueue(PRICE_QUEUE) private readonly queue: Queue,
    @Inject(ENV) private readonly env: Env,
  ) {
    super();
  }

  async onApplicationBootstrap(): Promise<void> {
    // upsert is idempotent, so several api instances can run this safely
    await this.queue.upsertJobScheduler('collect-prices', { pattern: this.env.PRICE_CRON, tz: this.env.TIMEZONE }, { name: COLLECT_JOB, opts: JOB_OPTS });
    await this.queue.upsertJobScheduler('collect-prices-eod', { pattern: EOD_CRON, tz: this.env.TIMEZONE }, { name: COLLECT_JOB, opts: JOB_OPTS });
    // one run at startup (deduplicated per 10 minutes across instances) so a fresh install has data
    const bucket = Math.floor(Date.now() / 600_000);
    await this.queue.add(COLLECT_JOB, {}, { ...JOB_OPTS, jobId: `startup-${bucket}` });
    this.logger.log(`Price collection scheduled: "${this.env.PRICE_CRON}" and "${EOD_CRON}" (${this.env.TIMEZONE})`);
  }

  async process(job: Job): Promise<unknown> {
    if (job.name !== COLLECT_JOB) return null;
    return this.collector.collectOnce();
  }
}
