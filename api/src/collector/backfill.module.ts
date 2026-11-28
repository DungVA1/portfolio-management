import { DynamicModule, Module } from '@nestjs/common';
import { ENV, EnvModule } from '../config/env.module.js';
import type { Env } from '../config/env.js';
import { PricesModule } from '../prices/prices.module.js';
import { PrismaModule } from '../prisma/prisma.module.js';
import { RedisModule } from '../redis/redis.module.js';
import { createPriceSourceAdapter } from './adapters/index.js';
import { PRICE_SOURCE_ADAPTER } from './adapters/price-source.adapter.js';
import { BackfillService } from './backfill.service.js';

/** Minimal module for the backfill CLI: no HTTP server, no scheduler. */
@Module({})
export class BackfillModule {
  static register(env: Env): DynamicModule {
    return {
      module: BackfillModule,
      imports: [EnvModule.forRoot(env), RedisModule, PrismaModule, PricesModule],
      providers: [{ provide: PRICE_SOURCE_ADAPTER, inject: [ENV], useFactory: (e: Env) => createPriceSourceAdapter(e.PRICE_SOURCE) }, BackfillService],
    };
  }
}
