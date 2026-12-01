'use client';

import { useTranslations } from 'next-intl';
import type { AvailablePlan } from '@/lib/api/types';

/** Keep current-plan details and plan comparisons consistent with the database catalogue. */
export function PlanDetails({ plan, className = 'space-y-4' }: { plan: AvailablePlan; className?: string }) {
  const t = useTranslations('plans');
  return (
    <dl className={`text-sm ${className}`}>
      <div>
        <dt className="text-stone-500">{t('portfolios')}</dt>
        <dd className="font-semibold">
          {plan.maxPortfolios === null ? t('unlimited') : t('portfolioCount', { count: plan.maxPortfolios })}
        </dd>
      </div>
      <div>
        <dt className="text-stone-500">{t('transactionsPerPortfolio')}</dt>
        <dd className="font-semibold">
          {plan.maxTransactionsPerPortfolio === null
            ? t('unlimited')
            : t('transactionCount', { count: plan.maxTransactionsPerPortfolio })}
        </dd>
      </div>
    </dl>
  );
}
