import { clientEnv } from '@/env';
import { requestJson } from './http';
import { DEFAULT_PRODUCT, type LatestPrice, type PriceHistory, type PriceRange } from './types';

/** Public price endpoints called from the browser (no auth). */
export function fetchLatestPrice(product = DEFAULT_PRODUCT, signal?: AbortSignal): Promise<LatestPrice> {
  return requestJson(clientEnv.NEXT_PUBLIC_API_URL, `/prices/latest?product=${encodeURIComponent(product)}`, {
    signal,
  });
}

export function fetchPriceHistory(
  range: PriceRange,
  product = DEFAULT_PRODUCT,
  signal?: AbortSignal,
): Promise<PriceHistory> {
  return requestJson(
    clientEnv.NEXT_PUBLIC_API_URL,
    `/prices/history?product=${encodeURIComponent(product)}&range=${range}`,
    { signal, cache: 'no-cache' },
  );
}
