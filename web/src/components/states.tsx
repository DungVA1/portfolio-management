'use client';

import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

export function LoadingState({ label, className = '' }: { label?: string; className?: string }) {
  const t = useTranslations('common');
  return (
    <div role="status" aria-live="polite" className={`flex items-center gap-2 py-8 text-sm text-stone-500 ${className}`}>
      <span className="h-4 w-4 animate-spin rounded-full border-2 border-stone-300 border-t-amber-600" aria-hidden />
      {label ?? t('loading')}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  const t = useTranslations('common');
  return (
    <div role="alert" className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-800">
      <p>{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="mt-2 font-medium underline">
          {t('retry')}
        </button>
      )}
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-lg border border-dashed border-stone-300 p-6 text-center text-sm text-stone-500">
      {children}
    </div>
  );
}

export function WarningBanner({ children }: { children: ReactNode }) {
  return (
    <div role="alert" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      {children}
    </div>
  );
}
