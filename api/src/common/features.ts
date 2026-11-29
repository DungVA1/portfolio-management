/** Feature keys (PLAN.md section 16.2). Business code checks features, never plan names. */
export const Feature = {
  PortfolioCrypto: 'portfolio.crypto',
  PortfolioBanking: 'portfolio.banking',
  AccountPlans: 'account.plans',
  PortfolioMaxCount: 'portfolio.max_count',
  PortfolioMaxTransactions: 'portfolio.max_transactions',
  PortfolioExportCsv: 'portfolio.export_csv',
  AnalyticsBasic: 'analytics.basic',
  AnalyticsAdvanced: 'analytics.advanced',
  PricesHistoryFull: 'prices.history_full',
  AlertsPrice: 'alerts.price',
  AiAdvisor: 'ai.advisor',
} as const;

export type FeatureKey = (typeof Feature)[keyof typeof Feature];
export const FEATURE_KEYS = Object.values(Feature) as FeatureKey[];

/** Features that carry a numeric limit (null = unlimited). */
export const LIMIT_FEATURES: ReadonlySet<FeatureKey> = new Set([
  Feature.PortfolioMaxCount,
  Feature.PortfolioMaxTransactions,
]);
