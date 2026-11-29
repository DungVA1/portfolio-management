'use client';
import { renderMoney } from '@/components/money-amount';

import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { MoneyAmount } from './money-amount';
import type { CryptoTrade, Deposit } from '@/lib/api/types';
import { formatCoinQuantity, formatDate, formatDateTime, formatQuantity, formatVnd } from '@/lib/format';
import { PortfolioRecordsTable } from './portfolio-records-table';
import { RecordActions } from './asset-fields';
import { TransactionTypeBadge } from './transaction-type-badge';

type Actions<Row> = {
  onEdit: (row: Row) => void;
  onDelete: (row: Row) => void | Promise<unknown>;
  busy: boolean;
};

export function CryptoTradesTable({
  trades,
  onEdit,
  onDelete,
  busy,
  onRowFocus,
  onRowBlur,
}: Actions<CryptoTrade> & {
  trades: CryptoTrade[];
  onRowFocus?: (trade: CryptoTrade) => void;
  onRowBlur?: () => void;
}) {
  const t = useTranslations('assets');
  const tx = useTranslations('tx');
  const locale = useLocale();
  const actions = (row: CryptoTrade) => (
    <RecordActions disabled={busy} onEdit={() => onEdit(row)} onDelete={() => onDelete(row)} />
  );
  const coin = (row: CryptoTrade) => (
    <>
      <span>{row.symbol}</span>
      <div className="max-w-48 truncate text-xs text-stone-500" title={row.coinKey}>
        {row.coinKey}
      </div>
    </>
  );
  return (
    <PortfolioRecordsTable
      rows={trades}
      label={t('trades')}
      actions={actions}
      onRowFocus={onRowFocus}
      onRowBlur={onRowBlur}
      columns={[
        {
          key: 'date',
          label: tx('date'),
          render: (row) => (
            <span className="whitespace-nowrap">{formatDateTime(row.occurredAt, locale)}</span>
          ),
        },
        { key: 'type', label: tx('type'), render: (row) => <TransactionTypeBadge type={row.type} /> },
        { key: 'coin', label: t('coin'), render: coin },
        {
          key: 'quantity',
          label: tx('quantity'),
          align: 'right',
          render: (row) => formatCoinQuantity(row.quantity, locale),
        },
        {
          key: 'price',
          label: t('coinPrice'),
          align: 'right',
          render: (row) => renderMoney(formatVnd(row.price, locale)),
        },
        {
          key: 'fee',
          label: t('fee'),
          align: 'right',
          render: (row) => renderMoney(formatVnd(row.fee, locale)),
        },
        { key: 'actions', label: tx('actions'), align: 'center', render: actions },
      ]}
      mobile={(row) => (
        <>
          <div className="flex items-center justify-between gap-2">
            <TransactionTypeBadge type={row.type} />
            <span className="text-xs text-stone-500">{formatDateTime(row.occurredAt, locale)}</span>
          </div>
          <p className="mt-2 text-sm font-semibold">
            {row.symbol} <span className="break-all font-normal text-stone-500">· {row.coinKey}</span>
          </p>
          <p className="text-sm">
            {formatCoinQuantity(row.quantity, locale)} {row.symbol}
          </p>
          <p className="text-sm text-stone-600">
            {t('coinPrice')}: {renderMoney(formatVnd(row.price, locale))}
          </p>
          <p className="text-sm text-stone-600">
            {t('fee')}: {renderMoney(formatVnd(row.fee, locale))}
          </p>
        </>
      )}
    />
  );
}

export function DepositsTable({
  deposits,
  onEdit,
  onDelete,
  busy,
  onRowFocus,
  onRowBlur,
}: Actions<Deposit> & {
  deposits: Deposit[];
  onRowFocus?: (deposit: Deposit) => void;
  onRowBlur?: () => void;
}) {
  const t = useTranslations('assets');
  const tx = useTranslations('tx');
  const locale = useLocale();
  const money = (value: string, currency: string) => (
    <MoneyAmount value={value} currency={currency} locale={locale} />
  );
  const actions = (row: Deposit) => (
    <RecordActions disabled={busy} onEdit={() => onEdit(row)} onDelete={() => onDelete(row)} />
  );
  return (
    <PortfolioRecordsTable
      rows={deposits}
      label={t('deposits')}
      actions={actions}
      onRowFocus={onRowFocus}
      onRowBlur={onRowBlur}
      columns={[
        {
          key: 'bank',
          label: t('depositLabel'),
          render: (row) => (
            <>
              <div className="max-w-40 truncate font-medium" title={row.label}>
                {row.label}
              </div>
              <div className="max-w-40 truncate text-xs text-stone-500" title={row.bankName}>
                {row.bankName}
              </div>
            </>
          ),
        },
        {
          key: 'principal',
          label: t('principal'),
          align: 'right',
          render: (row) => money(row.principal, row.currency),
        },
        {
          key: 'rate',
          label: t('rateAndTerm'),
          align: 'right',
          render: (row) => (
            <>
              {formatQuantity(row.annualRate, locale)}%
              <div className="text-xs text-stone-500">
                {row.termValue} {t(row.termUnit === 'MONTHS' ? 'months' : 'days')}
              </div>
            </>
          ),
        },
        {
          key: 'dates',
          label: t('depositDates'),
          render: (row) => (
            <>
              <div className="whitespace-nowrap" title={t('depositDate')}>
                {formatDate(row.depositDate, locale)}
              </div>
              <div className="whitespace-nowrap text-xs text-stone-500" title={t('maturityDate')}>
                → {formatDate(row.maturityDate, locale)}
              </div>
            </>
          ),
        },
        {
          key: 'amount',
          label: t('maturityTotal'),
          align: 'right',
          render: (row) => (
            <>
              <div className="font-semibold">{money(row.maturityAmount, row.currency)}</div>
              <div className="text-xs text-stone-500">
                {t('interestShort')}: {money(row.projectedInterest, row.currency)}
              </div>
            </>
          ),
        },
        { key: 'actions', label: tx('actions'), align: 'center', render: actions },
      ]}
      mobile={(row) => (
        <>
          <div className="flex items-start justify-between gap-2">
            <span className="text-sm font-semibold">{row.label}</span>
            <span className="shrink-0 text-xs text-stone-500">{formatDate(row.depositDate, locale)}</span>
          </div>
          <p className="mt-2 text-sm">{row.bankName}</p>
          <dl className="mt-1 space-y-1 text-sm text-stone-600">
            {(
              [
                [t('principal'), money(row.principal, row.currency)],
                [t('annualRate'), `${formatQuantity(row.annualRate, locale)}%`],
                [t('term'), `${row.termValue} ${t(row.termUnit === 'MONTHS' ? 'months' : 'days')}`],
                [t('maturityDate'), formatDate(row.maturityDate, locale)],
                [t('interest'), money(row.projectedInterest, row.currency)],
              ] satisfies [string, ReactNode][]
            ).map(([label, value]) => (
              <div className="flex flex-wrap justify-between gap-x-3" key={label}>
                <dt>{label}</dt>
                <dd>{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-2 text-sm font-semibold">
            {t('maturityAmount')}: {money(row.maturityAmount, row.currency)}
          </p>
        </>
      )}
    />
  );
}
