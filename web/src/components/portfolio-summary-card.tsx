'use client';

import Link from 'next/link';
import { useLocale, useTranslations } from 'next-intl';
import type { PortfolioSummary } from '@/lib/api/types';
import { formatDateTime, formatPercent, formatQuantity, formatSignedVnd, formatVnd } from '@/lib/format';
import { Stat, toneOf } from './stat';
import { WarningBanner } from './states';

/** Key figures of one portfolio (PLAN.md section 8). */
export function PortfolioSummaryCard({ summary, linkToDetail = false }: { summary: PortfolioSummary; linkToDetail?: boolean }) {
  const t = useTranslations();
  const locale = useLocale();
  const na = t('common.notAvailable');
  const vnd = (v: string | null) => (v == null ? na : formatVnd(v, locale));
  const pnl = (v: string | null, pct: string | null) =>
    v == null ? na : pct == null ? formatSignedVnd(v, locale) : `${formatSignedVnd(v, locale)} (${formatPercent(pct, locale)})`;

  return (
    <section className="card space-y-4" aria-label={summary.name}>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">{summary.name}</h2>
        <span className="text-xs text-stone-500">{t('portfolio.transactionsCount', { count: summary.transactionCount })}</span>
      </div>

      {summary.price == null ? (
        <WarningBanner>{t('portfolio.priceUnavailable')}</WarningBanner>
      ) : summary.price.stale ? (
        <WarningBanner>{t('portfolio.priceStale')}</WarningBanner>
      ) : null}

      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Stat size="lg" label={t('portfolio.valueAtSell')} value={vnd(summary.valueAtSellPrice)} />
        <Stat label={t('portfolio.valueAtBuy')} value={vnd(summary.valueAtBuyPrice)} />
        <Stat label={t('portfolio.spreadValue')} value={vnd(summary.spreadValue)} />
        <Stat
          label={t('portfolio.quantity')}
          value={`${formatQuantity(summary.quantity.chi, locale)} ${t('units.CHI')}`}
          hint={`${formatQuantity(summary.quantity.cay, locale)} ${t('units.CAY')} · ${formatQuantity(summary.quantity.gram, locale)} ${t('units.GRAM')}`}
        />
        <Stat
          label={t('portfolio.avgCost')}
          value={`${formatVnd(summary.averageCostPerChi, locale)} ${t('common.perChi')}`}
          hint={`${t('portfolio.costBasis')}: ${formatVnd(summary.costBasis, locale)}`}
        />
        <Stat
          label={t('portfolio.unrealisedSell')}
          value={pnl(summary.unrealisedPnlAtSellPrice, summary.unrealisedPnlPctAtSellPrice)}
          tone={toneOf(summary.unrealisedPnlAtSellPrice)}
        />
        <Stat
          label={t('portfolio.unrealisedBuy')}
          value={pnl(summary.unrealisedPnlAtBuyPrice, summary.unrealisedPnlPctAtBuyPrice)}
          tone={toneOf(summary.unrealisedPnlAtBuyPrice)}
        />
        <Stat label={t('portfolio.realised')} value={formatSignedVnd(summary.realisedPnl, locale)} tone={toneOf(summary.realisedPnl)} />
      </dl>

      {summary.price && (
        <p className="text-xs text-stone-500">{t('portfolio.priceAsOf', { time: formatDateTime(summary.price.sourceUpdatedAt, locale) })}</p>
      )}

      {linkToDetail && (
        <Link href={`/portfolio/${encodeURIComponent(summary.portfolioId)}`} className="btn-primary inline-block">
          {t('portfolio.open')}
        </Link>
      )}
    </section>
  );
}
