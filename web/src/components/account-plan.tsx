'use client';

import { Tag } from 'antd';
import { useTranslations } from 'next-intl';
import type { PlanSummary } from '@/lib/api/types';
import { ActionLink, Section } from './ui';

export function AccountPlan({ plan }: { plan?: PlanSummary }) {
  const t = useTranslations('plans');
  const common = useTranslations('common');
  return (
    <Section
      className="card flex flex-wrap items-center justify-between gap-3"
      aria-labelledby="account-plan-title"
    >
      <div>
        <h2 id="account-plan-title" className="text-lg font-semibold">
          {t('yourPlan')}
        </h2>
        <Tag color="gold">{plan?.name ?? common('notAvailable')}</Tag>
      </div>
      <ActionLink href="/plans?from=%2Faccount" primary>
        {t('upgradePlan')}
      </ActionLink>
    </Section>
  );
}
