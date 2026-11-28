'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { isApiError } from '@/lib/api/errors';
import { fetchLatestPrice, fetchPriceHistory } from '@/lib/api/public';
import type { LatestPrice, PriceHistory, PriceRange } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { useErrorMessage } from '@/lib/use-error-message';
import { PriceChart } from './charts/price-chart';
import { PriceSummary } from './price-summary';
import { RangeFilter } from './range-filter';
import { EmptyState, ErrorState, LoadingState } from './states';

const LATEST_REFRESH_MS = 5 * 60_000;

export function HomePrices({
  initialLatest,
  initialHistory,
}: {
  initialLatest?: LatestPrice;
  initialHistory?: PriceHistory;
}) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const { status } = useAuth();
  const [range, setRange] = useState<PriceRange>('30d');

  const latest = useQuery({
    queryKey: ['prices', 'latest'],
    queryFn: ({ signal }) => fetchLatestPrice(undefined, signal),
    initialData: initialLatest,
    refetchInterval: LATEST_REFRESH_MS,
  });

  const history = useQuery({
    queryKey: ['prices', 'history', range],
    queryFn: ({ signal }) => fetchPriceHistory(range, undefined, signal),
    initialData: range === '30d' ? initialHistory : undefined,
    placeholderData: keepPreviousData,
  });

  const noPriceYet = isApiError(latest.error) && latest.error.code === 'PRICE_NOT_AVAILABLE';

  return (
    <div className="space-y-6">
      {latest.data ? (
        <PriceSummary latest={latest.data} />
      ) : latest.isPending ? (
        <LoadingState />
      ) : noPriceYet ? (
        <EmptyState>{t('home.noData')}</EmptyState>
      ) : (
        <ErrorState message={`${t('home.loadError')} ${errorMessage(latest.error)}`} onRetry={() => latest.refetch()} />
      )}

      <section aria-labelledby="price-history-title" className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="price-history-title" className="text-lg font-semibold">
            {t('home.chartTitle')}
          </h2>
          <RangeFilter value={range} onChange={setRange} />
        </div>
        {history.data ? (
          history.data.points.length > 0 ? (
            <div className={history.isPlaceholderData ? 'opacity-60' : ''}>
              <PriceChart points={history.data.points} />
            </div>
          ) : (
            <EmptyState>{t('chart.empty')}</EmptyState>
          )
        ) : history.isPending ? (
          <LoadingState />
        ) : (
          <ErrorState message={errorMessage(history.error)} onRetry={() => history.refetch()} />
        )}
      </section>

      {status === 'anonymous' && (
        <section className="card space-y-2">
          <h2 className="text-lg font-semibold">{t('home.ctaTitle')}</h2>
          <p className="text-sm text-stone-600">{t('home.ctaBody')}</p>
          <Link href="/register" className="btn-primary inline-block">
            {t('home.ctaButton')}
          </Link>
        </section>
      )}
    </div>
  );
}
