'use client';

import { Button, TextInput, Section, Form } from './ui';

import { InputNumber } from 'antd';
import { useCallback, useMemo, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { useAssetQuery, useBanks, usePortfolioWrite } from '@/lib/api/hooks';
import type { Bank, Deposit, DepositInput } from '@/lib/api/types';
import { formatDate, formatMoney, formatQuantity, utcIsoToVnLocal } from '@/lib/format';
import { useEntitlements } from '@/lib/entitlements';
import { useErrorMessage } from '@/lib/use-error-message';
import { AllocationChart } from './charts/allocation-chart';
import { DateTimePicker } from './date-time-picker';
import { DepositsTable } from './asset-records';
import { Select } from './select';
import { AmountField, CheckboxOption, Field } from './asset-fields';
import { LoadingSkeleton, RefreshRegion } from './loading';
import { EmptyState, ErrorState, LoadingState } from './states';
import { renderMoney } from './money-amount';

const CURRENCIES = ['VND', 'USD', 'EUR', 'GBP', 'JPY', 'AUD', 'CAD', 'SGD', 'CHF', 'CNY'];
const TERMS = [1, 3, 6, 12, 18, 24];

/** Sum the API's rounded maturity amounts exactly, without floating-point arithmetic. */
function totalMaturityAmount(amounts: readonly string[]): string {
  const scale = amounts.reduce((max, amount) => Math.max(max, amount.split('.')[1]?.length ?? 0), 0);
  const factor = 10n ** BigInt(scale);
  const total = amounts.reduce((sum, amount) => {
    const [whole = '0', fraction = ''] = amount.split('.');
    return sum + BigInt(whole) * factor + BigInt(fraction.padEnd(scale, '0') || '0');
  }, 0n);
  return scale === 0
    ? total.toString()
    : `${total / factor}.${(total % factor).toString().padStart(scale, '0')}`;
}

function calendarMaturity(start: string, value: number, unit: string): string {
  const d = new Date(`${start}T00:00:00Z`);
  if (!Number.isFinite(d.getTime()) || !Number.isInteger(value) || value < 1 || value > 36500) return '';
  if (unit === 'DAYS') d.setUTCDate(d.getUTCDate() + value);
  else {
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + value);
    d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
  }
  return Number.isFinite(d.getTime()) ? d.toISOString().slice(0, 10) : '';
}

