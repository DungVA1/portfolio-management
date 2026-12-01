'use client';

import { Button, Section } from '@/components/ui';

import { BackLink } from '@/components/back-link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { BankingPortfolio } from '@/components/banking-portfolio';
import { CryptoPortfolio } from '@/components/crypto-portfolio';
import { PriceChart } from '@/components/charts/price-chart';
import { selectedTimeRange } from '@/components/charts/chart-theme';
import { useChartRange } from '@/components/charts/use-chart-range';
import { HoldingsChart } from '@/components/charts/holdings-chart';
import { useChartRowFocus } from '@/components/charts/use-chart-row-focus';
import { PortfolioName } from '@/components/portfolio-name';
import { PortfolioSummaryCard } from '@/components/portfolio-summary-card';
import { RangeFilter } from '@/components/range-filter';
import { RequireAuth } from '@/components/require-auth';
import { EmptyState, ErrorState } from '@/components/states';
import { LoadingSkeleton, RefreshRegion } from '@/components/loading';
import { TransactionForm, transactionToFormValues } from '@/components/transaction-form';
import { TransactionsTable } from '@/components/transactions-table';
import { isApiError } from '@/lib/api/errors';
import {
  usePortfolio,
  usePortfolioSummary,
  useTimeline,
  useTransactionMutations,
  useTransactions,
} from '@/lib/api/hooks';
import type { Transaction } from '@/lib/api/types';
import { useErrorMessage } from '@/lib/use-error-message';
import { useEntitlements } from '@/lib/entitlements';

