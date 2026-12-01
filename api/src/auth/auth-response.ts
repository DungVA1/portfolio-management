import type { SessionUser } from './auth.service.js';

/** Explicit HTTP shape: identity/authorization fields remain inside the API and JWT. */
export function sessionUserDto(user: SessionUser) {
  return {
    email: user.email,
    name: user.name,
    createdAt: user.createdAt,
    plan: { code: user.plan.code, name: user.plan.name },
  };
}
