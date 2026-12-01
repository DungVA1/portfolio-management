'use client';
import { BankOutlined, GoldOutlined, StockOutlined } from '@ant-design/icons';
import { renderMoney } from '@/components/money-amount';

import { useLocale, useTranslations } from 'next-intl';
import Link from 'next/link';
import { memo, useState, type ReactNode } from 'react';
import { usePortfolioUpdating } from '@/lib/api/hooks';
import { RefreshIndicator } from './loading';
import type { Portfolio, PortfolioOverview } from '@/lib/api/types';
import { formatQuantity, formatVnd } from '@/lib/format';
import { PortfolioControls } from './portfolio-controls';
import { PortfolioName } from './portfolio-name';
import { MoneyAmount } from './money-amount';
import { Stat } from './stat';
import { Section } from './ui';

function OverviewCard({ portfolio, children }: { portfolio: Portfolio; children: ReactNode }) {
  const t = useTranslations();
  const [editing, setEditing] = useState(false);
  const updating = usePortfolioUpdating(portfolio.id);
  return (
    <div className="portfolio-tile relative" data-asset={portfolio.assetType} aria-busy={updating}>
      <RefreshIndicator loading={updating} />
      {!editing && (
        <Link
          href={`/portfolio/${encodeURIComponent(portfolio.id)}`}
          aria-labelledby={`portfolio-name-${portfolio.id}`}
          className="absolute inset-0 z-10 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-600"
        />
      )}
      <Section className="card space-y-4" aria-label={portfolio.name}>
        <div className="portfolio-tile-header flex flex-wrap items-center justify-between gap-2">
          <span className="asset-emblem" aria-hidden="true">
            {portfolio.assetType === 'GOLD' ? (
              <GoldOutlined />
            ) : portfolio.assetType === 'CRYPTO' ? (
              <StockOutlined />
            ) : (
              <BankOutlined />
            )}
          </span>
          <PortfolioName portfolio={portfolio} onEditingChange={setEditing} />
          <span
            className={`portfolio-record-count shrink-0 text-xs text-stone-500 ${editing ? 'portfolio-record-count-editing' : ''}`}
          >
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

function GoldOverview({ portfolio }: { portfolio: Extract<PortfolioOverview, { assetType: 'GOLD' }> }) {
  const summary = portfolio;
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

function CryptoOverview({ portfolio }: { portfolio: Extract<PortfolioOverview, { assetType: 'CRYPTO' }> }) {
  const t = useTranslations('assets');
  const locale = useLocale();
  return (
    <OverviewCard portfolio={portfolio}>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Stat label={t('coinsHeld')} value={portfolio.coinsHeld} />
        <Stat
          label={t('totalValue')}
          value={
            portfolio.totalValue == null
              ? t('missingPrice')
              : renderMoney(formatVnd(portfolio.totalValue, locale))
          }
        />
      </dl>
    </OverviewCard>
  );
}

function BankingOverview({ portfolio }: { portfolio: Extract<PortfolioOverview, { assetType: 'BANKING' }> }) {
  const t = useTranslations('assets');
  const locale = useLocale();
  const totals = (field: 'principal' | 'maturityAmount') =>
    portfolio.totals.map((total) => (
      <span key={total.currency} className="block">
        <MoneyAmount value={total[field]} currency={total.currency} locale={locale} />
      </span>
    ));
  return (
    <OverviewCard portfolio={portfolio}>
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Stat label={t('principal')} value={totals('principal')} />
        <Stat label={t('maturityAmount')} value={totals('maturityAmount')} />
      </dl>
    </OverviewCard>
  );
}

/** Keep overview cards brief; profit/loss, cost basis and individual records belong in details. */
export const PortfolioOverviewCard = memo(function PortfolioOverviewCard({
  portfolio,
}: {
  portfolio: PortfolioOverview;
}) {
  if (portfolio.assetType === 'CRYPTO') return <CryptoOverview portfolio={portfolio} />;
  if (portfolio.assetType === 'BANKING') return <BankingOverview portfolio={portfolio} />;
  return <GoldOverview portfolio={portfolio} />;
});
