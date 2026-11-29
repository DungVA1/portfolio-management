'use client';
import { renderMoney } from '@/components/money-amount';

import { useLocale, useTranslations } from 'next-intl';
import type { Transaction } from '@/lib/api/types';
import { formatDateTime, formatQuantity, formatVnd } from '@/lib/format';
import { RecordActions } from './asset-fields';
import { PortfolioRecordsTable } from './portfolio-records-table';
import { TransactionTypeBadge } from './transaction-type-badge';

type Props = {
  transactions: Transaction[];
  onEdit: (tx: Transaction) => void;
  onDelete: (tx: Transaction) => void | Promise<unknown>;
  deletingId?: string | null;
  onRowFocus?: (tx: Transaction) => void;
  onRowBlur?: () => void;
};

/** Reference presentation for every portfolio's records. */
export function TransactionsTable({
  transactions,
  onEdit,
  onDelete,
  deletingId,
  onRowFocus,
  onRowBlur,
}: Props) {
  const t = useTranslations();
  const locale = useLocale();
  const actions = (tx: Transaction) => (
    <RecordActions onEdit={() => onEdit(tx)} onDelete={() => onDelete(tx)} disabled={deletingId === tx.id} />
  );
  const quantity = (tx: Transaction) =>
    `${formatQuantity(tx.inputQuantity, locale)} ${t(`units.${tx.inputUnit}`)}` +
    (tx.inputUnit === 'CHI' ? '' : ` (${formatQuantity(tx.quantityChi, locale)} ${t('units.CHI')})`);

  return (
    <PortfolioRecordsTable
      rows={transactions}
      label={t('portfolio.transactions')}
      actions={actions}
      onRowFocus={onRowFocus}
      onRowBlur={onRowBlur}
      columns={[
        {
          key: 'date',
          label: t('tx.date'),
          render: (tx) => <span className="whitespace-nowrap">{formatDateTime(tx.occurredAt, locale)}</span>,
        },
        { key: 'type', label: t('tx.type'), render: (tx) => <TransactionTypeBadge type={tx.type} /> },
        {
          key: 'quantity',
          label: t('tx.quantity'),
          render: (tx) => (
            <>
              {quantity(tx)}
              {tx.note && (
                <div className="max-w-56 truncate text-xs text-stone-500" title={tx.note}>
                  {tx.note}
                </div>
              )}
            </>
          ),
        },
        {
          key: 'price',
          label: t('tx.pricePerChi'),
          align: 'right',
          render: (tx) => renderMoney(formatVnd(tx.pricePerChi, locale)),
        },
        {
          key: 'total',
          label: t('tx.total'),
          align: 'right',
          strong: true,
          render: (tx) => renderMoney(formatVnd(tx.totalAmount, locale)),
        },
        { key: 'actions', label: t('tx.actions'), align: 'center', render: actions },
      ]}
      mobile={(tx) => (
        <>
          <div className="flex items-center justify-between gap-2">
            <TransactionTypeBadge type={tx.type} />
            <span className="text-xs text-stone-500">{formatDateTime(tx.occurredAt, locale)}</span>
          </div>
          <p className="mt-2 text-sm">{quantity(tx)}</p>
          <p className="text-sm text-stone-600">
            {renderMoney(formatVnd(tx.pricePerChi, locale))} {t('common.perChi')}
          </p>
          <p className="text-sm font-semibold">{renderMoney(formatVnd(tx.totalAmount, locale))}</p>
          {tx.note && <p className="mt-1 break-words text-xs text-stone-500">{tx.note}</p>}
        </>
      )}
    />
  );
}
