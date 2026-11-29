'use client';
import { renderMoney } from '@/components/money-amount';

import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { useAssetQuery } from '@/lib/api/hooks';
import type { CryptoView, Deposit, Portfolio, PortfolioSummary } from '@/lib/api/types';
import { formatQuantity, formatVnd } from '@/lib/format';
import { useErrorMessage } from '@/lib/use-error-message';
import { PortfolioControls } from './portfolio-controls';
import { PortfolioName } from './portfolio-name';
import { MoneyAmount } from './money-amount';
import { ErrorState, LoadingState } from './states';
import { Stat } from './stat';
import { Section } from './ui';

function OverviewCard({ portfolio, children }: { portfolio: Portfolio; children: ReactNode }) {
  const t = useTranslations();
  const [editing, setEditing] = useState(false);
  return (
    <div className="relative">
      {!editing && (
        <Link
          href={`/portfolio/${encodeURIComponent(portfolio.id)}`}
          aria-labelledby={`portfolio-name-${portfolio.id}`}
          className="absolute inset-0 z-10 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
        />
      )}
      <Section className="card space-y-4" aria-label={portfolio.name}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <PortfolioName portfolio={portfolio} onEditingChange={setEditing} />
          <span className={editing ? 'hidden' : 'shrink-0 text-xs text-stone-500'}>
            {portfolio.assetType === 'BANKING'
              ? t('assets.depositCount', { count: portfolio.transactionCount })
              : t('portfolio.transactionsCount', { count: portfolio.transactionCount })}
          </span>
        </div>
        <div className="flex items-center gap-3">
          <div className="min-w-0 flex-1 space-y-3">{children}</div>
          <div className="relative z-20 shrink-0">
            <PortfolioControls portfolio={portfolio} disabled={editing} />
          </div>
        </div>
      </Section>
    </div>
  );
}

function GoldOverview({ portfolio, summary }: { portfolio: Portfolio; summary?: PortfolioSummary }) {
  const t = useTranslations();
  const locale = useLocale();
  const na = t('common.notAvailable');
  const value = (amount?: string | null) => (amount == null ? na : renderMoney(formatVnd(amount, locale)));
  return (
    <OverviewCard portfolio={portfolio}>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Stat
          label={t('assets.goldHeld')}
          value={summary ? `${formatQuantity(summary.quantity.chi, locale)} ${t('units.CHI')}` : na}
        />
        <Stat label={t('portfolio.valueAtBuy')} value={value(summary?.valueAtBuyPrice)} />
      </dl>
      {(!summary?.price || summary.price.stale) && (
        <p className="text-xs text-amber-800">
          {t(summary?.price ? 'portfolio.priceStale' : 'portfolio.priceUnavailable')}
        </p>
      )}
    </OverviewCard>
  );
}

function CryptoOverview({ portfolio }: { portfolio: Portfolio }) {
  const t = useTranslations('assets');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const view = useAssetQuery<CryptoView>(portfolio.id, 'crypto');
  return (
    <OverviewCard portfolio={portfolio}>
      {view.isPending ? (
        <LoadingState />
      ) : view.isError ? (
        <div className="relative z-20">
          <ErrorState message={errorMessage(view.error)} onRetry={() => view.refetch()} />
        </div>
      ) : (
        <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Stat
            label={t('coinsHeld')}
            value={view.data.coins.filter((coin) => Number(coin.quantity) > 0).length}
          />
          <Stat
            label={t('totalValue')}
            value={
              view.data.totalValue == null
                ? t('missingPrice')
                : renderMoney(formatVnd(view.data.totalValue, locale))
            }
          />
        </dl>
      )}
    </OverviewCard>
  );
}

/** Deposit API amounts have at most four decimals. Sum in integer units, without float rounding. */
function sumDepositAmounts(values: string[]): string {
  const total = values.reduce((sum, value) => {
    const [whole = '0', fraction = ''] = value.split('.');
    return sum + BigInt(whole) * 10_000n + BigInt(fraction.padEnd(4, '0'));
  }, 0n);
  return `${total / 10_000n}.${(total % 10_000n).toString().padStart(4, '0')}`;
}

function BankingOverview({ portfolio }: { portfolio: Portfolio }) {
  const t = useTranslations('assets');
  const locale = useLocale();
  const errorMessage = useErrorMessage();
  const deposits = useAssetQuery<Deposit[]>(portfolio.id, 'deposits');
  const currencies = [...new Set(deposits.data?.map((deposit) => deposit.currency) ?? [])].sort();
  if (currencies.length === 0) currencies.push('VND');
  const totals = (field: 'principal' | 'maturityAmount') =>
    currencies.map((currency) => (
      <span key={currency} className="block">
        <MoneyAmount
          value={sumDepositAmounts(
            (deposits.data ?? [])
              .filter((deposit) => deposit.currency === currency)
              .map((deposit) => deposit[field]),
          )}
          currency={currency}
          locale={locale}
        />
      </span>
    ));
  return (
    <OverviewCard portfolio={portfolio}>
      {deposits.isPending ? (
        <LoadingState />
      ) : deposits.isError ? (
        <div className="relative z-20">
          <ErrorState message={errorMessage(deposits.error)} onRetry={() => deposits.refetch()} />
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Stat label={t('principal')} value={totals('principal')} />
            <Stat label={t('maturityAmount')} value={totals('maturityAmount')} />
          </dl>
          {currencies.length > 1 && <p className="text-xs text-stone-500">{t('separateCurrencies')}</p>}
        </>
      )}
    </OverviewCard>
  );
}

/** Keep overview cards brief; profit/loss, cost basis and individual records belong in details. */
export function PortfolioOverviewCard({
  portfolio,
  goldSummary,
}: {
  portfolio: Portfolio;
  goldSummary?: PortfolioSummary;
}) {
  if (portfolio.assetType === 'CRYPTO') return <CryptoOverview portfolio={portfolio} />;
  if (portfolio.assetType === 'BANKING') return <BankingOverview portfolio={portfolio} />;
  return <GoldOverview portfolio={portfolio} summary={goldSummary} />;
}
