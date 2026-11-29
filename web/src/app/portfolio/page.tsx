'use client';

import { useLocale, useTranslations } from 'next-intl';
import { PortfolioSummaryCard } from '@/components/portfolio-summary-card';
import { RequireAuth } from '@/components/require-auth';
import { Stat, toneOf } from '@/components/stat';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { useTotalSummary } from '@/lib/api/hooks';
import { formatSignedVnd, formatVnd } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { useEntitlements } from '@/lib/entitlements';

function Overview() {
  const t = useTranslations();
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const summary = useTotalSummary();
  const { limit } = useEntitlements();
  const portfolioLimit = limit('portfolio.max_count');

  if (summary.isPending) return <LoadingState />;
  if (summary.isError)
    return <ErrorState message={`${t('portfolio.loadError')} ${errorMessage(summary.error)}`} onRetry={() => summary.refetch()} />;

  const s = summary.data;
  const na = t('common.notAvailable');
  const vnd = (v: string | null) => (v == null ? na : formatVnd(v, locale));
  const signed = (v: string | null) => (v == null ? na : formatSignedVnd(v, locale));

  return (
    <div className="space-y-6">
      <h1 className="text-xl font-semibold">{t('portfolio.overviewTitle')}</h1>
      {portfolioLimit !== undefined && portfolioLimit !== null && (
        <p className="text-sm text-stone-600">{t('portfolio.planUsage', { count: s.portfolioCount, limit: portfolioLimit })}</p>
      )}

      <section className="card" aria-labelledby="totals-title">
        <h2 id="totals-title" className="mb-3 text-lg font-semibold">
          {t('portfolio.totalTitle')}
        </h2>
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat size="lg" label={t('portfolio.valueAtSell')} value={vnd(s.valueAtSellPrice)} />
          <Stat label={t('portfolio.valueAtBuy')} value={vnd(s.valueAtBuyPrice)} />
          <Stat label={t('portfolio.spreadValue')} value={vnd(s.spreadValue)} />
          <Stat label={t('portfolio.costBasis')} value={formatVnd(s.costBasis, locale)} />
          <Stat label={t('portfolio.unrealisedSell')} value={signed(s.unrealisedPnlAtSellPrice)} tone={toneOf(s.unrealisedPnlAtSellPrice)} />
          <Stat label={t('portfolio.unrealisedBuy')} value={signed(s.unrealisedPnlAtBuyPrice)} tone={toneOf(s.unrealisedPnlAtBuyPrice)} />
          <Stat label={t('portfolio.realised')} value={formatSignedVnd(s.realisedPnl, locale)} tone={toneOf(s.realisedPnl)} />
        </dl>
      </section>

      {s.portfolios.length === 0 ? (
        <EmptyState>{t('portfolio.noPortfolios')}</EmptyState>
      ) : (
        s.portfolios.map((p) => <PortfolioSummaryCard key={p.portfolioId} summary={p} linkToDetail />)
      )}
    </div>
  );
}

export default function PortfolioOverviewPage() {
  return (
    <RequireAuth>
      <Overview />
    </RequireAuth>
  );
}
