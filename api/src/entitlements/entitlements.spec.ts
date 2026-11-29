import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Redis } from 'ioredis';
import { FakeRedis } from '../../test/unit/fake-redis.js';
import type { Env } from '../config/env.js';
import { AppException } from '../common/errors.js';
import { Feature, FEATURE_KEYS } from '../common/features.js';
import type { EntitlementOverride, EntitlementSource } from './entitlement-source.js';
import { EntitlementsService } from './entitlements.service.js';
import { FeatureGuard, RequireFeature } from './require-feature.js';

class FakeSource implements EntitlementSource {
  plan: string | null = null;
  limits = { maxPortfolios: 3, maxTransactionsPerPortfolio: 15 };
  list: EntitlementOverride[] = [];
  activePlanCode() {
    return Promise.resolve(this.plan);
  }
  overrides() {
    return Promise.resolve(this.list);
  }
  planLimits(planCode: string) {
    return Promise.resolve(planCode === 'PRO' ? { maxPortfolios: null, maxTransactionsPerPortfolio: null } : this.limits);
  }
}

function make(billing: boolean) {
  const source = new FakeSource();
  const redis = new FakeRedis();
  const service = new EntitlementsService({ BILLING_ENABLED: billing } as Env, source, redis as unknown as Redis);
  return { source, redis, service };
}

async function bodyOf(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return (e as AppException).getResponse();
  }
  throw new Error('expected rejection');
}

class LockedController {
  @RequireFeature(Feature.AlertsPrice)
  handler() {}
}
const ctxFor = (userId: string | undefined) =>
  ({
    getHandler: () => LockedController.prototype.handler,
    getClass: () => LockedController,
    switchToHttp: () => ({ getRequest: () => ({ user: userId ? { id: userId } : undefined }) }),
  }) as unknown as ExecutionContext;

describe('EntitlementsService', () => {
  it('BILLING_ENABLED=false enables every feature while retaining free account limits', async () => {
    const { service, source } = make(false);
    source.plan = 'FREE';
    const e = await service.forUser('u1');
    expect(e.billingEnabled).toBe(false);
    for (const k of FEATURE_KEYS) expect(e.features[k].enabled).toBe(true);
    expect(e.features[Feature.PortfolioMaxCount].limit).toBe(3);
    expect(e.features[Feature.PortfolioMaxTransactions].limit).toBe(15);
  });

  it('BILLING_ENABLED=true gives FREE users the FREE plan', async () => {
    const { service } = make(true);
    const e = await service.forUser('u1');
    expect(e.plan).toBe('FREE');
    expect(e.features[Feature.AlertsPrice].enabled).toBe(false);
    expect(await bodyOf(service.assertEnabled('u1', Feature.AlertsPrice))).toEqual({
      statusCode: 403,
      code: 'FEATURE_LOCKED',
      message: expect.any(String),
      feature: 'alerts.price',
      requiredPlan: 'PRO',
    });
  });

  it('enforces numeric limits with LIMIT_REACHED', async () => {
    const { service } = make(true);
    await expect(service.assertWithinLimit('u1', Feature.PortfolioMaxCount, 2)).resolves.toBeUndefined();
    expect(await bodyOf(service.assertWithinLimit('u1', Feature.PortfolioMaxCount, 3))).toMatchObject({
      code: 'LIMIT_REACHED',
      feature: 'portfolio.max_count',
      limit: 3,
    });
  });

  it('applies overrides before expiry and ignores them after', async () => {
    const now = new Date('2026-11-28T00:00:00Z');
    const { service, source } = make(true);
    source.list = [{ featureKey: Feature.AlertsPrice, enabled: true, limit: null, expiresAt: new Date('2026-12-01T00:00:00Z') }];
    expect((await service.forUser('before', now)).features[Feature.AlertsPrice].enabled).toBe(true);
    expect((await service.forUser('after', new Date('2026-12-02T00:00:00Z'))).features[Feature.AlertsPrice].enabled).toBe(false);
  });

  it('caches and invalidates when access changes', async () => {
    const { service, source } = make(true);
    expect((await service.forUser('u1')).plan).toBe('FREE');
    source.list = [{ featureKey: Feature.AlertsPrice, enabled: true, limit: null, expiresAt: null }];
    expect((await service.forUser('u1')).features[Feature.AlertsPrice].enabled).toBe(false); // cached
    await service.invalidate('u1');
    expect((await service.forUser('u1')).features[Feature.AlertsPrice].enabled).toBe(true);
  });


});

describe('FeatureGuard', () => {
  it('locks a FREE user when billing is enabled', async () => {
    const { service } = make(true);
    const guard = new FeatureGuard(new Reflector(), service);
    await expect(guard.canActivate(ctxFor('u1'))).rejects.toBeInstanceOf(AppException);
  });

  it('unlocks everything when billing is disabled', async () => {
    const { service } = make(false);
    const guard = new FeatureGuard(new Reflector(), service);
    await expect(guard.canActivate(ctxFor('u1'))).resolves.toBe(true);
  });

  it('denies when no authenticated user is present', async () => {
    const guard = new FeatureGuard(new Reflector(), make(false).service);
    await expect(guard.canActivate(ctxFor(undefined))).resolves.toBe(false);
  });
});
