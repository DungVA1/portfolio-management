import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ENV } from '../config/env.module.js';
import type { Env } from '../config/env.js';
import { CollectorCoreModule } from './collector-core.module.js';
import { CollectorProcessor, PRICE_QUEUE } from './collector.processor.js';

/** COLLECTOR_MODE=worker: BullMQ schedules PRICE_CRON (and the end-of-day run) in this process. */
@Module({
  imports: [
    BullModule.forRootAsync({
      inject: [ENV],
      useFactory: (env: Env) => ({
        connection: { url: env.REDIS_URL, maxRetriesPerRequest: null },
        prefix: 'bull',
      }),
    }),
    BullModule.registerQueue({ name: PRICE_QUEUE }),
    CollectorCoreModule,
  ],
  providers: [CollectorProcessor],
  exports: [CollectorCoreModule],
})
export class CollectorModule {}
