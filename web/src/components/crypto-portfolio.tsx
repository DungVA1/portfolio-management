'use client';
import { renderMoney } from '@/components/money-amount';

import { Button, TextInput, Section, Form } from './ui';

import { Radio } from 'antd';
import { useCallback, useMemo, useState } from 'react';
import { useChartRowFocus } from './charts/use-chart-row-focus';
import { useLocale, useTranslations } from 'next-intl';
import { useAssetQuery, usePortfolioWrite } from '@/lib/api/hooks';
import type { CryptoCoin, CryptoTrade, CryptoTradeInput, CryptoView } from '@/lib/api/types';
import {
  formatDateTime,
  formatCoinQuantity,
  formatVnd,
  utcIsoToVnLocal,
  vnLocalToUtcIso,
} from '@/lib/format';
import { useEntitlements } from '@/lib/entitlements';
import { useErrorMessage } from '@/lib/use-error-message';
import { AllocationChart } from './charts/allocation-chart';
import { ASSET_LINE_COLORS, selectedTimeRange } from './charts/chart-theme';
import { useChartRange } from './charts/use-chart-range';
import { CryptoPriceChart } from './charts/crypto-price-chart';
import { CryptoValueChart } from './charts/crypto-value-chart';
import { RangeFilter } from './range-filter';
import { Stat, toneOf } from './stat';
import { CryptoTradesTable } from './asset-records';
import { PortfolioRecordsTable } from './portfolio-records-table';
import { DateTimePicker } from './date-time-picker';
import { Select } from './select';
import { AmountField, Field, RecordActions } from './asset-fields';
import { LoadingSkeleton, RefreshRegion } from './loading';
import { EmptyState, ErrorState, WarningBanner } from './states';

function TradeForm({
  initial,
  coins,
  busy,
  onSubmit,
  onCancel,
}: {
  initial?: CryptoTrade;
  coins: CryptoCoin[];
  busy: boolean;
  onSubmit: (v: CryptoTradeInput) => Promise<void>;
  onCancel: () => void;
}) {
  const t = useTranslations('assets');
  const common = useTranslations('common');
  const tx = useTranslations('tx');
  const [coinKey, setKey] = useState(initial?.coinKey ?? '');
  const [symbol, setSymbol] = useState(initial?.symbol ?? '');
  const [selection, setSelection] = useState(initial?.coinKey ?? '');
  const [type, setType] = useState<'BUY' | 'SELL'>(initial?.type ?? 'BUY');
  const [occurred, setOccurred] = useState(() => utcIsoToVnLocal(initial?.occurredAt ?? new Date()));
  return (
    <Form
      className="space-y-4 rounded-lg border border-amber-200 bg-amber-50/40 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const str = (k: string) => String(data.get(k) ?? '').trim();
        const occurredAt = vnLocalToUtcIso(occurred);
        if (!occurredAt) return;
        try {
          await onSubmit({
            coinKey,
            symbol,
            type,
            quantity: str('quantity'),
            price: str('price'),
            fee: str('fee'),
            occurredAt,
          });
        } catch {
          /* Parent shows the API error. */
        }
      }}
    >
      <h3 className="font-semibold">{initial ? t('editTrade') : t('addTrade')}</h3>
      <fieldset>
        <legend className="label">{tx('type')}</legend>
        <Radio.Group
          value={type}
          onChange={(event) => setType(event.target.value as 'BUY' | 'SELL')}
          options={(['BUY', 'SELL'] as const).map((side) => ({ value: side, label: tx(side) }))}
        />
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('coin')}>
          <Select
            value={selection}
            onChange={(choice) => {
              setSelection(choice);
              const known = coins.find((c) => c.coinKey === choice);
              setKey(known?.coinKey ?? '');
              setSymbol(known?.symbol ?? '');
            }}
          >
            {coins.map((c) => (
              <option key={c.coinKey} value={c.coinKey}>
                {c.symbol} · {c.coinKey}
              </option>
            ))}
            <option value="">{t('newCoin')}</option>
          </Select>
        </Field>
        <Field label={t('coinKey')}>
          <TextInput
            className="input"
            value={coinKey}
            onChange={(e) => setKey(e.target.value.toLowerCase())}
            readOnly={!!selection}
            pattern="[a-z0-9][a-z0-9:._\/\-]{0,99}"
            maxLength={100}
            placeholder="bitcoin"
            required
          />
        </Field>
        <Field label={t('symbol')}>
          <TextInput
            className="input uppercase"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
            pattern="[A-Z0-9][A-Z0-9.\-]{0,14}"
            maxLength={15}
            readOnly={!!selection}
            placeholder="BTC"
            required
          />
        </Field>
        <AmountField name="quantity" label={tx('quantity')} initial={initial?.quantity} maxDecimals={12} />
        <AmountField name="price" label={t('coinPrice')} initial={initial?.price} maxDecimals={8} />
        <AmountField name="fee" label={t('fee')} initial={initial?.fee ?? '0'} allowZero />
        <Field label={t('tradeDate')}>
          <DateTimePicker id="crypto-trade-date" value={occurred} onChange={setOccurred} />
        </Field>
      </div>
      <p className="text-sm text-stone-600">
        {t('coinIdentityHint')} {t('feeHint')}
      </p>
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