function GoldDetail({ id }: { id: string }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const { range, setRange, now } = useChartRange();
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);

  const summary = usePortfolioSummary(id);
  const timeline = useTimeline(id, range);
  // the charts share one hover line, one zoom and one time axis so they can be compared
  const chartGroup = `portfolio-${id}`;
  const rowFocus = useChartRowFocus(chartGroup, timeline.data, range);
  const chartRange = useMemo(
    () => selectedTimeRange(range, now, timeline.data?.prices ?? [], timeline.data?.markers ?? []),
    [range, now, timeline.data],
  );
  const transactions = useTransactions(id);
  const { create, update, remove } = useTransactionMutations(id);
  const { limit } = useEntitlements();
  const transactionLimit = limit('portfolio.max_transactions');
  const atTransactionLimit =
    transactionLimit !== undefined &&
    transactionLimit !== null &&
    (summary.data?.transactionCount ?? 0) >= transactionLimit;

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
    create.reset();
    update.reset();
  };

  return (
    <div className="space-y-6">
      <RefreshRegion loading={summary.isFetching && !summary.isPending}>
        {summary.data ? (
          <PortfolioSummaryCard summary={summary.data} />
        ) : summary.isPending ? (
          <Section className="card">
            <LoadingSkeleton variant="summary" />
          </Section>
        ) : isApiError(summary.error) && summary.error.code === 'NOT_FOUND' ? (
          <EmptyState>{t('portfolio.notFound')}</EmptyState>
        ) : (
          <ErrorState
            message={`${t('portfolio.loadError')} ${errorMessage(summary.error)}`}
            onRetry={() => summary.refetch()}
          />
        )}
      </RefreshRegion>

      <Section className="card space-y-3" aria-labelledby="charts-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="charts-title" className="text-lg font-semibold">
            {t('portfolio.priceChart')}
          </h2>
          <RangeFilter value={range} onChange={setRange} />
        </div>
        <RefreshRegion loading={timeline.isFetching && !timeline.isPending}>
          {timeline.data ? (
            timeline.data.prices.length > 0 || timeline.data.previousPrice ? (
              <div>
                <PriceChart
                  points={timeline.data.prices}
                  previousPoint={timeline.data.previousPrice}
                  markers={timeline.data.markers}
                  group={chartGroup}
                  timeRange={chartRange}
                />
              </div>
            ) : (
              <EmptyState>{t('chart.empty')}</EmptyState>
            )
          ) : timeline.isPending ? (
            <LoadingSkeleton variant="chart" />
          ) : (
            <ErrorState message={errorMessage(timeline.error)} onRetry={() => timeline.refetch()} />
          )}

          <h2 className="pt-2 text-lg font-semibold">{t('portfolio.holdingsChart')}</h2>
          {timeline.data ? (
            timeline.data.markers.length > 0 ? (
              <HoldingsChart markers={timeline.data.markers} group={chartGroup} timeRange={chartRange} />
            ) : (
              <EmptyState>{t('chart.noTransactions')}</EmptyState>
            )
          ) : timeline.isPending ? (
            <LoadingSkeleton variant="chart" />
          ) : null}
        </RefreshRegion>
      </Section>

      <Section className="card space-y-4" aria-labelledby="tx-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="tx-title" className="text-lg font-semibold">
            {t('portfolio.transactions')}
          </h2>
          {!formOpen && (
            <Button
              type="button"
              variant="primary"
              disabled={atTransactionLimit || summary.isPending || transactionLimit === undefined}
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              {t('portfolio.addTransaction')}
            </Button>
          )}
        </div>

        {atTransactionLimit && (
          <p className="text-sm text-amber-800">
            {t('portfolio.transactionLimitReached', { limit: transactionLimit! })}
          </p>
        )}

        {formOpen && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-4">
            <h3 className="mb-3 font-semibold">
              {editing ? t('portfolio.editTransaction') : t('portfolio.addTransaction')}
            </h3>
            <TransactionForm
              key={editing?.id ?? 'new'}
              mode={editing ? 'edit' : 'create'}
              initialValues={editing ? transactionToFormValues(editing) : undefined}
              serverError={editing ? update.error : create.error}
              onCancel={closeForm}
              onSubmit={async (input) => {
                if (editing) await update.mutateAsync({ id: editing.id, input });
                else await create.mutateAsync(input);
                closeForm();
              }}
            />
          </div>
        )}

        {remove.error != null && <ErrorState message={errorMessage(remove.error)} />}

        <RefreshRegion loading={transactions.isFetching && !transactions.isPending}>
          {transactions.isPending ? (
            <LoadingSkeleton variant="records" />
          ) : transactions.isError && !transactions.data ? (
            <ErrorState message={errorMessage(transactions.error)} onRetry={() => transactions.refetch()} />
          ) : transactions.data?.length === 0 ? (
            <EmptyState>{t('portfolio.noTransactions')}</EmptyState>
          ) : (
            <TransactionsTable
              transactions={transactions.data ?? []}
              onRowFocus={(tx) => {
                if (
                  range !== 'all' &&
                  !timeline.data?.markers.some((marker) => marker.transactionId === tx.id)
                )
                  setRange('all');
                rowFocus.focus(tx.occurredAt);
              }}
              onRowBlur={rowFocus.clear}
              deletingId={remove.isPending ? remove.variables : null}
              onEdit={(tx) => {
                setEditing(tx);
                setFormOpen(true);
                update.reset();
              }}
              onDelete={(tx) => remove.mutateAsync(tx.id)}
            />
          )}
        </RefreshRegion>
      </Section>
    </div>
  );
}

function Detail({ id }: { id: string }) {
  const portfolio = usePortfolio(id);
  const errorMessage = useErrorMessage();
  const common = useTranslations('common');
  if (portfolio.isPending) return <LoadingSkeleton variant="portfolio" />;
  if (portfolio.isError && !portfolio.data)
    return <ErrorState message={errorMessage(portfolio.error)} onRetry={() => portfolio.refetch()} />;
  const p = portfolio.data;
  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <BackLink href="/portfolio">{common('back')}</BackLink>
        <PortfolioName portfolio={p} heading="h1" />
      </header>
      {p.assetType === 'GOLD' ? (
        <GoldDetail id={id} />
      ) : p.assetType === 'CRYPTO' ? (
        <CryptoPortfolio id={id} />
      ) : (
        <BankingPortfolio id={id} />
      )}
    </div>
  );
}

export default function PortfolioDetailPage() {
  const params = useParams<{ id: string }>();
  return (
    <RequireAuth>
      {params.id ? <Detail id={params.id} /> : <LoadingSkeleton variant="portfolio" />}
    </RequireAuth>
  );
}
