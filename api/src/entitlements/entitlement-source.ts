import { Injectable } from '@nestjs/common';
import type { FeatureKey } from '../common/features.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { DEFAULT_FREE_LIMITS } from './plans.js';

export type EntitlementOverride = { featureKey: FeatureKey; enabled: boolean; limit: number | null; expiresAt: Date | null };
export type PlanLimits = { name?: string; maxPortfolios: number | null; maxTransactionsPerPortfolio: number | null };

/** Where plans and overrides come from. Phase 5 implements this with Subscription / UserEntitlementOverride. */
export interface EntitlementSource {
  /** Persisted account plan; a future billing integration can resolve active subscriptions here. */
  activePlanCode(userId: string): Promise<string | null>;
  planLimits(planCode: string): Promise<PlanLimits>;
  overrides(userId: string): Promise<EntitlementOverride[]>;
}

export const ENTITLEMENT_SOURCE = Symbol('ENTITLEMENT_SOURCE');

/** Database-controlled account plans and limits; subscription integration remains future work. */
@Injectable()
export class DatabaseEntitlementSource implements EntitlementSource {
  constructor(private readonly prisma: PrismaService) {}

  async activePlanCode(userId: string): Promise<string | null> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId }, select: { plan: { select: { code: true, isActive: true } } },
    });
    return user?.plan.isActive ? user.plan.code : null;
  }

  async planLimits(planCode: string): Promise<PlanLimits> {
    return (await this.prisma.plan.findUnique({
      where: { code: planCode }, select: { name: true, maxPortfolios: true, maxTransactionsPerPortfolio: true },
    })) ?? { name: 'Free', ...DEFAULT_FREE_LIMITS };
  }
  overrides(): Promise<EntitlementOverride[]> {
    return Promise.resolve([]);
  }
}
