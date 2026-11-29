'use client';

import { Button, TextInput, Form, ActionLink } from './ui';
import { Modal, Popover } from 'antd';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { usePortfolioWrite } from '@/lib/api/hooks';
import type { Portfolio } from '@/lib/api/types';
import { useEntitlements } from '@/lib/entitlements';
import { useErrorMessage } from '@/lib/use-error-message';
import { RecordActions } from './asset-fields';
import { Select } from './select';
import { ErrorState } from './states';

export function CreatePortfolio({ disabled }: { disabled: boolean }) {
  const t = useTranslations('assets');
  const common = useTranslations('common');
  const plans = useTranslations('plans');
  const write = usePortfolioWrite();
  const errorMessage = useErrorMessage();
  const { has } = useEntitlements();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Popover
        placement="bottomRight"
        trigger={['hover', 'focus', 'click']}
        open={disabled ? undefined : false}
        content={
          <div className="max-w-64 space-y-3">
            <p>{t('portfolioCapUpgrade')}</p>
            <ActionLink href="/plans?from=%2Fportfolio" primary>
              {plans('upgradePlan')}
            </ActionLink>
          </div>
        }
      >
        <span
          className="inline-flex shrink-0"
          tabIndex={disabled ? 0 : undefined}
          aria-label={disabled ? t('portfolioCap') : undefined}
        >
          <Button
            type="button"
            variant="primary"
            disabled={disabled}
            style={disabled ? { pointerEvents: 'none' } : undefined}
            onClick={() => {
              setOpen(true);
              write.reset();
            }}
          >
            {t('createPortfolio')}
          </Button>
        </span>
      </Popover>
      <Modal
        title={t('createPortfolio')}
        open={open && !disabled}
        footer={null}
        centered
        destroyOnHidden
        onCancel={() => setOpen(false)}
        closable={!write.isPending}
        keyboard={!write.isPending}
        mask={{ closable: !write.isPending, blur: false }}
      >
        <Form
          className="space-y-4"
          onSubmit={async (event) => {
            event.preventDefault();
            const data = new FormData(event.currentTarget);
            try {
              await write.mutateAsync({
                path: '/portfolios',
                method: 'POST',
                body: { name: data.get('name'), assetType: data.get('assetType') },
              });
              setOpen(false);
            } catch {
              /* Keep inputs and show the localized error below. */
            }
          }}
        >
          <label className="block">
            <span className="label">{t('portfolioName')}</span>
            <TextInput name="name" required maxLength={60} autoFocus />
          </label>
          <label className="block">
            <span className="label">{t('assetType')}</span>
            <Select name="assetType">
              <option value="GOLD">{t('GOLD')}</option>
              <option value="CRYPTO" disabled={!has('portfolio.crypto')}>
                {t('CRYPTO')}
              </option>
              <option value="BANKING" disabled={!has('portfolio.banking')}>
                {t('BANKING')}
              </option>
            </Select>
          </label>
          {write.error && <ErrorState message={errorMessage(write.error)} />}
          <div className="flex justify-end gap-2">
            <Button type="button" disabled={write.isPending} onClick={() => setOpen(false)}>
              {common('cancel')}
            </Button>
            <Button variant="primary" loading={write.isPending} disabled={write.isPending}>
              {t('save')}
            </Button>
          </div>
        </Form>
      </Modal>
    </>
  );
}

export function PortfolioControls({
  portfolio,
  redirectOnDelete = false,
  disabled = false,
}: {
  portfolio: Portfolio;
  redirectOnDelete?: boolean;
  disabled?: boolean;
}) {
  const t = useTranslations('assets');
  const write = usePortfolioWrite();
  const errorMessage = useErrorMessage();
  const router = useRouter();
  return (
    <div className="space-y-2">
      <RecordActions
        outlined
        disabled={disabled || write.isPending}
        confirmDescription={t('deletePortfolioWarning', { name: portfolio.name })}
        onDelete={async () => {
          await write.mutateAsync({ path: `/portfolios/${portfolio.id}`, method: 'DELETE' });
          if (redirectOnDelete) router.replace('/portfolio');
        }}
      />

      {write.error && <ErrorState message={errorMessage(write.error)} />}
    </div>
  );
}
