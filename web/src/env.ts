/**
 * The ONLY module in the web app that reads `process.env` (PLAN.md section 4).
 *
 * - Client values (`NEXT_PUBLIC_*`) are inlined by Next.js at build time, so each one is referenced as
 *   a literal `process.env.NEXT_PUBLIC_...` expression below (never through a dynamic key).
 * - Server values are parsed lazily by `getServerEnv()`, which refuses to run in the browser. The
 *   browser bundle never receives server values: Next.js only inlines `NEXT_PUBLIC_*` variables.
 * - Validation errors list every problem as `NAME: reason` and never include the value.
 *
 * This file is imported by next.config.ts (build-time validation of the client env) and by
 * instrumentation.ts (start-time validation of the server env).
 */
import { z } from 'zod';

type Source = Record<string, string | undefined>;

const httpUrl = z
  .url({ protocol: /^https?$/, error: 'must be an http:// or https:// URL' })
  .transform((u) => u.replace(/\/+$/, ''));

const port = z.coerce
  .number({ error: 'must be an integer between 1 and 65535' })
  .int('must be an integer between 1 and 65535')
  .min(1, 'must be an integer between 1 and 65535')
  .max(65535, 'must be an integer between 1 and 65535');

export const clientEnvSchema = z.object({
  NEXT_PUBLIC_API_URL: httpUrl,
});

export const serverEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: port.default(3000),
  INTERNAL_API_URL: httpUrl,
  /** Build-time (next.config rewrites): proxy /api/v1/* to this API origin, e.g. on Vercel. */
  API_PROXY_TARGET: httpUrl.optional(),
});

export type ClientEnv = z.infer<typeof clientEnvSchema>;
export type ServerEnv = z.infer<typeof serverEnvSchema>;

export class EnvValidationError extends Error {
  constructor(
    readonly scope: 'client' | 'server',
    readonly problems: string[],
  ) {
    super(`Invalid ${scope} environment configuration:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    this.name = 'EnvValidationError';
  }
}

/** Empty strings count as missing; unknown keys are ignored by the schemas. */
function clean(source: Source): Record<string, string> {
  return Object.fromEntries(
    Object.entries(source).filter((entry): entry is [string, string] => entry[1] !== undefined && entry[1] !== ''),
  );
}

function parseWith<S extends z.ZodType>(schema: S, scope: 'client' | 'server', source: Source): z.infer<S> {
  const result = schema.safeParse(clean(source));
  if (!result.success) {
    // names and reasons only, never values
    const problems = result.error.issues.map((issue) => {
      const name = issue.path.join('.') || '(root)';
      const reason = issue.code === 'invalid_type' && issue.input === undefined ? 'is required' : issue.message;
      return `${name}: ${reason}`;
    });
    throw new EnvValidationError(scope, problems);
  }
  return result.data;
}

export function parseClientEnv(source: Source): ClientEnv {
  return parseWith(clientEnvSchema, 'client', source);
}

export function parseServerEnv(source: Source): ServerEnv {
  return parseWith(serverEnvSchema, 'server', source);
}

/** Validated when this module is first imported (at build time through next.config.ts). */
export const clientEnv: ClientEnv = parseClientEnv({
  NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL,
});

let serverEnvCache: ServerEnv | undefined;

/** Server-only configuration. Throws when called in the browser. */
export function getServerEnv(): ServerEnv {
  if (typeof window !== 'undefined') {
    throw new Error('getServerEnv() must only be called on the server');
  }
  serverEnvCache ??= parseServerEnv({
    NODE_ENV: process.env.NODE_ENV,
    PORT: process.env.PORT,
    INTERNAL_API_URL: process.env.INTERNAL_API_URL,
    API_PROXY_TARGET: process.env.API_PROXY_TARGET,
  });
  return serverEnvCache;
}

/** For next.config.ts rewrites (build time): the validated API origin to proxy to, if any. */
export function getApiProxyTarget(): string | undefined {
  return parseWith(serverEnvSchema.pick({ API_PROXY_TARGET: true }), 'server', { API_PROXY_TARGET: process.env.API_PROXY_TARGET })
    .API_PROXY_TARGET;
}

/** Called from instrumentation.ts: stop the Node.js server at start when the server env is invalid. */
export function validateServerEnvAtStartup(): void {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  try {
    getServerEnv();
  } catch (error) {
    if (error instanceof EnvValidationError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}
