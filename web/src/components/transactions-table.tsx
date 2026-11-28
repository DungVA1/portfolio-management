'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import type { Transaction } from '@/lib/api/types';
import { formatDateTime, formatQuantity, formatVnd } from '@/lib/format';

type Props = {
  transactions: Transaction[];
  onEdit: (tx: Transaction) => void;
  onDelete: (tx: Transaction) => void;
  deletingId?: string | null;
};

/** Cards on small screens, a table from `md` up. Delete needs a second click to confirm. */
export function TransactionsTable({ transactions, onEdit, onDelete, deletingId }: Props) {
  const t = useTranslations();
  const locale = useLocale();
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const typeBadge = (type: Transaction['type']) => (
    <span
      className={`rounded px-1.5 py-0.5 text-xs font-semibold ${
        type === 'BUY' ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'
      }`}
    >
      {t(`tx.${type}`)}
    </span>
  );

  const actions = (tx: Transaction) => (
    <div className="flex gap-3 text-sm">
      <button type="button" className="text-amber-700 underline" onClick={() => onEdit(tx)}>
        {t('common.edit')}
      </button>
      {confirmId === tx.id ? (
        <>
          <button
            type="button"
            className="font-semibold text-red-700 underline"
            disabled={deletingId === tx.id}
            onClick={() => {
              onDelete(tx);
              setConfirmId(null);
            }}
          >
            {t('common.confirmDelete')}
          </button>
          <button type="button" className="underline" onClick={() => setConfirmId(null)}>
            {t('common.cancel')}
          </button>
        </>
      ) : (
        <button type="button" className="text-red-700 underline" onClick={() => setConfirmId(tx.id)}>
          {t('common.delete')}
        </button>
      )}
    </div>
  );

  const quantity = (tx: Transaction) =>
    `${formatQuantity(tx.inputQuantity, locale)} ${t(`units.${tx.inputUnit}`)}` +
    (tx.inputUnit === 'CHI' ? '' : ` (${formatQuantity(tx.quantityChi, locale)} ${t('units.CHI')})`);

  return (
    <>
      <ul className="space-y-3 md:hidden">
        {transactions.map((tx) => (
          <li key={tx.id} className="rounded-lg border border-stone-200 p-3">
            <div className="flex items-center justify-between gap-2">
              {typeBadge(tx.type)}
              <span className="text-xs text-stone-500">{formatDateTime(tx.occurredAt, locale)}</span>
            </div>
            <p className="mt-2 text-sm">{quantity(tx)}</p>
            <p className="text-sm text-stone-600">
              {formatVnd(tx.pricePerChi, locale)} {t('common.perChi')}
            </p>
            <p className="text-sm font-semibold">{formatVnd(tx.totalAmount, locale)}</p>
            {tx.note && <p className="mt-1 break-words text-xs text-stone-500">{tx.note}</p>}
            <div className="mt-2">{actions(tx)}</div>
          </li>
        ))}
      </ul>

      <div className="hidden md:block">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-stone-200 text-xs uppercase text-stone-500">
            <tr>
              <th className="py-2 pr-3 font-medium">{t('tx.date')}</th>
              <th className="py-2 pr-3 font-medium">{t('tx.type')}</th>
              <th className="py-2 pr-3 font-medium">{t('tx.quantity')}</th>
              <th className="py-2 pr-3 text-right font-medium">{t('tx.pricePerChi')}</th>
              <th className="py-2 pr-3 text-right font-medium">{t('tx.total')}</th>
              <th className="py-2 font-medium">{t('tx.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {transactions.map((tx) => (
              <tr key={tx.id} className="border-b border-stone-100 align-top">
                <td className="py-2 pr-3 whitespace-nowrap">{formatDateTime(tx.occurredAt, locale)}</td>
                <td className="py-2 pr-3">{typeBadge(tx.type)}</td>
                <td className="py-2 pr-3">
                  {quantity(tx)}
                  {tx.note && <div className="max-w-56 truncate text-xs text-stone-500" title={tx.note}>{tx.note}</div>}
                </td>
                <td className="py-2 pr-3 text-right tabular-nums">{formatVnd(tx.pricePerChi, locale)}</td>
                <td className="py-2 pr-3 text-right font-semibold tabular-nums">{formatVnd(tx.totalAmount, locale)}</td>
                <td className="py-2">{actions(tx)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
