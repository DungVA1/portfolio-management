import { Feature, type FeatureKey } from '../common/features.js';

export type FeatureGrant = { enabled: boolean; limit: number | null }; // limit null = unlimited
export type PlanFeatures = Record<FeatureKey, FeatureGrant>;

/**
 * Legacy boolean feature catalogue. Numeric limits for every plan come from Plan in PostgreSQL;
 * FREE values also serve as conservative fallbacks for a missing plan record.
 */
export const DEFAULT_PLAN = 'FREE';
export const PLAN_ORDER = ['FREE', 'PRO'] as const;
export const DEFAULT_FREE_LIMITS = { maxPortfolios: 3, maxTransactionsPerPortfolio: 15 } as const;

const on = (limit: number | null = null): FeatureGrant => ({ enabled: true, limit });
const off: FeatureGrant = { enabled: false, limit: null };

export const PLAN_CATALOGUE: Record<(typeof PLAN_ORDER)[number], PlanFeatures> = {
  FREE: {
    [Feature.AccountPlans]: on(),
    [Feature.PortfolioCrypto]: on(),
    [Feature.PortfolioBanking]: on(),
    [Feature.PortfolioMaxCount]: on(DEFAULT_FREE_LIMITS.maxPortfolios),
    [Feature.PortfolioMaxTransactions]: on(DEFAULT_FREE_LIMITS.maxTransactionsPerPortfolio),
    [Feature.PortfolioExportCsv]: off,
    [Feature.AnalyticsBasic]: on(),
    [Feature.AnalyticsAdvanced]: off,
    [Feature.PricesHistoryFull]: off,
    [Feature.AlertsPrice]: off,
    [Feature.AiAdvisor]: off,
  },
  PRO: {
    [Feature.AccountPlans]: on(),
    [Feature.PortfolioCrypto]: on(),
    [Feature.PortfolioBanking]: on(),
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
