import type { Dec } from '../../common/decimal.js';

/** One published price. Prices are VND per luong (as SJC publishes them; PLAN.md section 5). */
export type PricePoint = {
  productCode: string; // "SJC_1L"
  buyPrice: Dec; // price the shop buys at
  sellPrice: Dec; // price the shop sells at
  sourceUpdatedAt: Date; // when the source published the price (UTC)
};

/** One class per source in this folder. Switching source must not affect the rest of the app. */
export interface PriceSourceAdapter {
  readonly source: string;
  fetchLatest(): Promise<PricePoint[]>;
  /**
   * One point per calendar day (Vietnam time), `from` and `to` inclusive, as yyyy-mm-dd.
   * `onDay` reports progress; days without a usable price are skipped and reported as null.
   */
  fetchHistory?(
    from: string,
    to: string,
    onDay?: (day: string, point: PricePoint | null, error?: string) => void,
    /** Days not to request at all (already stored), so re-runs do not hit the source again. */
    skipDays?: ReadonlySet<string>,
  ): Promise<PricePoint[]>;
  /** Source name used for history rows (their timestamps may be approximate). */
  readonly historySource?: string;
}

export const PRICE_SOURCE_ADAPTER = Symbol('PRICE_SOURCE_ADAPTER');

export class PriceSourceError extends Error {}

/** Honest User-Agent for all outgoing requests to price sources (PLAN.md section 7). */
export const COLLECTOR_USER_AGENT = 'portfolios-management-price-collector/0.1 (personal gold portfolio tracker; low-rate)';
