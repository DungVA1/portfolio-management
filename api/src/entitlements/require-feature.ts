import { CanActivate, ExecutionContext, Injectable, SetMetadata } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { FeatureKey } from '../common/features.js';
import type { AuthedRequest } from '../auth/current-user.js';
import { EntitlementsService } from './entitlements.service.js';

const REQUIRED_FEATURE = 'entitlements:feature';

/** Backend check for a feature (PLAN.md section 16.4). Runs after JwtAuthGuard. */
export const RequireFeature = (feature: FeatureKey) => SetMetadata(REQUIRED_FEATURE, feature);

@Injectable()
export class FeatureGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly entitlements: EntitlementsService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const feature = this.reflector.getAllAndOverride<FeatureKey | undefined>(REQUIRED_FEATURE, [ctx.getHandler(), ctx.getClass()]);
    if (!feature) return true;
    const user = ctx.switchToHttp().getRequest<AuthedRequest>().user;
    if (!user) return false; // JwtAuthGuard must run first
    await this.entitlements.assertEnabled(user.id, feature);
    return true;
  }
}
