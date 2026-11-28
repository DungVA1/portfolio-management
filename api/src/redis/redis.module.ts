import { Global, Inject, Injectable, Module, OnApplicationShutdown } from '@nestjs/common';
import { Redis } from 'ioredis';
import { ENV } from '../config/env.module.js';
import type { Env } from '../config/env.js';
import { redisOptionsFromUrl } from './redis-url.js';

export const REDIS = Symbol('REDIS');

@Injectable()
class RedisShutdown implements OnApplicationShutdown {
  constructor(@Inject(REDIS) private readonly redis: Redis) {}
  async onApplicationShutdown(): Promise<void> {
    await this.redis.quit().catch(() => undefined);
  }
}

/** Shared Redis client for cache, rate-limit counters and small state. */
@Global()
@Module({
  providers: [
    {
      provide: REDIS,
      inject: [ENV],
      useFactory: (env: Env) => new Redis(redisOptionsFromUrl(env.REDIS_URL, { lazyConnect: false, maxRetriesPerRequest: 3 })),
    },
    RedisShutdown,
  ],
  exports: [REDIS],
})
export class RedisModule {}
