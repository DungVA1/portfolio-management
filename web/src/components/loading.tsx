'use client';

import { LoadingOutlined } from '@ant-design/icons';
import { Skeleton, Spin } from 'antd';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { Section } from './ui';

type SkeletonVariant =
  | 'summary'
  | 'overview-summary'
  | 'quotes'
  | 'chart'
  | 'records'
  | 'overview'
  | 'portfolio'
  | 'asset'
  | 'form'
  | 'plans'
  | 'account'
  | 'home';

function Lines({ rows = 3 }: { rows?: number }) {
  return (
    <Skeleton
      active
      title={false}
      paragraph={{ rows, width: Array.from({ length: rows }, (_, i) => (i % 2 ? '65%' : '90%')) }}
    />
  );
}

function Placeholder({ variant }: { variant: SkeletonVariant }) {
  if (variant === 'chart')
    return (
      <div className="skeleton-chart">
        <Skeleton.Node active style={{ width: '100%', height: '100%' }}>
          <span />
        </Skeleton.Node>
      </div>
    );
  if (variant === 'records')
    return (
      <div className="space-y-5">
        {[0, 1, 2].map((key) => (
          <Lines key={key} rows={2} />
        ))}
      </div>
    );
  if (variant === 'quotes')
    return (
      <div className="space-y-5">
        <Lines rows={1} />
        <div className="grid gap-4 sm:grid-cols-2">
          {[0, 1].map((key) => (
            <div key={key} className="space-y-4 rounded-xl border border-stone-100 p-5">
              <Skeleton.Input active size="small" />
              <Skeleton.Input active block size="large" />
              <Lines rows={1} />
            </div>
          ))}
        </div>
        <Lines rows={1} />
      </div>
    );
  if (variant === 'summary' || variant === 'overview-summary')
    return (
      <div className={`grid gap-6 sm:grid-cols-2 ${variant === 'summary' ? 'md:grid-cols-3' : ''}`}>
        {(variant === 'summary' ? [0, 1, 2] : [0, 1]).map((key) => (
          <div key={key} className="space-y-3">
            <Skeleton.Input active size="small" />
            <Skeleton.Input active block size="large" />
          </div>
        ))}
      </div>
    );
  if (variant === 'form')
    return (
      <div className="auth-shell mx-auto max-w-sm">
        <Section className="card space-y-6">
          <Lines rows={1} />
          {[0, 1, 2].map((key) => (
            <Skeleton.Input active block key={key} />
          ))}
          <Skeleton.Button active block />
        </Section>
      </div>
    );
  if (variant === 'plans')
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        {[0, 1].map((key) => (
          <Section key={key} className="card space-y-6">
            <Lines />
            <Skeleton.Button active block />
          </Section>
        ))}
      </div>
    );
  if (variant === 'overview')
    return (
      <div className="space-y-6">
        <Skeleton.Input active size="large" />
        {[0, 1, 2].map((key) => (
          <Section key={key} className="card space-y-5">
            <Lines rows={1} />
            <Placeholder variant="overview-summary" />
          </Section>
        ))}
      </div>
    );
  if (variant === 'account')
    return (
      <div className="mx-auto max-w-2xl space-y-6">
        <Skeleton.Input active size="large" />
        {[0, 1, 2].map((key) => (
          <Section key={key} className="card space-y-6">
            <Lines rows={2} />
            <Skeleton.Input active block />
          </Section>
        ))}
      </div>
    );
  return (
    <div className="space-y-6">
      {variant === 'portfolio' && <Skeleton.Input active size="large" />}
      <Section className="card">
        <Placeholder variant={variant === 'home' ? 'quotes' : 'summary'} />
      </Section>
      <Section className="card space-y-5">
        <Lines rows={1} />
        <Placeholder variant="chart" />
      </Section>
      {(variant === 'portfolio' || variant === 'asset') && (
        <Section className="card">
          <Placeholder variant="records" />
        </Section>
      )}
    </div>
  );
}

/** First loads reserve each region's shape; financial data never appears as fabricated numbers. */
export function LoadingSkeleton({
  variant = 'summary',
  label,
}: {
  variant?: SkeletonVariant;
  label?: string;
}) {
  const t = useTranslations('common');
  return (
    <div
      className="loading-skeleton"
      role="status"
      aria-live="polite"
      aria-label={label ?? t('loading')}
      aria-busy="true"
      data-skeleton={variant}
    >
      <div aria-hidden="true">
        <Placeholder variant={variant} />
      </div>
    </div>
  );
}

/** Delayed circular feedback for a region update; existing content and focus remain mounted. */
export function RefreshIndicator({ loading }: { loading: boolean }) {
  const t = useTranslations('common');
  return loading ? (
    <span className="refresh-indicator" role="status" aria-label={t('loading')}>
      <Spin size="small" delay={150} indicator={<LoadingOutlined spin />} />
    </span>
  ) : null;
}

export function RefreshRegion({ loading, children }: { loading: boolean; children: ReactNode }) {
  return (
    <div className="refresh-region" aria-busy={loading}>
      {children}
      <RefreshIndicator loading={loading} />
    </div>
  );
}
