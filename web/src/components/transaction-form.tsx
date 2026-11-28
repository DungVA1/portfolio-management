'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useLocale, useTranslations } from 'next-intl';
import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { fetchLatestPrice } from '@/lib/api/public';
import type { LatestPrice, Transaction, TransactionInput } from '@/lib/api/types';
import { formatDateTime, formatVnd, utcIsoToVnLocal, vnLocalToUtcIso } from '@/lib/format';
import { priceInUnit, pricePerChi, roundTo, toChi, UNITS, type Unit } from '@/lib/units';
import { useErrorMessage } from '@/lib/use-error-message';
import { DateTimePicker } from './date-time-picker';
import { DecimalInput } from './decimal-input';
import { Select } from './select';
import { ErrorState } from './states';

const MAX_DECIMALS = 4;
/**
 * Form values are plain decimals ("." for decimals): DecimalInput already removes the thousands
 * separators shown while typing. This also strips any left-over spaces, commas or underscores.
 */
export function normaliseDecimal(value: string): string {
  return value.replace(/[\s,_]/g, '');
}

// Issue messages are translation keys under `validation.*`
function decimalField() {
  return z
    .string()
    .transform(normaliseDecimal)
    .superRefine((v, ctx) => {
      if (v === '') return ctx.addIssue({ code: 'custom', message: 'required' });
      if (!/^\d+(\.\d+)?$/.test(v)) return ctx.addIssue({ code: 'custom', message: 'decimal' });
      if ((v.split('.')[1] ?? '').length > MAX_DECIMALS) return ctx.addIssue({ code: 'custom', message: 'maxDecimals' });
      if (!(Number(v) > 0)) ctx.addIssue({ code: 'custom', message: 'positive' });
    });
}

const unit = z.enum(['CHI', 'CAY', 'GRAM']);

export function buildTransactionSchema(now: () => Date = () => new Date()) {
  return z.object({
    type: z.enum(['BUY', 'SELL']),
    quantity: decimalField(),
    unit,
    price: decimalField(),
    priceUnit: unit,
    occurredAt: z.string().superRefine((v, ctx) => {
      if (v === '') return ctx.addIssue({ code: 'custom', message: 'required' });
      const iso = vnLocalToUtcIso(v);
      if (!iso) return ctx.addIssue({ code: 'custom', message: 'invalidDate' });
      // small allowance for clock skew between browser and server
      if (Date.parse(iso) > now().getTime() + 60_000) ctx.addIssue({ code: 'custom', message: 'future' });
    }),
    note: z.string().max(500, 'noteTooLong'),
  });
}

export type TransactionFormValues = z.input<ReturnType<typeof buildTransactionSchema>>;
type ParsedValues = z.output<ReturnType<typeof buildTransactionSchema>>;

export function toTransactionInput(values: ParsedValues): TransactionInput {
  const note = values.note.trim();
  return {
    type: values.type,
    quantity: values.quantity,
    unit: values.unit,
    price: values.price,
    priceUnit: values.priceUnit,
    occurredAt: vnLocalToUtcIso(values.occurredAt)!,
    note: note === '' ? null : note,
  };
}

export function transactionToFormValues(tx: Transaction): TransactionFormValues {
  // the API stores the price per chi only, so edits start from the per-chi price
  return {
    type: tx.type,
    quantity: tx.inputQuantity,
    unit: tx.inputUnit,
    price: tx.pricePerChi,
    priceUnit: 'CHI',
    occurredAt: utcIsoToVnLocal(tx.occurredAt),
    note: tx.note ?? '',
  };
}

/**
 * Market price for the form: a BUY pays the shop's sell price ("gia ban ra"); a SELL receives the
 * shop's buy price ("gia mua vao"). Returned in `unit`, as a plain decimal string (max 2 decimals).
 */
export function marketPriceFor(latest: LatestPrice, type: 'BUY' | 'SELL', unit: Unit): string {
  const perChi = Number(type === 'BUY' ? latest.sellPricePerChi : latest.buyPricePerChi);
  return String(roundTo(priceInUnit(perChi, unit), 2));
}

