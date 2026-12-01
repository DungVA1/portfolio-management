import { Suspense } from 'react';
import { connection } from 'next/server';
import { HomeInvitation, HomePriceHistory, HomePriceQuote } from '@/components/home-prices';
import { LoadingSkeleton } from '@/components/loading';
import { Section } from '@/components/ui';
import { serverFetchLatestPrice, serverFetchPriceHistory } from '@/lib/api/server';

async function InitialQuote({
  result,
}: {
  result: Promise<Awaited<ReturnType<typeof serverFetchLatestPrice>> | undefined>;
}) {
  return <HomePriceQuote initialLatest={await result} />;
}
async function InitialHistory({
  result,
}: {
  result: Promise<Awaited<ReturnType<typeof serverFetchPriceHistory>> | undefined>;
}) {
  return <HomePriceHistory initialHistory={await result} />;
}

/** Stream independent widgets as soon as each server request completes. */
export default async function HomePage() {
  await connection();
  const latest = serverFetchLatestPrice().catch(() => undefined);
  const history = serverFetchPriceHistory('30d').catch(() => undefined);
  return (
    <div className="space-y-6">
      <Suspense
        fallback={
          <Section className="card">
            <LoadingSkeleton variant="quotes" />
          </Section>
        }
      >
        <InitialQuote result={latest} />
      </Suspense>
      <Suspense
        fallback={
          <Section className="card">
            <LoadingSkeleton variant="chart" />
          </Section>
        }
      >
        <InitialHistory result={history} />
      </Suspense>
      <HomeInvitation />
    </div>
  );
}