function QuoteFormFields({
  coins,
  busy,
  onSubmit,
}: {
  coins: CryptoCoin[];
  busy: boolean;
  onSubmit: (body: { coinKey: string; price: string; observedAt: string }) => Promise<void>;
}) {
  const t = useTranslations('assets');
  const [observed, setObserved] = useState(() => utcIsoToVnLocal(new Date()));
  return (
    <Form
      className="space-y-3 rounded-lg border border-stone-200 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const str = (k: string) => String(data.get(k) ?? '');
        const observedAt = vnLocalToUtcIso(observed);
        if (!observedAt) return;
        try {
          await onSubmit({ coinKey: str('coinKey'), price: str('price'), observedAt });
        } catch {
          /* Parent shows the API error. */
        }
      }}
    >
      <h3 className="font-semibold">{t('manualQuote')}</h3>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label={t('coin')}>
          <Select name="coinKey" required>
            {coins.map((c) => (
              <option key={c.coinKey} value={c.coinKey}>
                {c.symbol} · {c.coinKey}
              </option>
            ))}
          </Select>
        </Field>
        <AmountField name="price" label={t('coinPrice')} maxDecimals={8} />
        <Field label={t('quoteDate')}>
          <DateTimePicker id="crypto-quote-date" value={observed} onChange={setObserved} />
        </Field>
      </div>
      <Button variant="primary" disabled={busy || !coins.length} loading={busy}>
        {t('saveQuote')}
      </Button>
    </Form>
  );
}

function QuoteForm(props: Parameters<typeof QuoteFormFields>[0]) {
  const [version, setVersion] = useState(0);
  return (
    <QuoteFormFields
      key={version}
      {...props}
      onSubmit={async (body) => {
        await props.onSubmit(body);
        setVersion((v) => v + 1);
      }}
    />
  );
}

