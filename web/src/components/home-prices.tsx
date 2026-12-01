'use client';
import { ActionLink } from './ui';

import { Section } from './ui';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useMemo } from 'react';
import { isApiError } from '@/lib/api/errors';
import { fetchLatestPrice, fetchPriceHistory } from '@/lib/api/public';
import type { LatestPrice, PriceHistory } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { useErrorMessage } from '@/lib/use-error-message';
import { PriceChart } from './charts/price-chart';
import { selectedTimeRange } from './charts/chart-theme';
import { useChartRange } from './charts/use-chart-range';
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
  const { range, setRange, now } = useChartRange();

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
  const chartRange = useMemo(
    () => selectedTimeRange(range, now, history.data?.points ?? []),
    [range, now, history.data],
  );

  return (
    <div className="space-y-6">
      {latest.data ? (
        <PriceSummary latest={latest.data} />
      ) : latest.isPending ? (
        <LoadingState />
      ) : noPriceYet ? (
        <EmptyState>{t('home.noData')}</EmptyState>
      ) : (
        <ErrorState
          message={`${t('home.loadError')} ${errorMessage(latest.error)}`}
          onRetry={() => latest.refetch()}
        />
      )}

      <Section aria-labelledby="price-history-title" className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="price-history-title" className="text-lg font-semibold">
            {t('home.chartTitle')}
          </h2>
          <RangeFilter value={range} onChange={setRange} />
        </div>
        {history.data ? (
          history.data.points.length > 0 || history.data.previousPoint ? (
            <div className={history.isPlaceholderData ? 'opacity-60' : ''}>
              <PriceChart
                points={history.data.points}
                previousPoint={history.data.previousPoint}
                timeRange={chartRange}
              />
            </div>
          ) : (
            <EmptyState>{t('chart.empty')}</EmptyState>
          )
        ) : history.isPending ? (
          <LoadingState />
        ) : (
          <ErrorState message={errorMessage(history.error)} onRetry={() => history.refetch()} />
        )}
      </Section>

      {status === 'anonymous' && (
        <Section className="card home-invitation space-y-2">
          <h2 className="text-lg font-semibold">{t('home.ctaTitle')}</h2>
          <p className="text-sm text-stone-600">{t('home.ctaBody')}</p>
          <ActionLink href="/register" primary>
            {t('home.ctaButton')}
          </ActionLink>
        </Section>
      )}
    </div>
  );
}
