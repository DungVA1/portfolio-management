import { Injectable } from '@nestjs/common';
import type { FeatureKey } from '../common/features.js';

export type EntitlementOverride = { featureKey: FeatureKey; enabled: boolean; limit: number | null; expiresAt: Date | null };

/** Where plans and overrides come from. Phase 5 implements this with Subscription / UserEntitlementOverride. */
export interface EntitlementSource {
  /** Plan code of the user's ACTIVE/TRIALING subscription within its period, or null (= FREE). */
  activePlanCode(userId: string): Promise<string | null>;
  overrides(userId: string): Promise<EntitlementOverride[]>;
}

export const ENTITLEMENT_SOURCE = Symbol('ENTITLEMENT_SOURCE');

/** Until billing tables exist: no subscriptions and no overrides. */
@Injectable()
export class NoBillingEntitlementSource implements EntitlementSource {
  activePlanCode(): Promise<string | null> {
    return Promise.resolve(null);
  }
  overrides(): Promise<EntitlementOverride[]> {
    return Promise.resolve([]);
  }
}
