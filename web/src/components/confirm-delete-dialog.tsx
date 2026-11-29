'use client';

import { Modal } from 'antd';
import { useId, useState } from 'react';
import { useTranslations } from 'next-intl';

/** Ant Design owns focus trapping, Escape, loading and trigger-focus restoration. */
export function ConfirmDeleteDialog({
  open,
  description,
  busy = false,
  onClose,
  onConfirm,
}: {
  open: boolean;
  description: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: () => unknown | Promise<unknown>;
}) {
  const t = useTranslations('common');
  const id = useId();
  const [confirming, setConfirming] = useState(false);
  const pending = busy || confirming;
  return (
    <Modal
      open={open}
      centered
      title={t('deleteTitle')}
      aria-describedby={id}
      okText={pending ? t('deleting') : t('confirmDelete')}
      cancelText={t('cancel')}
      confirmLoading={pending}
      okButtonProps={{ danger: true, disabled: pending }}
      cancelButtonProps={{ disabled: pending, autoFocus: true }}
      closable={!pending}
      keyboard={!pending}
      mask={{ closable: !pending, blur: false }}
      onCancel={() => {
        if (!pending) onClose();
      }}
      onOk={async () => {
        setConfirming(true);
        try {
          await onConfirm();
        } catch {
          /* The parent displays API errors. */
        } finally {
          setConfirming(false);
          onClose();
        }
      }}
    >
      <p id={id}>{description}</p>
    </Modal>
  );
}
