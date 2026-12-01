'use client';

import { useTranslations } from 'next-intl';
import { useSearchParams } from 'next/navigation';
import { Suspense } from 'react';
import { BackLink } from '@/components/back-link';
import { PlanComparison } from '@/components/plan-comparison';
import { RequireAuth } from '@/components/require-auth';
import { Section } from '@/components/ui';
import { LoadingSkeleton } from '@/components/loading';
import { useAuth } from '@/lib/auth/auth-context';
import { useMe } from '@/lib/api/hooks';

function Plans() {
  const t = useTranslations();
  const { user } = useAuth();
  const me = useMe();
  const searchParams = useSearchParams();
  const backHref = searchParams.get('from') === '/account' ? '/account' : '/portfolio';
  return (
    <div className="space-y-4">
      <BackLink href={backHref}>{t('common.back')}</BackLink>
      <Section className="card space-y-4">
        <h1 className="text-xl font-semibold">{t('plans.upgradePlan')}</h1>
        <PlanComparison currentPlanCode={(me.data ?? user)?.plan?.code} />
      </Section>
    </div>
  );
}

export default function PlansPage() {
  return (
    <RequireAuth>
      <Suspense fallback={<LoadingSkeleton variant="plans" />}>
        <Plans />
      </Suspense>
    </RequireAuth>
  );
}
