'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { PortfolioSummary } from '@/lib/api/types';
import { formatDateTime, formatPercent, formatQuantity, formatSignedVnd, formatVnd } from '@/lib/format';
import { InfoPopover } from './info-popover';
import { renderMoney } from './money-amount';
import { Stat, toneOf } from './stat';
import { WarningBanner } from './states';
import { Section } from './ui';

/** Gold holdings first; current buyback valuation and P&L use the same published quote. */
export function PortfolioSummaryCard({ summary }: { summary: PortfolioSummary }) {
  const t = useTranslations();
  const locale = useLocale();
  const na = t('common.notAvailable');
  const vnd = (v: string | null) => (v == null ? na : renderMoney(formatVnd(v, locale), { smallUnit: true }));
  const pnl = (v: string | null, pct: string | null) =>
    v == null
      ? na
      : pct == null
        ? formatSignedVnd(v, locale)
        : `${formatSignedVnd(v, locale)} (${formatPercent(pct, locale)})`;
  const pnlTone = toneOf(summary.unrealisedPnlAtBuyPrice);
  const pnlColor =
    pnlTone === 'positive' ? 'text-emerald-700' : pnlTone === 'negative' ? 'text-red-700' : 'text-stone-900';

  return (
    <Section className="card space-y-6" aria-label={summary.name}>
      {summary.price == null ? (
        <WarningBanner>{t('portfolio.priceUnavailable')}</WarningBanner>
      ) : summary.price.stale ? (
        <WarningBanner>{t('portfolio.priceStale')}</WarningBanner>
      ) : null}

      <dl className="grid grid-cols-1 gap-5 md:grid-cols-3">
        <Stat
          size="lg"
          label={<span className="inline-flex min-h-5 items-center">{t('portfolio.quantity')}</span>}
          value={
            <span>
              {formatQuantity(summary.quantity.chi, locale)}{' '}
              <span className="text-[0.5em] font-normal">{t('units.CHI')}</span>
            </span>
          }
          hint={`${formatQuantity(summary.quantity.cay, locale)} ${t('units.CAY')} · ${formatQuantity(summary.quantity.gram, locale)} ${t('units.GRAM')}`}
        />
        <Stat
          size="lg"
          label={<span className="inline-flex min-h-5 items-center">{t('portfolio.totalValue')}</span>}
          value={vnd(summary.valueAtBuyPrice)}
          hint={
            summary.price && (
              <span className="inline-flex flex-wrap items-center gap-1">
                {renderMoney(
                  t('portfolio.buyPriceHint', { price: formatVnd(summary.price.buyPricePerChi, locale) }),
                )}
                <InfoPopover label={t('home.priceDetails')} fitContent>
                  {formatDateTime(summary.price.sourceUpdatedAt, locale)}
                </InfoPopover>
              </span>
            )
          }
        />
        <Stat
          size="lg"
          label={<span className="inline-flex min-h-5 items-center">{t('portfolio.costBasis')}</span>}
          value={vnd(summary.costBasis)}
          hint={
            <div className="space-y-1">
              <p>
                {renderMoney(
                  `${t('portfolio.avgCost')}: ${formatVnd(summary.averageCostPerChi, locale)} ${t('common.perChi')}`,
                )}
              </p>
              <p className="text-sm">
                {t('portfolio.unrealised')}:{' '}
                <span className={`font-medium ${pnlColor}`}>
                  {renderMoney(pnl(summary.unrealisedPnlAtBuyPrice, summary.unrealisedPnlPctAtBuyPrice))}
                </span>
              </p>
            </div>
          }
        />
      </dl>
    </Section>
  );
}