function DepositForm({
  banks,
  initial,
  busy,
  onSubmit,
  onCancel,
}: {
  banks: Bank[];
  initial?: Deposit;
  busy: boolean;
  onSubmit: (d: DepositInput) => Promise<void>;
  onCancel: () => void;
}) {
  const t = useTranslations('assets');
  const common = useTranslations('common');
  const [bank, setBank] = useState(
    initial?.bankCode ?? banks.find((b) => b.code !== 'OTHER')?.code ?? 'OTHER',
  );
  const [currency, setCurrency] = useState(
    initial && !CURRENCIES.includes(initial.currency) ? 'OTHER' : (initial?.currency ?? 'VND'),
  );
  const [preset, setPreset] = useState(
    initial && (initial.termUnit !== 'MONTHS' || !TERMS.includes(initial.termValue))
      ? 'custom'
      : String(initial?.termValue ?? 12),
  );
  const [term, setTerm] = useState(initial?.termValue ?? 12);
  const [unit, setUnit] = useState(initial?.termUnit ?? 'MONTHS');
  const [date, setDate] = useState(initial?.depositDate ?? utcIsoToVnLocal(new Date()).slice(0, 10));
  const [override, setOverride] = useState(
    !!initial &&
      initial.maturityDate !== calendarMaturity(initial.depositDate, initial.termValue, initial.termUnit),
  );
  const [end, setEnd] = useState(initial?.maturityDate ?? '');
  const computed = calendarMaturity(date, term, unit);
  const bankOptions = [
    ...banks.filter((bank) => bank.code !== 'OTHER'),
    ...banks.filter((bank) => bank.code === 'OTHER'),
  ];
  return (
    <Form
      className="space-y-4 rounded-lg border border-amber-200 bg-amber-50/40 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const str = (k: string) => String(data.get(k) ?? '').trim();
        try {
          await onSubmit({
            label: str('label'),
            bankCode: bank,
            ...(bank === 'OTHER' ? { bankName: str('bankName') } : {}),
            currency: currency === 'OTHER' ? str('customCurrency').toUpperCase() : currency,
            principal: str('principal'),
            annualRate: str('annualRate'),
            depositDate: date,
            termValue: term,
            termUnit: unit,
            ...(override ? { maturityDate: end } : {}),
          });
        } catch {
          /* Parent shows the API error. */
        }
      }}
    >
      <h3 className="font-semibold">{initial ? t('editDeposit') : t('addDeposit')}</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('depositLabel')}>
          <TextInput className="input" name="label" defaultValue={initial?.label} required maxLength={60} />
        </Field>
        <Field label={t('bank')}>
          <Select value={bank} onChange={setBank}>
            {bankOptions.map((b) => (
              <option key={b.code} value={b.code}>
                {b.code === 'OTHER' ? t('other') : b.name}
              </option>
            ))}
          </Select>
        </Field>
        {bank === 'OTHER' && (
          <Field label={t('bankName')}>
            <TextInput
              className="input"
              name="bankName"
              defaultValue={initial?.bankName}
              required
              maxLength={80}
            />
          </Field>
        )}
        <AmountField label={t('principal')} name="principal" initial={initial?.principal} />
        <Field label={t('currency')}>
          <Select value={currency} onChange={setCurrency}>
            {CURRENCIES.map((c) => (
              <option key={c}>{c}</option>
            ))}
            <option value="OTHER">{t('other')}</option>
          </Select>
        </Field>
        {currency === 'OTHER' && (
          <Field label={t('currencyCode')}>
            <TextInput
              className="input uppercase"
              name="customCurrency"
              pattern="[a-zA-Z]{3,10}"
              maxLength={10}
              defaultValue={initial?.currency}
              required
            />
          </Field>
        )}
        <AmountField
          label={t('annualRate')}
          name="annualRate"
          initial={initial?.annualRate}
          allowZero
          max={100}
        />
        <Field label={t('depositDate')}>
          <DateTimePicker id="deposit-date" mode="date" allowFuture value={date} onChange={setDate} />
        </Field>
        <Field label={t('term')}>
          <Select
            value={preset}
            onChange={(v) => {
              setPreset(v);
              if (v !== 'custom') {
                setTerm(Number(v));
                setUnit('MONTHS');
              }
            }}
          >
            {TERMS.map((n) => (
              <option key={n} value={n}>
                {t('monthsCount', { count: n })}
              </option>
            ))}
            <option value="custom">{t('custom')}</option>
          </Select>
        </Field>
        {preset === 'custom' && (
          <div className="grid grid-cols-2 gap-2">
            <Field label={t('duration')}>
              <InputNumber
                style={{ width: '100%' }}
                value={term}
                onChange={(value) => setTerm(value ?? 0)}
                min={1}
                max={unit === 'MONTHS' ? 1200 : 36500}
                precision={0}
                required
              />
            </Field>
            <Field label={t('termUnit')}>
              <Select value={unit} onChange={(value) => setUnit(value as 'MONTHS' | 'DAYS')}>
                <option value="MONTHS">{t('months')}</option>
                <option value="DAYS">{t('days')}</option>
              </Select>
            </Field>
          </div>
        )}
        <div>
          <Field label={t('maturityDate')}>
            <DateTimePicker
              id="deposit-maturity"
              mode="date"
              allowFuture
              value={override ? end : computed}
              onChange={setEnd}
              readOnly={!override}
              minDate={date || '1990-01-01'}
            />
          </Field>
          <CheckboxOption
            checked={override}
            onChange={(checked) => {
              setOverride(checked);
              setEnd(computed);
            }}
          >
            {t('overrideMaturity')}
          </CheckboxOption>
        </div>
      </div>
      <div className="flex gap-2">
        <Button variant="primary" disabled={busy} loading={busy}>
          {t('save')}
        </Button>
        <Button type="button" variant="default" disabled={busy} onClick={onCancel}>
          {common('cancel')}
        </Button>
      </div>
    </Form>
  );
}

