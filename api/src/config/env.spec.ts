import { readFileSync } from 'node:fs';
import { parse as parseDotEnv } from 'dotenv';
import { envSchema, formatEnvErrors, isValidCron, loadEnv, parseEnv } from './env.js';

const ACCESS = 'a'.repeat(40) + 'Xq9Lr2Vt';
const REFRESH = 'b'.repeat(40) + 'Mz7Kp3Wn';

const valid = (): Record<string, string> => ({
  DATABASE_URL: 'postgresql://user:dbpass123@localhost:5432/portfolios?schema=public',
  REDIS_URL: 'redis://:redispass456@localhost:6379',
  WEB_ORIGIN: 'http://localhost:3000',
  JWT_ACCESS_SECRET: ACCESS,
  JWT_REFRESH_SECRET: REFRESH,
});

function errorsOf(source: Record<string, string | undefined>): string[] {
  const r = parseEnv(source);
  if (r.success) throw new Error('expected failure');
  return r.errors;
}

describe('api env schema', () => {
  it('accepts a valid config and applies defaults', () => {
    const r = parseEnv(valid());
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.env).toMatchObject({
      NODE_ENV: 'development',
      PORT: 3001,
      TIMEZONE: 'Asia/Ho_Chi_Minh',
      JWT_ACCESS_TTL: '15m',
      JWT_REFRESH_TTL: '30d',
      THROTTLE_PUBLIC_LIMIT: 60,
      TRUST_PROXY: false,
      BILLING_ENABLED: false,
      PRICE_SOURCE: 'btmc',
      PRICE_CRON: '*/30 8-18 * * *',
    });
  });

  it('uses the configured TIMEZONE for scheduling', () => {
    const r = parseEnv({ ...valid(), TIMEZONE: 'UTC' });
    expect(r.success && r.env.TIMEZONE).toBe('UTC');
  });

  it.each(['DATABASE_URL', 'REDIS_URL', 'WEB_ORIGIN', 'JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'])(
    'reports %s as required when missing',
    (name) => {
      const src = valid();
      delete src[name];
      expect(errorsOf(src)).toContain(`${name}: is required`);
    },
  );

  it('treats empty strings as missing', () => {
    expect(errorsOf({ ...valid(), DATABASE_URL: '' })).toContain('DATABASE_URL: is required');
  });

  it('lists all problems at once', () => {
    const errors = errorsOf({});
    expect(errors.length).toBeGreaterThanOrEqual(5);
  });

  it('rejects malformed URLs and wrong schemes', () => {
    expect(errorsOf({ ...valid(), WEB_ORIGIN: 'not a url' }).join()).toMatch(/WEB_ORIGIN: must be a valid URL/);
    expect(errorsOf({ ...valid(), DATABASE_URL: 'mysql://u:p@h/db' }).join()).toMatch(/DATABASE_URL: must be a postgres/);
    expect(errorsOf({ ...valid(), REDIS_URL: 'http://h:6379' }).join()).toMatch(/REDIS_URL: must be a redis/);
  });

  it('rejects non-numeric, fractional and out-of-range ports', () => {
    expect(errorsOf({ ...valid(), PORT: 'abc' }).join()).toMatch(/PORT/);
    expect(errorsOf({ ...valid(), PORT: '30.5' }).join()).toMatch(/PORT: must be an integer/);
    expect(errorsOf({ ...valid(), PORT: '70000' }).join()).toMatch(/PORT: must be <= 65535/);
    expect(errorsOf({ ...valid(), THROTTLE_AUTH_LIMIT: '0' }).join()).toMatch(/THROTTLE_AUTH_LIMIT: must be >= 1/);
  });

  it('parses booleans strictly: "false" is false', () => {
    const r = parseEnv({ ...valid(), TRUST_PROXY: 'false', BILLING_ENABLED: 'true' });
    expect(r.success && r.env.TRUST_PROXY).toBe(false);
    expect(r.success && r.env.BILLING_ENABLED).toBe(true);
    expect(errorsOf({ ...valid(), TRUST_PROXY: 'yes' }).join()).toMatch(/TRUST_PROXY: must be "true" or "false"/);
    expect(errorsOf({ ...valid(), TRUST_PROXY: '1' }).join()).toMatch(/TRUST_PROXY/);
  });

  it('rejects short and equal JWT secrets', () => {
    expect(errorsOf({ ...valid(), JWT_ACCESS_SECRET: 'short' }).join()).toMatch(
      /JWT_ACCESS_SECRET: must be at least 32 characters/,
    );
    expect(errorsOf({ ...valid(), JWT_REFRESH_SECRET: ACCESS }).join()).toMatch(
      /JWT_REFRESH_SECRET: must differ from JWT_ACCESS_SECRET/,
    );
  });

  it('validates durations, time zone, cron and price source', () => {
    expect(errorsOf({ ...valid(), JWT_ACCESS_TTL: '15 minutes' }).join()).toMatch(/JWT_ACCESS_TTL/);
    expect(errorsOf({ ...valid(), TIMEZONE: 'Mars/Olympus' }).join()).toMatch(/TIMEZONE: must be a valid IANA time zone/);
    expect(errorsOf({ ...valid(), PRICE_CRON: '* * *' }).join()).toMatch(/PRICE_CRON/);
    expect(errorsOf({ ...valid(), PRICE_CRON: '99 * * * *' }).join()).toMatch(/PRICE_CRON/);
    expect(errorsOf({ ...valid(), PRICE_SOURCE: 'sjc' }).join()).toMatch(/PRICE_SOURCE/);
    expect(isValidCron('*/30 8-18 * * *')).toBe(true);
  });

  it('production rejects placeholder secrets and an http origin', () => {
    const errors = errorsOf({
      ...valid(),
      NODE_ENV: 'production',
      JWT_ACCESS_SECRET: 'change-me-change-me-change-me-change-me',
      WEB_ORIGIN: 'http://app.example.com',
    });
    expect(errors).toContain('JWT_ACCESS_SECRET: looks like a placeholder, generate a random value');
    expect(errors).toContain('WEB_ORIGIN: must use https in production');
    const ok = parseEnv({ ...valid(), NODE_ENV: 'production', WEB_ORIGIN: 'https://app.example.com' });
    expect(ok.success).toBe(true);
  });

  it('never prints secret values or connection URLs', () => {
    const src = {
      ...valid(),
      JWT_ACCESS_SECRET: 'tooShortSecretValue',
      JWT_REFRESH_SECRET: 'tooShortSecretValue',
      DATABASE_URL: 'mysql://user:dbpass123@localhost/db',
      REDIS_URL: 'http://:redispass456@localhost',
    };
    const output = formatEnvErrors(errorsOf(src));
    for (const secretValue of ['tooShortSecretValue', 'dbpass123', 'redispass456', 'mysql://', 'http://:']) {
      expect(output).not.toContain(secretValue);
    }
  });

  it('loadEnv exits with code 1 and prints names only', () => {
    const exit = vi.spyOn(process, 'exit').mockImplementation(() => undefined as never);
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    loadEnv({ ...valid(), JWT_ACCESS_SECRET: 'leakyValue' });
    expect(exit).toHaveBeenCalledWith(1);
    const printed = error.mock.calls.flat().join('\n');
    expect(printed).toContain('JWT_ACCESS_SECRET');
    expect(printed).not.toContain('leakyValue');
    exit.mockRestore();
    error.mockRestore();
  });
});

