// The ONLY place in the api that reads process.env (PLAN.md section 4).
// Every variable is declared and validated here; the rest of the app receives the typed `Env` object.
import { existsSync } from 'node:fs';
import { CronExpressionParser } from 'cron-parser';
import { config as loadDotEnv } from 'dotenv';
import { z } from 'zod';

const SENSITIVE_NAME = /(SECRET|PASSWORD|TOKEN|KEY)/;
const URL_WITH_CREDENTIALS = new Set(['DATABASE_URL', 'REDIS_URL']);

export function isValidTimeZone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function isValidCron(expr: string): boolean {
  if (expr.trim().split(/\s+/).length !== 5) return false;
  try {
    CronExpressionParser.parse(expr);
    return true;
  } catch {
    return false;
  }
}

const bool = z.enum(['true', 'false'], { error: 'must be "true" or "false"' }).transform((v) => v === 'true');
const intFromString = (min: number, max?: number) => {
  let n = z.coerce.number({ error: 'must be an integer' }).int('must be an integer').min(min, `must be >= ${min}`);
  if (max !== undefined) n = n.max(max, `must be <= ${max}`);
  return n;
};
const port = intFromString(1, 65535);
const positiveInt = intFromString(1);
const duration = z.string().regex(/^\d+(ms|s|m|h|d)$/, 'must look like 15m, 1h or 30d');
const secret = z.string({ error: 'is required' }).min(32, 'must be at least 32 characters');
const requiredUrl = z.url({ error: 'must be a valid URL' });
const PLACEHOLDERS = /(change.?me|replace.?me|secret|password|example|test|default)/i;

/** Price sources that have an adapter in src/collector/adapters. */
export const PRICE_SOURCES = ['btmc'] as const;

export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: port.default(3001),
    TIMEZONE: z.string().refine(isValidTimeZone, 'must be a valid IANA time zone').default('Asia/Ho_Chi_Minh'),

    DATABASE_URL: requiredUrl.refine((u) => /^postgres(ql)?:\/\//.test(u), 'must be a postgres:// URL'),
    REDIS_URL: requiredUrl.refine((u) => /^rediss?:\/\//.test(u), 'must be a redis:// URL'),
    WEB_ORIGIN: requiredUrl,

    JWT_ACCESS_SECRET: secret,
    JWT_REFRESH_SECRET: secret,
    JWT_ACCESS_TTL: duration.default('15m'),
    JWT_REFRESH_TTL: duration.default('30d'),

    THROTTLE_PUBLIC_LIMIT: positiveInt.default(60),
    THROTTLE_PUBLIC_TTL_SECONDS: positiveInt.default(60),
    THROTTLE_AUTH_LIMIT: positiveInt.default(10),
    THROTTLE_AUTH_TTL_SECONDS: positiveInt.default(60),

    // zod 4: .default() supplies the OUTPUT value (after transform)
    TRUST_PROXY: bool.default(false),
    BILLING_ENABLED: bool.default(false),

    PRICE_SOURCE: z.enum(PRICE_SOURCES).default('btmc'),
    PRICE_CRON: z.string().refine(isValidCron, 'must be a valid 5-field cron expression').default('*/30 8-18 * * *'),
    // worker: BullMQ schedules PRICE_CRON in this process (long-running server, Docker).
    // http: no scheduler; an external scheduler calls POST /internal/collect with COLLECT_SECRET (serverless, Vercel).
    COLLECTOR_MODE: z.enum(['worker', 'http']).default('worker'),
    COLLECT_SECRET: secret.optional(),
  })
  .superRefine((env, ctx) => {
    if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
      ctx.addIssue({ code: 'custom', path: ['JWT_REFRESH_SECRET'], message: 'must differ from JWT_ACCESS_SECRET' });
    }
    if (env.COLLECTOR_MODE === 'http' && !env.COLLECT_SECRET) {
      ctx.addIssue({ code: 'custom', path: ['COLLECT_SECRET'], message: 'is required when COLLECTOR_MODE=http' });
    }
    if (env.NODE_ENV === 'production') {
      for (const k of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET', 'COLLECT_SECRET'] as const) {
        const value = env[k];
        if (value && PLACEHOLDERS.test(value)) {
          ctx.addIssue({ code: 'custom', path: [k], message: 'looks like a placeholder, generate a random value' });
        }
      }
      if (!env.WEB_ORIGIN.startsWith('https://')) {
        ctx.addIssue({ code: 'custom', path: ['WEB_ORIGIN'], message: 'must use https in production' });
      }
    }
  });

export type Env = z.infer<typeof envSchema>;

export type EnvParseResult = { success: true; env: Env } | { success: false; errors: string[] };

/** Pure parse: never throws, never includes values in the error lines. */
export function parseEnv(source: Record<string, string | undefined>): EnvParseResult {
  // empty strings are treated as missing; unknown variables are ignored by z.object()
  const cleaned = Object.fromEntries(
    Object.entries(source).filter((entry): entry is [string, string] => entry[1] !== undefined && entry[1] !== ''),
  );
  const result = envSchema.safeParse(cleaned);
  if (result.success) return { success: true, env: result.data };
  const errors = result.error.issues.map((issue) => {
    const name = issue.path.join('.') || '(root)';
    const missing = issue.code === 'invalid_type' && cleaned[name] === undefined;
    return `${name}: ${missing ? 'is required' : sanitiseMessage(name, issue.message, cleaned)}`;
  });
  return { success: false, errors };
}

/** Defensive: strip any echo of a value from a message (zod messages normally do not include input). */
function sanitiseMessage(name: string, message: string, source: Record<string, string>): string {
  const value = source[name];
  if (!value) return message;
  if (SENSITIVE_NAME.test(name) || URL_WITH_CREDENTIALS.has(name) || message.includes(value)) {
    return message.split(value).join('[redacted]');
  }
  return message;
}

export function formatEnvErrors(errors: string[]): string {
  return `Invalid environment configuration:\n${errors.map((e) => `  - ${e}`).join('\n')}`;
}

/**
 * Load api/.env for local development (if the file exists), then validate process.env.
 * Existing environment variables win over the file. Exits with code 1 on invalid config.
 */
export function loadEnv(source?: Record<string, string | undefined>): Env {
  if (!source && existsSync('.env')) loadDotEnv({ path: '.env', quiet: true });
  const result = parseEnv(source ?? process.env);
  if (!result.success) {
    console.error(formatEnvErrors(result.errors));
    process.exit(1);
  }
  return result.env;
}

/** Database initialization needs only DATABASE_URL, before the rest of the API is configured. */
export function loadDatabaseEnv(source?: Record<string, string | undefined>): Pick<Env, 'DATABASE_URL'> {
  if (!source && existsSync('.env')) loadDotEnv({ path: '.env', quiet: true });
  const result = z.object({ DATABASE_URL: envSchema.shape.DATABASE_URL }).safeParse(source ?? process.env);
  if (!result.success) {
    console.error(formatEnvErrors(['DATABASE_URL: must be a valid postgres:// or postgresql:// URL']));
    process.exit(1);
  }
  return result.data;
}
