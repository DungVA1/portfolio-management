'use client';
import { CreatePortfolio } from '@/components/portfolio-controls';
import { useTranslations } from 'next-intl';
import { PortfolioOverviewCard } from '@/components/portfolio-overview-card';
import { RequireAuth } from '@/components/require-auth';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { usePortfolios, useTotalSummary } from '@/lib/api/hooks';
import { useErrorMessage } from '@/lib/use-error-message';
import { useEntitlements } from '@/lib/entitlements';

function Overview() {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const summary = useTotalSummary();
  const portfolios = usePortfolios();
  const { limit, isLoading: limitsLoading } = useEntitlements();
  const portfolioLimit = limit('portfolio.max_count');

  if (summary.isPending || portfolios.isPending || limitsLoading) return <LoadingState />;
  if (summary.isError)
    return (
      <ErrorState
        message={`${t('portfolio.loadError')} ${errorMessage(summary.error)}`}
        onRetry={() => summary.refetch()}
      />
    );

  if (portfolios.isError)
    return <ErrorState message={errorMessage(portfolios.error)} onRetry={() => portfolios.refetch()} />;
  const s = summary.data;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3">
        <h1 className="min-w-0 text-xl font-semibold">{t('portfolio.overviewTitle')}</h1>
        <CreatePortfolio disabled={portfolioLimit != null && portfolios.data.length >= portfolioLimit} />
      </div>
      {portfolios.data.length === 0 ? (
        <EmptyState>{t('portfolio.noPortfolios')}</EmptyState>
      ) : (
        portfolios.data.map((portfolio) => (
          <PortfolioOverviewCard
            key={portfolio.id}
            portfolio={portfolio}
            goldSummary={s.portfolios.find((gold) => gold.portfolioId === portfolio.id)}
          />
        ))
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