export function CryptoPortfolio({ id }: { id: string }) {
  const t = useTranslations('assets');
  const tx = useTranslations('tx');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const view = useAssetQuery<CryptoView>(id, 'crypto');
  const write = usePortfolioWrite();
  const [editing, setEditing] = useState<CryptoTrade | 'new' | null>(null);
  const { range, setRange, now } = useChartRange();
  const [activeCoinId, setActiveCoinId] = useState<string | null>(null);
  const [activeTradeId, setActiveTradeId] = useState<string | null>(null);
  const chartGroup = `portfolio-${id}`;
  const chartBounds = useMemo(
    () =>
      selectedTimeRange(
        range,
        now,
        ...(view.data?.series ?? []).map((series) => series.points),
        (view.data?.quotes ?? []).map((quote) => ({ t: quote.observedAt })),
      ),
    [range, now, view.data?.series, view.data?.quotes],
  );
  const rowFocus = useChartRowFocus(chartGroup, view.data, range);
  const { limit } = useEntitlements();
  const cap = limit('portfolio.max_transactions');
  const atCap = cap != null && (view.data?.trades.length ?? 0) >= cap;
  const details = useCallback(
    (c: CryptoCoin) => [
      `${tx('quantity')}: ${formatCoinQuantity(c.quantity, locale)} ${c.symbol}`,
      `${t('totalValue')}: ${c.value == null ? t('missingPrice') : formatVnd(c.value, locale)}`,
      `${t('currentPrice')}: ${c.quote ? formatVnd(c.quote.price, locale) : t('missingPrice')}`,
    ],
    [t, tx, locale],
  );
  const allocationSlices = useMemo(
    () =>
      (view.data?.coins ?? []).map((coin, index) => ({
        id: coin.coinKey,
        name: `${coin.symbol} · ${coin.coinKey}`,
        value: coin.value ?? '0',
        details: details(coin),
        color: ASSET_LINE_COLORS[index % ASSET_LINE_COLORS.length],
      })),
    [view.data?.coins, details],
  );
  if (view.isPending) return <LoadingSkeleton variant="asset" />;
  if (view.isError && !view.data)
    return <ErrorState message={errorMessage(view.error)} onRetry={() => view.refetch()} />;
  const v = view.data;
  const base = `/portfolios/${id}/crypto`;

  const editTrade = (trade: CryptoTrade) => {
    setActiveTradeId(null);
    setActiveCoinId(null);
    rowFocus.clear();
    setEditing(trade);
    write.reset();
  };
  const removeQuote = (quote: CryptoView['quotes'][number]) => (
    <RecordActions
      disabled={write.isPending}
      onDelete={() => write.mutateAsync({ path: `${base}/quotes/${quote.id}`, method: 'DELETE' })}
    />
  );
  const costCell = (coin: CryptoCoin) => (
    <>
      <div className="font-semibold">{renderMoney(formatVnd(coin.costBasis, locale))}</div>
      <div className="text-xs font-normal text-stone-500">
        {t('averageBuyPrice')}: {renderMoney(formatVnd(coin.averageCost, locale))}
      </div>
    </>
  );
  const valueCell = (coin: CryptoCoin) => (
    <>
      <div className="font-semibold">
        {coin.value === null ? t('missingPrice') : renderMoney(formatVnd(coin.value, locale))}
      </div>
      <div className="text-xs font-normal text-stone-500">
        {t('currentPrice')}:{' '}
        {coin.quote ? renderMoney(formatVnd(coin.quote.price, locale)) : t('missingPrice')}
      </div>
    </>
  );
  const pnlCell = (coin: CryptoCoin) => {
    const tone = toneOf(coin.unrealisedPnl);
    return (
      <span
        className={
          tone === 'positive' ? 'text-emerald-700' : tone === 'negative' ? 'text-red-700' : undefined
        }
      >
        {coin.unrealisedPnl === null ? t('missingPrice') : renderMoney(formatVnd(coin.unrealisedPnl, locale))}
      </span>
    );
  };
  return (
    <div className="space-y-6">
      <RefreshRegion loading={view.isFetching && !view.isPending}>
        <Section className="card space-y-4" aria-label={t('cryptoAllocation')}>
          <dl>
            <Stat
              size="lg"
              label={t('totalValue')}
              value={
                v.totalValue === null
                  ? t('missingPrice')
                  : renderMoney(formatVnd(v.totalValue, locale), { smallUnit: true })
              }
            />
          </dl>
          {v.coins.some((c) => c.value === null) && (
            <WarningBanner>{t('missingQuotesWarning')}</WarningBanner>
          )}
          <AllocationChart
            title={t('cryptoAllocation')}
            slices={allocationSlices}
            activeSliceId={activeCoinId}
            onChartEnter={() => setActiveCoinId(null)}
          />
          {!!v.coins.length && (
            <PortfolioRecordsTable
              rows={v.coins.map((c) => ({ ...c, id: c.coinKey }))}
              label={t('cryptoAllocation')}
              onRowFocus={(coin) => setActiveCoinId(coin.coinKey)}
              onRowBlur={() => setActiveCoinId(null)}
              columns={[
                {
                  key: 'coin',
                  label: t('coin'),
                  render: (c) => (
                    <>
                      {c.symbol}
                      <div className="max-w-48 truncate text-xs text-stone-500" title={c.coinKey}>
                        {c.coinKey}
                      </div>
                    </>
                  ),
                },
                {
                  key: 'quantity',
                  label: tx('quantity'),
                  align: 'right',
                  render: (c) => formatCoinQuantity(c.quantity, locale),
                },
                { key: 'cost', label: t('costBasis'), align: 'right', render: costCell },
                { key: 'value', label: t('totalValue'), align: 'right', render: valueCell },
                { key: 'pnl', label: t('pnl'), align: 'right', render: pnlCell },
              ]}
              mobile={(c) => (
                <>
                  <h3 className="text-sm font-semibold">{c.symbol}</h3>
                  <p className="break-all text-xs text-stone-500">{c.coinKey}</p>
                  <dl className="mt-2 space-y-2 text-sm">
                    <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                      <dt>{tx('quantity')}</dt>
                      <dd>{formatCoinQuantity(c.quantity, locale)}</dd>
                    </div>
                    <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                      <dt>{t('costBasis')}</dt>
                      <dd className="text-right">{costCell(c)}</dd>
                    </div>
                    <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                      <dt>{t('totalValue')}</dt>
                      <dd className="text-right">{valueCell(c)}</dd>
                    </div>
                    <div className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                      <dt>{t('pnl')}</dt>
                      <dd>{pnlCell(c)}</dd>
                    </div>
                  </dl>
                </>
              )}
            />
          )}
        </Section>
      </RefreshRegion>
      <RefreshRegion loading={view.isFetching && !view.isPending}>
        <Section className="card space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{t('cryptoPriceChart')}</h2>
            <RangeFilter value={range} onChange={setRange} />
          </div>
          <CryptoPriceChart
            series={v.series}
            quotes={v.quotes}
            trades={v.trades}
            activeTradeId={activeTradeId}
            group={chartGroup}
            timeRange={chartBounds}
          />
          <h2 className="pt-2 text-lg font-semibold">{t('cryptoTimeline')}</h2>
          <CryptoValueChart
            series={v.series}
            trades={v.trades}
            activeTradeId={activeTradeId}
            range={range}
            group={chartGroup}
            timeRange={chartBounds}
          />
        </Section>
      </RefreshRegion>
      <RefreshRegion loading={view.isFetching && !view.isPending}>
        <Section className="card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">{t('trades')}</h2>
            {!editing && (
              <Button
                variant="primary"
                disabled={atCap || write.isPending}
                onClick={() => {
                  setEditing('new');
                  write.reset();
                }}
              >
                {t('addTrade')}
              </Button>
            )}
          </div>
          {atCap && <p className="text-sm text-amber-800">{t('recordCap', { limit: cap! })}</p>}
          {write.error && <ErrorState message={errorMessage(write.error)} />}
          {editing && (
            <TradeForm
              key={editing === 'new' ? 'new' : editing.id}
              coins={v.coins}
              initial={editing === 'new' ? undefined : editing}
              busy={write.isPending}
              onCancel={() => {
                setEditing(null);
                write.reset();
              }}
              onSubmit={async (body) => {
                await write.mutateAsync({
                  path: `${base}/trades${editing === 'new' ? '' : `/${editing.id}`}`,
                  method: editing === 'new' ? 'POST' : 'PUT',
                  body,
                });
                setEditing(null);
              }}
            />
          )}
          {v.trades.length ? (
            <CryptoTradesTable
              trades={v.trades}
              onRowFocus={(trade) => {
                setActiveTradeId(trade.id);
                setActiveCoinId(trade.coinKey);
                if (range !== 'all' && Date.parse(trade.occurredAt) < chartBounds.min) setRange('all');
                rowFocus.focus(trade.occurredAt);
              }}
              onRowBlur={() => {
                setActiveTradeId(null);
                setActiveCoinId(null);
                rowFocus.clear();
              }}
              busy={write.isPending}
              onEdit={editTrade}
              onDelete={(trade) =>
                write.mutateAsync({ path: `${base}/trades/${trade.id}`, method: 'DELETE' })
              }
            />
          ) : (
            <EmptyState>{t('noTrades')}</EmptyState>
          )}
          {!!v.coins.length && (
            <QuoteForm
              coins={v.coins}
              busy={write.isPending}
              onSubmit={async (body) => {
                await write.mutateAsync({ path: `${base}/quotes`, method: 'POST', body });
              }}
            />
          )}
          {!!v.quotes.length && (
            <details>
              <summary className="cursor-pointer text-sm font-medium">{t('quoteHistory')}</summary>
              <div className="mt-3">
                <PortfolioRecordsTable
                  rows={v.quotes}
                  label={t('quoteHistory')}
                  columns={[
                    {
                      key: 'date',
                      label: tx('date'),
                      render: (quote) => (
                        <span className="whitespace-nowrap">{formatDateTime(quote.observedAt, locale)}</span>
                      ),
                    },
                    { key: 'coin', label: t('coin'), render: (quote) => quote.coinKey },
                    {
                      key: 'price',
                      label: t('price'),
                      align: 'right',
                      render: (quote) => renderMoney(formatVnd(quote.price, locale)),
                    },
                    { key: 'actions', label: tx('actions'), align: 'center', render: removeQuote },
                  ]}
                  mobile={(quote) => (
                    <>
                      <p className="text-xs text-stone-500">{formatDateTime(quote.observedAt, locale)}</p>
                      <p className="mt-2 break-all text-sm">{quote.coinKey}</p>
                      <p className="text-sm font-semibold">{renderMoney(formatVnd(quote.price, locale))}</p>
                    </>
                  )}
                  actions={removeQuote}
                />
              </div>
            </details>
          )}
        </Section>
      </RefreshRegion>
    </div>
  );
}