function emptyValues(now: Date): TransactionFormValues {
  return { type: 'BUY', quantity: '', unit: 'CHI', price: '', priceUnit: 'CAY', occurredAt: utcIsoToVnLocal(now), note: '' };
}

type Props = {
  mode: 'create' | 'edit';
  initialValues?: TransactionFormValues;
  onSubmit: (input: TransactionInput) => Promise<unknown>;
  onCancel?: () => void;
  serverError?: unknown;
  now?: () => Date;
  /** Loads the current market price (injectable for tests). */
  getMarketPrice?: () => Promise<LatestPrice>;
};

type MarketFill = { side: 'BUY' | 'SELL'; updatedAt: string; stale: boolean } | { error: true } | null;

export function TransactionForm({
  mode,
  initialValues,
  onSubmit,
  onCancel,
  serverError,
  now = () => new Date(),
  getMarketPrice = () => fetchLatestPrice(),
}: Props) {
  const t = useTranslations();
  const locale = useLocale();
  const errorMessage = useErrorMessage();

  const form = useForm<TransactionFormValues, unknown, ParsedValues>({
    resolver: zodResolver(buildTransactionSchema(now)),
    defaultValues: initialValues ?? emptyValues(now()),
  });
  const { errors, isSubmitting } = form.formState;
  const [quantity, qtyUnit, price, priceUnit, txType] = useWatch({
    control: form.control,
    name: ['quantity', 'unit', 'price', 'priceUnit', 'type'],
  });
  const [marketLoading, setMarketLoading] = useState(false);
  const [marketFill, setMarketFill] = useState<MarketFill>(null);

  const fillMarketPrice = async () => {
    setMarketLoading(true);
    try {
      const latest = await getMarketPrice();
      const side = (txType ?? 'BUY') as 'BUY' | 'SELL';
      form.setValue('price', marketPriceFor(latest, side, (priceUnit ?? 'CAY') as Unit), { shouldValidate: true, shouldDirty: true });
      setMarketFill({ side, updatedAt: latest.sourceUpdatedAt, stale: latest.stale });
    } catch {
      setMarketFill({ error: true });
    } finally {
      setMarketLoading(false);
    }
  };
  const priceHint = () => {
    if (marketFill && 'error' in marketFill) return <p className="field-error">{t('tx.marketPriceError')}</p>;
    if (marketFill) {
      return (
        <p className="mt-1 text-xs text-stone-500" aria-live="polite">
          {t(marketFill.side === 'BUY' ? 'tx.marketPriceFilledBuy' : 'tx.marketPriceFilledSell', {
            time: formatDateTime(marketFill.updatedAt, locale),
          })}
          {marketFill.stale && <span className="text-amber-700"> {t('tx.marketPriceStale')}</span>}
        </p>
      );
    }
    return <p className="mt-1 text-xs text-stone-500">{t('tx.priceHint')}</p>;
  };

  const q = Number(normaliseDecimal(quantity ?? ''));
  const p = Number(normaliseDecimal(price ?? ''));
  const estimate = q > 0 && p > 0 ? toChi(q, qtyUnit as Unit) * pricePerChi(p, priceUnit as Unit) : null;

  const submit = form.handleSubmit(async (values) => {
    try {
      await onSubmit(toTransactionInput(values));
      if (mode === 'create') form.reset(emptyValues(now()));
    } catch {
      // the parent shows `serverError`
    }
  });

  const fieldError = (key?: string) =>
    key ? (
      <p className="field-error" role="alert">
        {t(`validation.${key}` as 'validation.required', { max: MAX_DECIMALS })}
      </p>
    ) : null;

  const unitOptions = UNITS.map((u) => (
    <option key={u} value={u}>
      {t(`units.${u}`)}
    </option>
  ));

  return (
    <form onSubmit={submit} noValidate className="space-y-4" aria-label={mode === 'create' ? t('portfolio.addTransaction') : t('portfolio.editTransaction')}>
      {serverError != null && <ErrorState message={errorMessage(serverError)} />}

      <fieldset>
        <legend className="label">{t('tx.type')}</legend>
        <div className="flex gap-4">
          {(['BUY', 'SELL'] as const).map((type) => (
            <label key={type} className="flex items-center gap-2 text-sm">
              <input type="radio" value={type} {...form.register('type')} />
              {t(`tx.${type}`)}
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <div>
          <label htmlFor="tx-quantity" className="label">
            {t('tx.quantity')}
          </label>
          <Controller
            control={form.control}
            name="quantity"
            render={({ field }) => (
              <DecimalInput id="tx-quantity" autoComplete="off" className="input" value={field.value} onChange={field.onChange} onBlur={field.onBlur} name={field.name} ref={field.ref} />
            )}
          />
          {fieldError(errors.quantity?.message)}
        </div>
        <div>
          <label htmlFor="tx-unit" className="label">
            {t('tx.unit')}
          </label>
          <Select id="tx-unit" {...form.register('unit')}>
            {unitOptions}
          </Select>
        </div>
      </div>

      <div className="grid grid-cols-[1fr_auto] gap-2">
        <div>
          <label htmlFor="tx-price" className="label">
            {t('tx.price')}
          </label>
          <div className="flex">
            <Controller
              control={form.control}
              name="price"
              render={({ field }) => (
                <DecimalInput
                  id="tx-price"
                  autoComplete="off"
                  className="input min-w-0 rounded-r-none"
                  value={field.value}
                  onChange={(v) => {
                    setMarketFill(null); // typed by hand: the market hint no longer applies
                    field.onChange(v);
                  }}
                  onBlur={field.onBlur}
                  name={field.name}
                  ref={field.ref}
                />
              )}
            />
            <button
              type="button"
              onClick={() => void fillMarketPrice()}
              disabled={marketLoading}
              title={t('tx.useMarketPriceTitle')}
              className="shrink-0 whitespace-nowrap rounded-r-lg border border-l-0 border-stone-300 bg-stone-50 px-3 text-sm font-medium text-amber-800 hover:bg-amber-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-200 disabled:opacity-60"
            >
              {marketLoading ? t('tx.marketPriceLoading') : t('tx.useMarketPrice')}
            </button>
          </div>
          {errors.price ? fieldError(errors.price.message) : priceHint()}
        </div>
        <div>
          <label htmlFor="tx-price-unit" className="label">
            {t('tx.priceUnit')}
          </label>
          <Select id="tx-price-unit" {...form.register('priceUnit')}>
            {unitOptions}
          </Select>
        </div>
      </div>

      <div>
        <label htmlFor="tx-occurred-at" className="label">
          {t('tx.occurredAt')}
        </label>
        <Controller
          control={form.control}
          name="occurredAt"
          render={({ field }) => (
            <DateTimePicker
              id="tx-occurred-at"
              value={field.value}
              onChange={(v) => field.onChange(v)}
              onBlur={field.onBlur}
              now={now}
              invalid={Boolean(errors.occurredAt)}
            />
          )}
        />
        {fieldError(errors.occurredAt?.message)}
      </div>

      <div>
        <label htmlFor="tx-note" className="label">
          {t('tx.note')}
        </label>
        <textarea id="tx-note" rows={2} maxLength={500} className="input" {...form.register('note')} />
        {fieldError(errors.note?.message)}
      </div>

      {estimate != null && (
        <p className="text-sm text-stone-600" aria-live="polite">
          {t('tx.estimatedTotal', { total: formatVnd(estimate, locale) })}
        </p>
      )}

      <div className="flex flex-wrap gap-2">
        <button type="submit" className="btn-primary" disabled={isSubmitting}>
          {isSubmitting ? t('tx.saving') : mode === 'create' ? t('tx.submitCreate') : t('tx.submitUpdate')}
        </button>
        {onCancel && (
          <button type="button" className="btn-secondary" onClick={onCancel}>
            {t('common.cancel')}
          </button>
        )}
      </div>
    </form>
  );
}
