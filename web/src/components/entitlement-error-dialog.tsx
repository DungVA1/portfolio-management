'use client';

import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { entitlementErrorStore } from '@/lib/entitlement-errors';

/** Simple dialog for FEATURE_LOCKED / LIMIT_REACHED. No pricing page exists yet (PLAN.md 16.8). */
export function EntitlementErrorDialog() {
  const t = useTranslations('upgrade');
  const error = useSyncExternalStore(entitlementErrorStore.subscribe, entitlementErrorStore.get, () => null);
  if (!error) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="presentation">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="entitlement-dialog-title"
        className="w-full max-w-sm rounded-xl bg-white p-5 shadow-xl"
      >
        <h2 id="entitlement-dialog-title" className="text-lg font-semibold">
          {t('title')}
        </h2>
        <p className="mt-2 text-sm text-stone-600">
          {error.code === 'LIMIT_REACHED' ? t('limitReached', { limit: error.limit ?? '?' }) : t('featureLocked')}
        </p>
        <div className="mt-4 flex justify-end">
          <button type="button" className="btn-primary" onClick={() => entitlementErrorStore.clear()}>
            {t('close')}
          </button>
        </div>
      </div>
    </div>
  );
}
