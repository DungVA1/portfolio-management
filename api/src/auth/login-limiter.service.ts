import { createHash } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { ENV } from '../config/env.module.js';
import type { Env } from '../config/env.js';
import { AppException, ErrorCode } from '../common/errors.js';
import { REDIS } from '../redis/redis.module.js';

/** Per-email login limit, on top of the per-IP auth limit (PLAN.md section 9). */
@Injectable()
export class LoginLimiter {
  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async hit(email: string): Promise<void> {
    // hash so emails are not stored in Redis in clear text
    const key = `login-email:${createHash('sha256').update(email).digest('hex')}`;
    const hits = await this.redis.incr(key).catch(() => 0);
    if (hits === 1) await this.redis.expire(key, this.env.THROTTLE_AUTH_TTL_SECONDS).catch(() => undefined);
    if (hits > this.env.THROTTLE_AUTH_LIMIT) {
      const ttl = await this.redis.ttl(key).catch(() => this.env.THROTTLE_AUTH_TTL_SECONDS);
      throw new AppException(HttpStatus.TOO_MANY_REQUESTS, ErrorCode.RateLimited, 'Too many login attempts, please try again later', {
        retryAfter: Math.max(1, ttl),
      });
    }
  }
}
