'use client';

import { LoadingOutlined } from '@ant-design/icons';
import { Alert, Button, Empty, Spin } from 'antd';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

export function LoadingState({ label, className = '' }: { label?: string; className?: string }) {
  const t = useTranslations('common');
  return (
    <div role="status" aria-live="polite" className={`flex items-center gap-2 py-3 text-sm ${className}`}>
      <Spin size="small" indicator={<LoadingOutlined spin />} />
      {label ?? t('loading')}
    </div>
  );
}
export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const t = useTranslations('common');
  return (
    <Alert
      type="error"
      showIcon
      title={message}
      action={
        onRetry ? (
          <Button size="small" onClick={onRetry}>
            {t('retry')}
          </Button>
        ) : undefined
      }
    />
  );
}
export function EmptyState({ children }: { children: ReactNode }) {
  return <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={children} />;
}
export function WarningBanner({ children }: { children: ReactNode }) {
  return <Alert type="warning" showIcon title={children} />;
}
