import { SetMetadata, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';

/** Throttler names (PLAN.md section 9). */
export const THROTTLE_PUBLIC = 'public';
export const THROTTLE_AUTH = 'auth';

const AUTH_RATE_LIMIT = 'rate-limit:auth';
const reflector = new Reflector();

/**
 * Marks login/register/refresh: only the stricter "auth" limit applies there.
 * Every other route gets the "public" limit by default, so new controllers are always limited.
 */
export const AuthRateLimit = () => SetMetadata(AUTH_RATE_LIMIT, true);

export function isAuthRateLimited(ctx: ExecutionContext): boolean {
  return reflector.getAllAndOverride<boolean>(AUTH_RATE_LIMIT, [ctx.getHandler(), ctx.getClass()]) === true;
}
