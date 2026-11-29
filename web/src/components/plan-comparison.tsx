'use client';

import { useQuery } from '@tanstack/react-query';
import { Alert, Button, Card, Tag } from 'antd';
import { useTranslations } from 'next-intl';
import type { AvailablePlan } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { useErrorMessage } from '@/lib/use-error-message';
import { EmptyState, ErrorState, LoadingState } from './states';

/** Plan choices and limits come from the database; purchasing stays disabled until billing is available. */
export function PlanComparison({ currentPlanCode }: { currentPlanCode?: string }) {
  const t = useTranslations('plans');
  const { client } = useAuth();
  const errorMessage = useErrorMessage();
  const plans = useQuery({ queryKey: ['plans'], queryFn: () => client.request<AvailablePlan[]>('/plans') });
  return (
    <div className="space-y-4">
      <p>{t('compareDescription')}</p>
      <Alert type="info" showIcon title={t('unavailable')} />
      {plans.isPending ? (
        <LoadingState />
      ) : plans.isError ? (
        <ErrorState message={errorMessage(plans.error)} onRetry={() => void plans.refetch()} />
      ) : !plans.data.length ? (
        <EmptyState>{t('noPlans')}</EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {plans.data.map((option) => (
            <Card
              key={option.code}
              size="small"
              title={
                <span>
                  {option.name} {option.code === currentPlanCode && <Tag color="gold">{t('current')}</Tag>}
                </span>
              }
            >
              <dl className="space-y-4 text-sm">
                <div>
                  <dt>{t('portfolios')}</dt>
                  <dd className="font-semibold">
                    {option.maxPortfolios === null
                      ? t('unlimited')
                      : t('portfolioCount', { count: option.maxPortfolios })}
                  </dd>
                </div>
                <div>
                  <dt>{t('transactionsPerPortfolio')}</dt>
                  <dd className="font-semibold">
                    {option.maxTransactionsPerPortfolio === null
                      ? t('unlimited')
                      : t('transactionCount', { count: option.maxTransactionsPerPortfolio })}
                  </dd>
                </div>
              </dl>
              <Button block disabled className="mt-4">
                {option.code === currentPlanCode ? t('current') : t('choosePlan', { name: option.name })}
              </Button>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
