import { describe, expect, it } from 'vitest';
import type { Entitlements } from './api/types';
import { resolveFeature } from './entitlements';

const locked: Entitlements = {
  plan: 'FREE',
  billingEnabled: true,
  features: { 'alerts.price': { enabled: false, limit: null }, 'analytics.basic': { enabled: true, limit: null } },
};

describe('resolveFeature', () => {
  it('is unknown while loading', () => {
    expect(resolveFeature(undefined, 'alerts.price')).toBeUndefined();
  });

  it('unlocks everything when billing is disabled', () => {
    expect(resolveFeature({ ...locked, billingEnabled: false }, 'alerts.price')).toBe(true);
    expect(resolveFeature({ ...locked, billingEnabled: false, features: {} }, 'ai.advisor')).toBe(true);
  });

  it('follows the feature flags when billing is enabled', () => {
    expect(resolveFeature(locked, 'alerts.price')).toBe(false);
    expect(resolveFeature(locked, 'analytics.basic')).toBe(true);
    expect(resolveFeature(locked, 'ai.advisor')).toBe(false);
  });
});