describe('api .env.example', () => {
  const example = parseDotEnv(readFileSync(new URL('../../.env.example', import.meta.url)));
  const schemaKeys = Object.keys(envSchema.shape).sort();

  it('declares exactly the schema keys', () => {
    expect(Object.keys(example).sort()).toEqual(schemaKeys);
  });

  it('has empty or obviously fake secrets', () => {
    for (const [key, value] of Object.entries(example)) {
      if (/(SECRET|PASSWORD|TOKEN|KEY)/.test(key)) expect(value).toBe('');
    }
    for (const key of ['DATABASE_URL', 'REDIS_URL']) {
      expect(example[key]).toContain('REPLACE_ME');
    }
  });

  it('documents the same defaults as the schema', () => {
    const parsedDefaults = parseEnv(valid());
    if (!parsedDefaults.success) throw new Error('valid() must parse');
    const defaults: Record<string, string | number | boolean | undefined> = parsedDefaults.env;
    const required = new Set(Object.keys(valid()));
    for (const key of schemaKeys) {
      if (required.has(key)) continue;
      expect(example[key], key).toBe(defaults[key] === undefined ? '' : String(defaults[key])); // optional, no default: left empty
    }
  });
});

describe('collector mode', () => {
  const COLLECT = 'c'.repeat(40) + 'Hs8Qd1Yf';
  it('defaults to the in-process BullMQ worker', () => {
    const r = parseEnv(valid());
    expect(r.success && r.env.COLLECTOR_MODE).toBe('worker');
  });
  it('http mode requires a COLLECT_SECRET of at least 32 characters', () => {
    expect(errorsOf({ ...valid(), COLLECTOR_MODE: 'http' })).toContain('COLLECT_SECRET: is required when COLLECTOR_MODE=http');
    expect(errorsOf({ ...valid(), COLLECTOR_MODE: 'http', COLLECT_SECRET: 'short' })).toEqual(['COLLECT_SECRET: must be at least 32 characters']);
    expect(parseEnv({ ...valid(), COLLECTOR_MODE: 'http', COLLECT_SECRET: COLLECT }).success).toBe(true);
  });
  it('rejects a placeholder COLLECT_SECRET in production', () => {
    const prod = { ...valid(), NODE_ENV: 'production', WEB_ORIGIN: 'https://app.example.org', COLLECTOR_MODE: 'http' };
    expect(errorsOf({ ...prod, COLLECT_SECRET: 'replace-me-'.repeat(4) })).toContain('COLLECT_SECRET: looks like a placeholder, generate a random value');
  });
});
