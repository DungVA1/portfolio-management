'use client';

import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import type { AvailablePlan, PlanSummary } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { useErrorMessage } from '@/lib/use-error-message';
import { EmptyState, ErrorState, LoadingState } from './states';

export function AccountPlan({ plan }: { plan?: PlanSummary }) {
  const t = useTranslations('plans');
  const common = useTranslations('common');
  const { client } = useAuth();
  const errorMessage = useErrorMessage();
  const dialog = useRef<HTMLDialogElement>(null);
  const [plans, setPlans] = useState<AvailablePlan[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const loadPlans = async () => {
    setLoading(true);
    setError(null);
    try {
      setPlans(await client.request<AvailablePlan[]>('/plans'));
    } catch (cause) {
      setError(cause);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section
      className="card flex flex-wrap items-center justify-between gap-3"
      aria-labelledby="account-plan-title"
    >
      <div>
        <h2 id="account-plan-title" className="text-lg font-semibold">
          {t('yourPlan')}
        </h2>
        <p className="mt-1 font-medium text-amber-800">{plan?.name ?? common('notAvailable')}</p>
      </div>
      <button
        type="button"
        className="btn-primary"
        onClick={() => {
          dialog.current?.showModal();
          void loadPlans();
        }}
      >
        {t('upgradePlan')}
      </button>

      <dialog
        ref={dialog}
        aria-labelledby="plan-comparison-title"
        className="m-auto max-h-[90dvh] w-11/12 max-w-3xl overflow-y-auto rounded-2xl border border-stone-200 bg-white p-5 text-stone-900 shadow-xl backdrop:bg-black/40 sm:p-6"
      >
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 id="plan-comparison-title" className="text-xl font-semibold">
            {t('compareTitle')}
          </h2>
          <button type="button" className="btn-secondary" onClick={() => dialog.current?.close()}>
            {common('close')}
          </button>
        </div>
        <p className="text-sm text-stone-600">{t('compareDescription')}</p>
        <p
          id="plan-upgrade-unavailable"
          className="my-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
        >
          {t('unavailable')}
        </p>

        {loading ? (
          <LoadingState />
        ) : error ? (
          <ErrorState
            message={errorMessage(error)}
            onRetry={() => {
              void loadPlans();
            }}
          />
        ) : plans.length === 0 ? (
          <EmptyState>{t('noPlans')}</EmptyState>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {plans.map((option) => {
              const current = option.code === plan?.code;
              return (
                <article
                  key={option.code}
                  className={`flex flex-col rounded-xl border p-5 ${current ? 'border-amber-400 bg-amber-50/40' : 'border-stone-200'}`}
                >
                  <div className="mb-5 flex flex-wrap items-center gap-2">
                    <h3 className="text-lg font-semibold">{option.name}</h3>
                    {current && (
                      <span className="rounded-full bg-amber-100 px-2 py-1 text-xs font-medium text-amber-900">
                        {t('current')}
                      </span>
                    )}
                  </div>
                  <dl className="mb-6 space-y-4 text-sm">
                    <div>
                      <dt className="text-stone-600">{t('portfolios')}</dt>
                      <dd className="mt-1 font-semibold">
                        {option.maxPortfolios === null
                          ? t('unlimited')
                          : t('portfolioCount', { count: option.maxPortfolios })}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-stone-600">{t('transactionsPerPortfolio')}</dt>
                      <dd className="mt-1 font-semibold">
                        {option.maxTransactionsPerPortfolio === null
                          ? t('unlimited')
                          : t('transactionCount', { count: option.maxTransactionsPerPortfolio })}
                      </dd>
                    </div>
                  </dl>
                  <button
                    type="button"
                    className="btn-secondary mt-auto w-full"
                    disabled
                    aria-describedby="plan-upgrade-unavailable"
                  >
                    {current ? t('current') : t('choosePlan', { name: option.name })}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </dialog>
    </section>
  );
}
