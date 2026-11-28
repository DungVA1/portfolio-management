import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { ENV } from '../config/env.module.js';
import type { Env } from '../config/env.js';
import { PricesModule } from '../prices/prices.module.js';
import { createPriceSourceAdapter } from './adapters/index.js';
import { PRICE_SOURCE_ADAPTER } from './adapters/price-source.adapter.js';
import { CollectorProcessor, PRICE_QUEUE } from './collector.processor.js';
import { CollectorService } from './collector.service.js';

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
    PricesModule,
  ],
  providers: [
    { provide: PRICE_SOURCE_ADAPTER, inject: [ENV], useFactory: (env: Env) => createPriceSourceAdapter(env.PRICE_SOURCE) },
    CollectorService,
    CollectorProcessor,
  ],
  exports: [CollectorService],
})
export class CollectorModule {}
