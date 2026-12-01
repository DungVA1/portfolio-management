// Types mirror api/docs/api-contract.md. Money and quantities are decimal strings.
import type { Unit } from '@/lib/units';

export type PriceRange = '7d' | '30d' | '90d' | '1y' | 'all';
export const PRICE_RANGES: readonly PriceRange[] = ['7d', '30d', '90d', '1y', 'all'];
export const DEFAULT_PRODUCT = 'SJC_1L';

export type LatestPrice = {
  source: string;
  buyPrice: string;
  sellPrice: string;
  buyPricePerChi: string;
  sellPricePerChi: string;
  spread: string;
  sourceUpdatedAt: string;
  lastCheckedAt: string | null;
  stale: boolean;
};

export type PricePoint = { t: string; buyPrice: string; sellPrice: string };

export type PriceHistory = {
  points: PricePoint[];
  previousPoint?: PricePoint | null;
};

export type PlanSummary = { code: string; name: string };
export type AvailablePlan = PlanSummary & {
  maxPortfolios: number | null;
  maxTransactionsPerPortfolio: number | null;
};
export type User = {
  email: string;
  name: string | null;
  plan?: PlanSummary;
  createdAt: string;
};
export type AuthResponse = { accessToken: string; user: User };

export type FeatureKey =
  | 'portfolio.crypto'
  | 'portfolio.banking'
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
  billingEnabled: boolean;
  features: Partial<Record<FeatureKey, { enabled: boolean; limit: number | null }>>;
};

export type Me = User & { entitlements: Entitlements };

export type TxType = 'BUY' | 'SELL';

export type AssetType = 'GOLD' | 'CRYPTO' | 'BANKING';

export type Portfolio = {
  id: string;
  name: string;
  assetType: AssetType;
  transactionCount: number;
};

export type Transaction = {
  id: string;
  type: TxType;
  quantityChi: string;
  inputQuantity: string;
  inputUnit: Unit;
  pricePerChi: string;
  totalAmount: string;
  occurredAt: string;
  note: string | null;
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
  name: string;
  transactionCount: number;
  quantity: { chi: string; cay: string; gram: string };
  averageCostPerChi: string;
  costBasis: string;
  price: { buyPricePerChi: string; sourceUpdatedAt: string; stale: boolean } | null;
  valueAtBuyPrice: string | null;
  unrealisedPnlAtBuyPrice: string | null;
  unrealisedPnlPctAtBuyPrice: string | null;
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
  markers: TimelineMarker[];
  prices: PricePoint[];
  previousPrice?: PricePoint | null;
};

export type PortfolioOverview = Portfolio &
  (
    | {
        assetType: 'GOLD';
        quantity: { chi: string };
        valueAtBuyPrice: string | null;
        price: { stale: boolean } | null;
      }
    | { assetType: 'CRYPTO'; coinsHeld: number; totalValue: string | null }
    | { assetType: 'BANKING'; totals: { currency: string; principal: string; maturityAmount: string }[] }
  );
export type TotalSummary = { portfolios: PortfolioOverview[] };

export type Bank = { code: string; name: string };
export type DepositInput = {
  label: string;
  bankCode: string;
  bankName?: string;
  currency: string;
  principal: string;
  annualRate: string;
  depositDate: string;
  termValue: number;
  termUnit: 'MONTHS' | 'DAYS';
  maturityDate?: string;
};
export type Deposit = DepositInput & {
  id: string;
  bankName: string;
  maturityDate: string;
  projectedInterest: string;
  maturityAmount: string;
};
export type CryptoTradeInput = {
  coinKey: string;
  symbol: string;
  type: TxType;
  quantity: string;
  price: string;
  fee: string;
  occurredAt: string;
};
export type CryptoTrade = CryptoTradeInput & { id: string };
export type CryptoQuote = { id: string; coinKey: string; price: string; observedAt: string };
export type CryptoCoin = {
  coinKey: string;
  symbol: string;
  quantity: string;
  costBasis: string;
  averageCost: string;
  quote: Pick<CryptoQuote, 'price'> | null;
  value: string | null;
  unrealisedPnl: string | null;
};
export type CryptoView = {
  coins: CryptoCoin[];
  trades: CryptoTrade[];
  quotes: CryptoQuote[];
  totalValue: string | null;
  series: { coinKey: string; symbol: string; points: CryptoHistoryPoint[] }[];
};

export type CryptoHistoryPoint = {
  t: string;
  value: string | null;
  averageCost: string | null;
  marketPrice: string | null;
};
