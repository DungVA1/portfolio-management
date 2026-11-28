import { connection } from 'next/server';
import { HomePrices } from '@/components/home-prices';
import { serverFetchLatestPrice, serverFetchPriceHistory } from '@/lib/api/server';

/**
 * Public home page. Rendered per request (never at build time, so `next build` does not call the API).
 * The first render uses data fetched on the server through INTERNAL_API_URL; the browser then refreshes
 * and switches ranges through NEXT_PUBLIC_API_URL. A failed server fetch falls back to client fetching.
 */
export default async function HomePage() {
  await connection();
  const [latest, history] = await Promise.allSettled([serverFetchLatestPrice(), serverFetchPriceHistory('30d')]);

  return (
    <HomePrices
      initialLatest={latest.status === 'fulfilled' ? latest.value : undefined}
      initialHistory={history.status === 'fulfilled' ? history.value : undefined}
    />
  );
}
