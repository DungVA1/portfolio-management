import 'server-only';
import { getServerEnv } from '@/env';
import { requestJson } from './http';
import { DEFAULT_PRODUCT, type LatestPrice, type PriceHistory, type PriceRange } from './types';

/** Server-side calls use INTERNAL_API_URL (the address the web node uses to reach the api). */
export async function serverFetchLatestPrice(product = DEFAULT_PRODUCT): Promise<LatestPrice> {
  return requestJson(getServerEnv().INTERNAL_API_URL, `/prices/latest?product=${encodeURIComponent(product)}`, {
    cache: 'no-store',
  });
}

export async function serverFetchPriceHistory(range: PriceRange, product = DEFAULT_PRODUCT): Promise<PriceHistory> {
  return requestJson(
    getServerEnv().INTERNAL_API_URL,
    `/prices/history?product=${encodeURIComponent(product)}&range=${range}`,
    { cache: 'no-store' },
  );
}
