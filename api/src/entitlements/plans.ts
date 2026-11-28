import { Feature, type FeatureKey } from '../common/features.js';

export type FeatureGrant = { enabled: boolean; limit: number | null }; // limit null = unlimited
export type PlanFeatures = Record<FeatureKey, FeatureGrant>;

/**
 * Plan catalogue used only when BILLING_ENABLED=true. Phase 5 moves this into the Plan/PlanFeature
 * tables. Which features are paid is a business decision that is NOT made yet (PLAN.md section 16.9);
 * these values are placeholders taken from the suggestions in section 16.2.
 */
export const DEFAULT_PLAN = 'FREE';
export const PLAN_ORDER = ['FREE', 'PRO'] as const;

const on = (limit: number | null = null): FeatureGrant => ({ enabled: true, limit });
const off: FeatureGrant = { enabled: false, limit: null };

export const PLAN_CATALOGUE: Record<(typeof PLAN_ORDER)[number], PlanFeatures> = {
  FREE: {
    [Feature.PortfolioMaxCount]: on(1),
    [Feature.PortfolioMaxTransactions]: on(500),
    [Feature.PortfolioExportCsv]: off,
    [Feature.AnalyticsBasic]: on(),
    [Feature.AnalyticsAdvanced]: off,
    [Feature.PricesHistoryFull]: off,
    [Feature.AlertsPrice]: off,
    [Feature.AiAdvisor]: off,
  },
  PRO: {
    [Feature.PortfolioMaxCount]: on(),
    [Feature.PortfolioMaxTransactions]: on(),
    [Feature.PortfolioExportCsv]: on(),
    [Feature.AnalyticsBasic]: on(),
    [Feature.AnalyticsAdvanced]: on(),
    [Feature.PricesHistoryFull]: on(),
    [Feature.AlertsPrice]: on(),
    [Feature.AiAdvisor]: on(),
  },
};
