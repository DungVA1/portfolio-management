'use client';
import { useIsMutating } from '@tanstack/react-query';
import { CreatePortfolio } from '@/components/portfolio-controls';
import { useTranslations } from 'next-intl';
import { PortfolioOverviewCard } from '@/components/portfolio-overview-card';
import { RequireAuth } from '@/components/require-auth';
import { EmptyState, ErrorState } from '@/components/states';
import { LoadingSkeleton, RefreshIndicator } from '@/components/loading';
import { useTotalSummary } from '@/lib/api/hooks';
import { useErrorMessage } from '@/lib/use-error-message';
import { useEntitlements } from '@/lib/entitlements';

function Overview() {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const summary = useTotalSummary();
  const updating = useIsMutating({ mutationKey: ['portfolio-write'] }) > 0;
  const { limit, isLoading: limitsLoading } = useEntitlements();
  const portfolioLimit = limit('portfolio.max_count');

  if (summary.isPending || limitsLoading) return <LoadingSkeleton variant="overview" />;
  if (summary.isError && !summary.data)
    return (
      <ErrorState
        message={`${t('portfolio.loadError')} ${errorMessage(summary.error)}`}
        onRetry={() => summary.refetch()}
      />
    );

  const s = summary.data;

  return (
    <div className="space-y-6">
      <div className="relative flex items-center justify-between gap-3">
        <RefreshIndicator loading={summary.isFetching && !summary.isPending && !updating} />
        <h1 className="min-w-0 text-xl font-semibold">{t('portfolio.overviewTitle')}</h1>
        <CreatePortfolio disabled={portfolioLimit != null && s.portfolios.length >= portfolioLimit} />
      </div>
      {s.portfolios.length === 0 ? (
        <EmptyState>{t('portfolio.noPortfolios')}</EmptyState>
      ) : (
        s.portfolios.map((portfolio) => <PortfolioOverviewCard key={portfolio.id} portfolio={portfolio} />)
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
