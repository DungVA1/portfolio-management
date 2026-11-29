'use client';

import type { ReactNode } from 'react';
import { useMe } from '@/lib/api/hooks';
import type { Entitlements, FeatureKey } from '@/lib/api/types';

export type UseEntitlements = {
  entitlements: Entitlements | undefined;
  isLoading: boolean;
  /** true when the feature is usable. Always true when billing is disabled. */
  has: (feature: FeatureKey) => boolean;
  /** numeric limit, null = unlimited, undefined = unknown (still loading). */
  limit: (feature: FeatureKey) => number | null | undefined;
};

export function resolveFeature(entitlements: Entitlements | undefined, feature: FeatureKey): boolean | undefined {
  if (!entitlements) return undefined;
  if (!entitlements.billingEnabled) return true;
  return entitlements.features[feature]?.enabled ?? false;
}

export function resolveLimit(entitlements: Entitlements | undefined, feature: FeatureKey): number | null | undefined {
  if (!entitlements) return undefined;
  return entitlements.features[feature]?.limit ?? null;
}

/** Entitlements come from GET /auth/me. The server re-checks every request; this only drives the UI. */
export function useEntitlements(): UseEntitlements {
  const me = useMe();
  const entitlements = me.data?.entitlements;
  return {
    entitlements,
    isLoading: me.isLoading,
    has: (feature) => resolveFeature(entitlements, feature) ?? false,
    limit: (feature) => resolveLimit(entitlements, feature),
  };
}

/**
 * Renders children when the feature is available. Locked features render `fallback` (a preview plus an
 * upgrade button, once paid plans exist). With billing disabled nothing is ever locked.
 */
export function Feature({
  name,
  children,
  fallback = null,
}: {
  name: FeatureKey;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const { entitlements } = useEntitlements();
  const enabled = resolveFeature(entitlements, name);
  if (enabled === undefined) return null;
  return <>{enabled ? children : fallback}</>;
}
