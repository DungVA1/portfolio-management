'use client';

import { Tag } from 'antd';
import { useTranslations } from 'next-intl';
import type { PlanSummary } from '@/lib/api/types';
import { usePlans } from '@/lib/api/hooks';
import { useErrorMessage } from '@/lib/use-error-message';
import { PlanDetails } from './plan-details';
import { ErrorState } from './states';
import { LoadingSkeleton, RefreshRegion } from './loading';
import { ActionLink, Section } from './ui';

export function AccountPlan({ plan }: { plan?: PlanSummary }) {
  const t = useTranslations('plans');
  const common = useTranslations('common');
  const plans = usePlans();
  const errorMessage = useErrorMessage();
  const currentPlan = plans.data?.find((option) => option.code === plan?.code);
  return (
    <Section className="card space-y-4" aria-labelledby="account-plan-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 id="account-plan-title" className="text-lg font-semibold">
            {t('yourPlan')}
          </h2>
          <Tag color="gold">{currentPlan?.name ?? plan?.name ?? common('notAvailable')}</Tag>
        </div>
        <ActionLink href="/plans?from=%2Faccount" primary>
          {t('upgradePlan')}
        </ActionLink>
      </div>
      <RefreshRegion loading={plans.isFetching && !plans.isPending}>
        {plans.isPending ? (
          <LoadingSkeleton variant="summary" />
        ) : plans.isError && !plans.data ? (
          <ErrorState message={errorMessage(plans.error)} onRetry={() => void plans.refetch()} />
        ) : currentPlan ? (
          <PlanDetails plan={currentPlan} className="grid gap-4 sm:grid-cols-2" />
        ) : (
          <p className="text-sm text-stone-500">{t('detailsUnavailable')}</p>
        )}
      </RefreshRegion>
    </Section>
  );
}
