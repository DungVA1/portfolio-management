'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { PriceChart } from '@/components/charts/price-chart';
import { sharedTimeRange } from '@/components/charts/chart-theme';
import { HoldingsChart } from '@/components/charts/holdings-chart';
import { PortfolioSummaryCard } from '@/components/portfolio-summary-card';
import { RangeFilter } from '@/components/range-filter';
import { RequireAuth } from '@/components/require-auth';
import { EmptyState, ErrorState, LoadingState } from '@/components/states';
import { TransactionForm, transactionToFormValues } from '@/components/transaction-form';
import { TransactionsTable } from '@/components/transactions-table';
import { isApiError } from '@/lib/api/errors';
import { usePortfolioSummary, useTimeline, useTransactionMutations, useTransactions } from '@/lib/api/hooks';
import type { PriceRange, Transaction } from '@/lib/api/types';
import { useErrorMessage } from '@/lib/use-error-message';
import { useEntitlements } from '@/lib/entitlements';

function Detail({ id }: { id: string }) {
  const t = useTranslations();
  const errorMessage = useErrorMessage();
  const [range, setRange] = useState<PriceRange>('30d');
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<Transaction | null>(null);

  const summary = usePortfolioSummary(id);
  const timeline = useTimeline(id, range);
  // the charts share one hover line, one zoom and one time axis so they can be compared
  const chartGroup = `portfolio-${id}`;
  const chartRange = useMemo(
    () => (timeline.data ? sharedTimeRange(timeline.data.prices, timeline.data.markers) : undefined),
    [timeline.data],
  );
  const transactions = useTransactions(id);
  const { create, update, remove } = useTransactionMutations(id);
  const { limit } = useEntitlements();
  const transactionLimit = limit('portfolio.max_transactions');
  const atTransactionLimit = transactionLimit !== undefined && transactionLimit !== null && (summary.data?.transactionCount ?? 0) >= transactionLimit;

  if (summary.isPending) return <LoadingState />;
  if (summary.isError) {
    if (isApiError(summary.error) && summary.error.code === 'NOT_FOUND') return <EmptyState>{t('portfolio.notFound')}</EmptyState>;
    return <ErrorState message={`${t('portfolio.loadError')} ${errorMessage(summary.error)}`} onRetry={() => summary.refetch()} />;
  }

  const closeForm = () => {
    setFormOpen(false);
    setEditing(null);
    create.reset();
    update.reset();
  };

  return (
    <div className="space-y-6">
      <Link href="/portfolio" className="text-sm text-amber-700 underline">
        ← {t('portfolio.back')}
      </Link>

      <PortfolioSummaryCard summary={summary.data} />

      <section className="card space-y-3" aria-labelledby="charts-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="charts-title" className="text-lg font-semibold">
            {t('portfolio.priceChart')}
          </h2>
          <RangeFilter value={range} onChange={setRange} />
        </div>
        {timeline.data ? (
          timeline.data.prices.length > 0 ? (
            <div className={timeline.isPlaceholderData ? 'opacity-60' : ''}>
              <PriceChart points={timeline.data.prices} markers={timeline.data.markers} group={chartGroup} timeRange={chartRange} />
            </div>
          ) : (
            <EmptyState>{t('chart.empty')}</EmptyState>
          )
        ) : timeline.isPending ? (
          <LoadingState />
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
          <LoadingState />
        ) : null}
      </section>

      <section className="card space-y-4" aria-labelledby="tx-title">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 id="tx-title" className="text-lg font-semibold">
            {t('portfolio.transactions')}
          </h2>
          {!formOpen && (
            <button
              type="button"
              className="btn-primary"
              disabled={atTransactionLimit}
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              {t('portfolio.addTransaction')}
            </button>
          )}
        </div>

        {atTransactionLimit && <p className="text-sm text-amber-800">{t('portfolio.transactionLimitReached', { limit: transactionLimit! })}</p>}

        {formOpen && (
          <div className="rounded-lg border border-amber-200 bg-amber-50/40 p-4">
            <h3 className="mb-3 font-semibold">{editing ? t('portfolio.editTransaction') : t('portfolio.addTransaction')}</h3>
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

        {transactions.isPending ? (
          <LoadingState />
        ) : transactions.isError ? (
          <ErrorState message={errorMessage(transactions.error)} onRetry={() => transactions.refetch()} />
        ) : transactions.data.length === 0 ? (
          <EmptyState>{t('portfolio.noTransactions')}</EmptyState>
        ) : (
          <TransactionsTable
            transactions={transactions.data}
            deletingId={remove.isPending ? remove.variables : null}
            onEdit={(tx) => {
              setEditing(tx);
              setFormOpen(true);
              update.reset();
            }}
            onDelete={(tx) => remove.mutate(tx.id)}
          />
        )}
      </section>
    </div>
  );
}

export default function PortfolioDetailPage() {
  const params = useParams<{ id: string }>();
  return <RequireAuth>{params.id ? <Detail id={params.id} /> : <LoadingState />}</RequireAuth>;
}
