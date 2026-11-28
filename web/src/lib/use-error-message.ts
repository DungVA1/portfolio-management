'use client';

import { useTranslations } from 'next-intl';
import { isApiError } from '@/lib/api/errors';

type ValidationDetail = { path?: string; message?: string };

/** Maps API errors (stable `code`) to a translated, human readable message. */
export function useErrorMessage(): (error: unknown) => string {
  const t = useTranslations('errors');
  return (error: unknown) => {
    if (!isApiError(error)) return t('UNKNOWN');
    if (error.code === 'INSUFFICIENT_QUANTITY') {
      const details = (error.details ?? {}) as { shortByChi?: string };
      return t('INSUFFICIENT_QUANTITY', { shortBy: details.shortByChi ?? '?' });
    }
    if (error.code === 'VALIDATION_ERROR' && Array.isArray(error.details) && error.details.length > 0) {
      const parts = (error.details as ValidationDetail[])
        .map((d) => [d.path, d.message].filter(Boolean).join(': '))
        .filter(Boolean);
      return `${t('VALIDATION_ERROR')} ${parts.join('; ')}`;
    }
    if (t.has(error.code as 'UNKNOWN')) return t(error.code as 'UNKNOWN');
    return error.message || t('UNKNOWN');
  };
}
