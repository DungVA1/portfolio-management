import { Module } from '@nestjs/common';
import { ENV } from '../config/env.module.js';
import type { Env } from '../config/env.js';
import { PricesModule } from '../prices/prices.module.js';
import { createPriceSourceAdapter } from './adapters/index.js';
import { PRICE_SOURCE_ADAPTER } from './adapters/price-source.adapter.js';
import { CollectorService } from './collector.service.js';

/** Fetch + validate + store, without any scheduler. Used by the BullMQ worker and the HTTP trigger. */
@Module({
  imports: [PricesModule],
  providers: [
    { provide: PRICE_SOURCE_ADAPTER, inject: [ENV], useFactory: (env: Env) => createPriceSourceAdapter(env.PRICE_SOURCE) },
    CollectorService,
  ],
  exports: [CollectorService],
})
export class CollectorCoreModule {}
