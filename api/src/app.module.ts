import { DynamicModule, Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import type { Redis } from 'ioredis';
import { AnalyticsModule } from './analytics/analytics.module.js';
import { AssetsModule } from './assets/assets.module.js';
import { AuthModule } from './auth/auth.module.js';
import { JwtAuthGuard } from './auth/jwt-auth.guard.js';
import { CollectorHttpModule } from './collector/collector-http.module.js';
import { CollectorModule } from './collector/collector.module.js';
import { isAuthRateLimited, THROTTLE_AUTH, THROTTLE_PUBLIC } from './common/throttle.js';
import { ENV, EnvModule } from './config/env.module.js';
import type { Env } from './config/env.js';
import { EntitlementsModule } from './entitlements/entitlements.module.js';
import { FeatureGuard } from './entitlements/require-feature.js';
import { HealthModule } from './health/health.module.js';
import { PortfoliosModule } from './portfolios/portfolios.module.js';
import { PricesModule } from './prices/prices.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { REDIS, RedisModule } from './redis/redis.module.js';
import { RedisThrottlerStorage } from './redis/redis-throttler.storage.js';
import { TransactionsModule } from './transactions/transactions.module.js';

export type AppOptions = {
  /** false: no price collector at all (e2e tests). Otherwise env.COLLECTOR_MODE decides (worker or http). */
  collector?: boolean;
};

@Module({})
export class AppModule {
  static register(env: Env, options: AppOptions = {}): DynamicModule {
    return {
      module: AppModule,
      imports: [
        EnvModule.forRoot(env),
        RedisModule,
        PrismaModule,
        ThrottlerModule.forRootAsync({
          inject: [ENV, REDIS],
          useFactory: (e: Env, redis: Redis) => ({
            throttlers: [
              {
                name: THROTTLE_PUBLIC,
                ttl: e.THROTTLE_PUBLIC_TTL_SECONDS * 1000,
                limit: e.THROTTLE_PUBLIC_LIMIT,
                skipIf: isAuthRateLimited,
              },
              {
                name: THROTTLE_AUTH,
                ttl: e.THROTTLE_AUTH_TTL_SECONDS * 1000,
                limit: e.THROTTLE_AUTH_LIMIT,
                skipIf: (ctx) => !isAuthRateLimited(ctx),
              },
            ],
            storage: new RedisThrottlerStorage(redis),
          }),
        }),
        EntitlementsModule,
        HealthModule,
        PricesModule,
        AuthModule,
        PortfoliosModule,
        AssetsModule,
        TransactionsModule,
        AnalyticsModule,
        ...(options.collector === false
          ? []
          : [env.COLLECTOR_MODE === 'http' ? CollectorHttpModule : CollectorModule]),
      ],
      // order matters: rate limit, then authentication, then feature access
      providers: [
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_GUARD, useExisting: JwtAuthGuard },
        { provide: APP_GUARD, useExisting: FeatureGuard },
      ],
    };
  }
}