export function BankingPortfolio({ id }: { id: string }) {
  const t = useTranslations('assets');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const deposits = useAssetQuery<Deposit[]>(id, 'deposits');
  const write = usePortfolioWrite();
  const [editing, setEditing] = useState<Deposit | 'new' | null>(null);
  const banks = useBanks(editing !== null);
  const [activeDepositId, setActiveDepositId] = useState<string | null>(null);
  const { limit } = useEntitlements();
  const cap = limit('portfolio.max_transactions');
  const atCap = cap != null && (deposits.data?.length ?? 0) >= cap;
  const details = useCallback(
    (d: Deposit) => [
      `${t('bank')}: ${d.bankName}`,
      `${t('principal')}: ${formatMoney(d.principal, d.currency, locale)}`,
      `${t('annualRate')}: ${formatQuantity(d.annualRate, locale)}%`,
      `${t('depositDate')}: ${formatDate(d.depositDate, locale)}`,
      `${t('term')}: ${d.termValue} ${d.termUnit === 'MONTHS' ? t('months') : t('days')}`,
      `${t('maturityDate')}: ${formatDate(d.maturityDate, locale)}`,
      `${t('interest')}: ${formatMoney(d.projectedInterest, d.currency, locale)}`,
      `${t('maturityAmount')}: ${formatMoney(d.maturityAmount, d.currency, locale)}`,
    ],
    [t, locale],
  );
  const allocations = useMemo(() => {
    const rows = deposits.data ?? [];
    return [...new Set(rows.map((deposit) => deposit.currency))].sort().map((currency) => ({
      currency,
      slices: rows
        .filter((deposit) => deposit.currency === currency)
        .map((deposit) => ({
          id: deposit.id,
          name: `${deposit.bankName} · ${deposit.label}`,
          value: deposit.maturityAmount,
          details: details(deposit),
        })),
    }));
  }, [deposits.data, details]);
  if (deposits.isPending) return <LoadingSkeleton variant="asset" />;
  if (deposits.isError && !deposits.data)
    return <ErrorState message={errorMessage(deposits.error)} onRetry={() => deposits.refetch()} />;
  const rows = deposits.data;
  const currencyGroups = allocations.length ? allocations : [{ currency: 'VND', slices: [] }];
  return (
    <div className="space-y-6">
      <RefreshRegion loading={deposits.isFetching && !deposits.isPending}>
        <Section className="card space-y-3" aria-label={t('depositAllocation')}>
          <h2 className="text-lg font-semibold">{t('depositAllocation')}</h2>
          <div
            className={`grid min-w-0 grid-cols-1 gap-6 ${currencyGroups.length > 1 ? 'md:grid-cols-2' : ''}`}
          >
            {currencyGroups.map(({ currency, slices }) => (
              <div key={currency} className="min-w-0">
                <h3 className="font-semibold">{currency}</h3>
                <dl className="mt-2 flex flex-wrap items-baseline gap-x-2 gap-y-1">
                  <dt className="text-xs font-medium uppercase tracking-wide text-stone-500">
                    {t('totalValue')}
                  </dt>
                  <dd className="min-w-0 break-words text-2xl font-semibold tabular-nums text-stone-900">
                    {renderMoney(
                      formatMoney(totalMaturityAmount(slices.map((slice) => slice.value)), currency, locale),
                      { smallUnit: true },
                    )}
                  </dd>
                </dl>
                {slices.length ? (
                  <AllocationChart
                    title={`${t('depositAllocation')} (${currency})`}
                    slices={slices}
                    activeSliceId={activeDepositId}
                    onChartEnter={() => setActiveDepositId(null)}
                  />
                ) : (
                  <EmptyState>{t('noDeposits')}</EmptyState>
                )}
              </div>
            ))}
          </div>
        </Section>
      </RefreshRegion>
      <RefreshRegion loading={deposits.isFetching && !deposits.isPending}>
        <Section className="card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{t('deposits')}</h2>
            {!editing && (
              <Button
                variant="primary"
                disabled={atCap || write.isPending}
                onClick={() => {
                  setEditing('new');
                  write.reset();
                }}
              >
                {t('addDeposit')}
              </Button>
            )}
          </div>
          {atCap && <p className="text-sm text-amber-800">{t('recordCap', { limit: cap! })}</p>}
          {write.error && <ErrorState message={errorMessage(write.error)} />}
          {editing &&
            (banks.data ? (
              <DepositForm
                key={editing === 'new' ? 'new' : editing.id}
                banks={banks.data}
                initial={editing === 'new' ? undefined : editing}
                busy={write.isPending}
                onCancel={() => setEditing(null)}
                onSubmit={async (body) => {
                  await write.mutateAsync({
                    path: `/portfolios/${id}/deposits${editing === 'new' ? '' : `/${editing.id}`}`,
                    method: editing === 'new' ? 'POST' : 'PUT',
                    body,
                  });
                  setEditing(null);
                }}
              />
            ) : banks.isError ? (
              <ErrorState message={errorMessage(banks.error)} onRetry={() => banks.refetch()} />
            ) : (
              <LoadingState />
            ))}
          {rows.length ? (
            <DepositsTable
              deposits={rows}
              onRowFocus={(deposit) => setActiveDepositId(deposit.id)}
              onRowBlur={() => setActiveDepositId(null)}
              busy={write.isPending}
              onEdit={(deposit) => {
                setEditing(deposit);
                write.reset();
              }}
              onDelete={(deposit) =>
                write.mutateAsync({ path: `/portfolios/${id}/deposits/${deposit.id}`, method: 'DELETE' })
              }
            />
          ) : (
            <EmptyState>{t('noDeposits')}</EmptyState>
          )}
        </Section>
      </RefreshRegion>
    </div>
  );
}
