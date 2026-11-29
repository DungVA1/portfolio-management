import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import type { Redis } from 'ioredis';
import { ENV } from '../config/env.module.js';
import type { Env } from '../config/env.js';
import { AppException, ErrorCode } from '../common/errors.js';
import { Feature, FEATURE_KEYS, type FeatureKey } from '../common/features.js';
import { REDIS } from '../redis/redis.module.js';
import { ENTITLEMENT_SOURCE, type EntitlementSource, type PlanLimits } from './entitlement-source.js';
import {
  DEFAULT_FREE_LIMITS,
  DEFAULT_PLAN,
  PLAN_CATALOGUE,
  PLAN_ORDER,
  type FeatureGrant,
  type PlanFeatures,
} from './plans.js';

export type Entitlements = {
  plan: string;
  planName: string;
  billingEnabled: boolean;
  features: PlanFeatures;
};

export const ENTITLEMENTS_CACHE_TTL_S = 120;
const cacheKey = (userId: string) => `entitlements:v2:${userId}`;

/** The only place that decides feature access (PLAN.md section 16). Never check plan names elsewhere. */
@Injectable()
export class EntitlementsService {
  private readonly logger = new Logger(EntitlementsService.name);

  constructor(
    @Inject(ENV) private readonly env: Env,
    @Inject(ENTITLEMENT_SOURCE) private readonly source: EntitlementSource,
    @Inject(REDIS) private readonly redis: Redis,
  ) {}

  async forUser(userId: string, now = new Date()): Promise<Entitlements> {
    // Read the current plan/settings before using the cache, so DB edits take effect immediately.
    const plan = (await this.source.activePlanCode(userId)) ?? DEFAULT_PLAN;
    const limits = await this.source.planLimits(plan);
    if (!this.env.BILLING_ENABLED) return allUnlocked(plan, limits);
    const policy = JSON.stringify([plan, limits, FEATURE_KEYS]);
    const hit = await this.redis.get(cacheKey(userId)).catch(() => null);
    if (hit) {
      const cached = JSON.parse(hit) as { policy: string; entitlements: Entitlements };
      if (cached.policy === policy) return cached.entitlements;
    }
    const computed = await this.compute(userId, plan, limits, now);
    await this.redis
      .set(
        cacheKey(userId),
        JSON.stringify({ policy, entitlements: computed }),
        'EX',
        ENTITLEMENTS_CACHE_TTL_S,
      )
      .catch(() => undefined);
    return computed;
  }

  /** Call immediately whenever a user's subscription or overrides change. */
  async invalidate(userId: string): Promise<void> {
    await this.redis
      .del(cacheKey(userId))
      .catch((e: unknown) => this.logger.warn(`invalidate failed: ${String(e)}`));
  }

  async grant(userId: string, feature: FeatureKey): Promise<FeatureGrant> {
    return (await this.forUser(userId)).features[feature];
  }

  async assertEnabled(userId: string, feature: FeatureKey): Promise<void> {
    if (!(await this.grant(userId, feature)).enabled) throw featureLocked(feature);
  }

  /** `currentCount` is the count before the new item is added. */
  async assertWithinLimit(
    userId: string,
    feature: FeatureKey,
    currentCount: number,
    grant?: FeatureGrant,
  ): Promise<void> {
    const g = grant ?? (await this.grant(userId, feature));
    if (!g.enabled) throw featureLocked(feature);
    if (g.limit !== null && currentCount >= g.limit) {
      throw new AppException(HttpStatus.FORBIDDEN, ErrorCode.LimitReached, `Limit reached for ${feature}`, {
        feature,
        limit: g.limit,
      });
    }
  }

  private async compute(
    userId: string,
    planCode: string,
    limits: PlanLimits,
    now: Date,
  ): Promise<Entitlements> {
    const base = PLAN_CATALOGUE[planCode as keyof typeof PLAN_CATALOGUE] ?? PLAN_CATALOGUE.FREE;
    const features = structuredClone(base);
    for (const o of await this.source.overrides(userId)) {
      if (o.expiresAt && o.expiresAt.getTime() <= now.getTime()) continue;
      if (o.featureKey in features) features[o.featureKey] = { enabled: o.enabled, limit: o.limit };
    }
    applyLimits(features, limits);
    return { plan: planCode, planName: limits.name ?? planCode, billingEnabled: true, features };
  }
}

export function allUnlocked(plan = DEFAULT_PLAN, limits: PlanLimits = DEFAULT_FREE_LIMITS): Entitlements {
  const features = Object.fromEntries(
    FEATURE_KEYS.map((k) => [k, { enabled: true, limit: null }]),
  ) as PlanFeatures;
  applyLimits(features, limits);
  return { plan, planName: limits.name ?? plan, billingEnabled: false, features };
}

function applyLimits(features: PlanFeatures, limits: PlanLimits): void {
  features[Feature.PortfolioMaxCount] = { enabled: true, limit: limits.maxPortfolios };
  features[Feature.PortfolioMaxTransactions] = { enabled: true, limit: limits.maxTransactionsPerPortfolio };
}

export function requiredPlanFor(feature: FeatureKey): string | null {
  return PLAN_ORDER.find((p) => PLAN_CATALOGUE[p][feature].enabled) ?? null;
}

function featureLocked(feature: FeatureKey): AppException {
  return new AppException(
    HttpStatus.FORBIDDEN,
    ErrorCode.FeatureLocked,
    `Feature ${feature} is not available on your plan`,
    {
      feature,
      requiredPlan: requiredPlanFor(feature),
    },
  );
}
