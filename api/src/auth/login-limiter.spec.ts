import type { Redis } from 'ioredis';
import { FakeRedis } from '../../test/unit/fake-redis.js';
import type { Env } from '../config/env.js';
import type { AppException } from '../common/errors.js';
import { LoginLimiter } from './login-limiter.service.js';

describe('LoginLimiter (per email)', () => {
  const env = { THROTTLE_AUTH_LIMIT: 3, THROTTLE_AUTH_TTL_SECONDS: 60 } as Env;

  it('allows up to the limit, then returns RATE_LIMITED with retryAfter', async () => {
    const redis = new FakeRedis();
    const limiter = new LoginLimiter(env, redis as unknown as Redis);
    for (let i = 0; i < 3; i++) await limiter.hit('a@example.test');
    const err = (await limiter.hit('a@example.test').catch((e: unknown) => e)) as AppException;
    expect(err.getStatus()).toBe(429);
    expect(err.getResponse()).toMatchObject({ code: 'RATE_LIMITED', retryAfter: 42 });
    await expect(limiter.hit('b@example.test')).resolves.toBeUndefined(); // other emails unaffected
    expect([...redis.store.keys()].join()).not.toContain('a@example.test'); // stored hashed
  });
});
