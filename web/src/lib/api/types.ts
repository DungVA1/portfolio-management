// Types mirror api/docs/api-contract.md. Money and quantities are decimal strings.
import type { Unit } from '@/lib/units';

export type PriceRange = '7d' | '30d' | '90d' | '1y' | 'all';
export const PRICE_RANGES: readonly PriceRange[] = ['7d', '30d', '90d', '1y', 'all'];
export const DEFAULT_PRODUCT = 'SJC_1L';

export type LatestPrice = {
  productCode: string;
  source: string;
  buyPrice: string;
  sellPrice: string;
  buyPricePerChi: string;
  sellPricePerChi: string;
  spread: string;
  spreadPerChi: string;
  sourceUpdatedAt: string;
  lastCheckedAt: string | null;
  stale: boolean;
};

export type PricePoint = { t: string; buyPrice: string; sellPrice: string };

export type PriceHistory = {
  productCode: string;
  range: PriceRange;
  granularity: 'raw' | 'daily';
  points: PricePoint[];
};

export type PlanSummary = { code: string; name: string };
export type AvailablePlan = PlanSummary & { maxPortfolios: number | null; maxTransactionsPerPortfolio: number | null };
export type User = { id: string; email: string; name: string | null; type: 'USER' | 'ADMIN'; plan?: PlanSummary; createdAt: string };
export type AuthResponse = { accessToken: string; expiresIn: number; user: User };

export type FeatureKey =
  | 'account.plans'
  | 'portfolio.max_count'
  | 'portfolio.max_transactions'
  | 'portfolio.export_csv'
  | 'analytics.basic'
  | 'analytics.advanced'
  | 'prices.history_full'
  | 'alerts.price'
  | 'ai.advisor';

export type Entitlements = {
  plan: string;
  planName?: string;
  billingEnabled: boolean;
  features: Partial<Record<FeatureKey, { enabled: boolean; limit: number | null }>>;
};

export type Me = User & { entitlements: Entitlements };

export type TxType = 'BUY' | 'SELL';

export type Portfolio = {
  id: string;
  name: string;
  assetType: 'GOLD';
  createdAt: string;
  transactionCount: number;
};

export type Transaction = {
  id: string;
  portfolioId: string;
  type: TxType;
  productCode: string;
  quantityChi: string;
  inputQuantity: string;
  inputUnit: Unit;
  pricePerChi: string;
  totalAmount: string;
  occurredAt: string;
  note: string | null;
  createdAt: string;
};

export type TransactionInput = {
  type: TxType;
  quantity: string;
  unit: Unit;
  price: string;
  priceUnit: Unit;
  occurredAt: string;
  note?: string | null;
};

export type PortfolioSummary = {
  portfolioId: string;
  name: string;
  assetType: 'GOLD';
  productCode: string;
  transactionCount: number;
  quantity: { chi: string; cay: string; gram: string };
  averageCostPerChi: string;
  costBasis: string;
  realisedPnl: string;
  price: { buyPricePerChi: string; sellPricePerChi: string; sourceUpdatedAt: string; stale: boolean } | null;
  valueAtSellPrice: string | null;
  valueAtBuyPrice: string | null;
  spreadValue: string | null;
  unrealisedPnlAtSellPrice: string | null;
  unrealisedPnlAtBuyPrice: string | null;
  unrealisedPnlPctAtSellPrice: string | null;
  unrealisedPnlPctAtBuyPrice: string | null;
};

export type TimelinePoint = {
  t: string;
  quantityChi: string;
  sellPricePerChi: string;
  buyPricePerChi: string;
  value: string;
  costBasis: string;
};

export type TimelineMarker = {
  transactionId: string;
  t: string;
  type: TxType;
  quantityChi: string;
  pricePerChi: string;
  /** Weighted average cost per chi at that time: after a BUY, before a SELL. */
  avgCostPerChi: string;
  /** Quantity held (chi) right after this transaction. */
  holdingChi: string;
};

export type Timeline = {
  portfolioId: string;
  range: PriceRange;
  granularity: 'raw' | 'daily';
  points: TimelinePoint[];
  markers: TimelineMarker[];
  prices: PricePoint[];
};

export type TotalSummary = {
  portfolioCount: number;
  valueAtSellPrice: string | null;
  valueAtBuyPrice: string | null;
  spreadValue: string | null;
  costBasis: string;
  realisedPnl: string;
  unrealisedPnlAtSellPrice: string | null;
  unrealisedPnlAtBuyPrice: string | null;
  portfolios: PortfolioSummary[];
};
