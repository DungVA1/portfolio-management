import { existsSync, readFileSync } from 'node:fs';
import { parse } from 'dotenv';
import { parseEnv, type Env } from '../../src/config/env.js';

/**
 * Test configuration derived from api/.env (local) without touching process.env:
 * same server, database "<name>_test", Redis database 15, low auth rate limits.
 */
export function testEnvSource(): Record<string, string> {
  const file = new URL('../../.env', import.meta.url);
  if (!existsSync(file)) throw new Error('api/.env is required for e2e tests (copy .env.example)');
  const base = parse(readFileSync(file));
  const db = new URL(base.DATABASE_URL ?? '');
  db.pathname = `${db.pathname.replace(/\/$/, '').replace(/_test$/, '')}_test`;
  const redis = new URL(base.REDIS_URL ?? '');
  redis.pathname = '/15';
  return {
    ...base,
    NODE_ENV: 'test',
    DATABASE_URL: db.toString(),
    REDIS_URL: redis.toString(),
    WEB_ORIGIN: 'http://localhost:3000',
    THROTTLE_AUTH_LIMIT: '5',
    THROTTLE_AUTH_TTL_SECONDS: '60',
    THROTTLE_PUBLIC_LIMIT: '30',
    THROTTLE_PUBLIC_TTL_SECONDS: '60',
  };
}

export function testEnv(overrides: Record<string, string> = {}): Env {
  const r = parseEnv({ ...testEnvSource(), ...overrides });
  if (!r.success) throw new Error(`Invalid test env:\n${r.errors.join('\n')}`);
  if (!new URL(r.env.DATABASE_URL).pathname.endsWith('_test')) throw new Error('Refusing to run e2e tests on a non-test database');
  return r.env;
}
