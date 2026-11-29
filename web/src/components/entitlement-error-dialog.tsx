'use client';

import { Button, Modal } from 'antd';
import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { entitlementErrorStore } from '@/lib/entitlement-errors';

export function EntitlementErrorDialog() {
  const t = useTranslations('upgrade');
  const error = useSyncExternalStore(entitlementErrorStore.subscribe, entitlementErrorStore.get, () => null);
  return (
    <Modal
      open={!!error}
      centered
      title={t('title')}
      onCancel={() => entitlementErrorStore.clear()}
      footer={
        <Button type="primary" onClick={() => entitlementErrorStore.clear()}>
          {t('close')}
        </Button>
      }
    >
      {error && (
        <p>
          {error.code === 'LIMIT_REACHED'
            ? t('limitReached', { limit: error.limit ?? '?' })
            : t('featureLocked')}
        </p>
      )}
    </Modal>
  );
}
