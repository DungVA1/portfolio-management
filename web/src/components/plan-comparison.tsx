'use client';

import { Alert, Button, Card, Tag } from 'antd';
import { useTranslations } from 'next-intl';
import { usePlans } from '@/lib/api/hooks';
import { useErrorMessage } from '@/lib/use-error-message';
import { EmptyState, ErrorState } from './states';
import { LoadingSkeleton, RefreshRegion } from './loading';
import { PlanDetails } from './plan-details';

/** Plan choices and limits come from the database; purchasing stays disabled until billing is available. */
export function PlanComparison({ currentPlanCode }: { currentPlanCode?: string }) {
  const t = useTranslations('plans');
  const errorMessage = useErrorMessage();
  const plans = usePlans();
  return (
    <div className="space-y-4">
      <p>{t('compareDescription')}</p>
      <Alert type="info" showIcon title={t('unavailable')} />
      <RefreshRegion loading={plans.isFetching && !plans.isPending}>
        {plans.isPending ? (
          <LoadingSkeleton variant="plans" />
        ) : plans.isError && !plans.data ? (
          <ErrorState message={errorMessage(plans.error)} onRetry={() => void plans.refetch()} />
        ) : !plans.data.length ? (
          <EmptyState>{t('noPlans')}</EmptyState>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {plans.data.map((option) => (
              <Card
                key={option.code}
                className={option.code === currentPlanCode ? 'plan-card plan-card-current' : 'plan-card'}
                size="small"
                title={
                  <span>
                    {option.name} {option.code === currentPlanCode && <Tag color="gold">{t('current')}</Tag>}
                  </span>
                }
              >
                <PlanDetails plan={option} />
                <Button block disabled className="mt-4">
                  {option.code === currentPlanCode ? t('current') : t('choosePlan', { name: option.name })}
                </Button>
              </Card>
            ))}
          </div>
        )}
      </RefreshRegion>
    </div>
  );
}
