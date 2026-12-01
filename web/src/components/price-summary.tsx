'use client';
import { renderMoney } from '@/components/money-amount';

import { Section } from './ui';

import { useLocale, useTranslations } from 'next-intl';
import type { LatestPrice } from '@/lib/api/types';
import { formatDateTime, formatVnd } from '@/lib/format';
import { Stat } from './stat';
import { InfoPopover } from './info-popover';
import { WarningBanner } from './states';
import { CHART_COLORS } from './charts/chart-theme';

/** Home emphasizes current per-luong prices; explanations and spread stay secondary. */
export function PriceSummary({ latest }: { latest: LatestPrice }) {
  const t = useTranslations();
  const locale = useLocale();
  const priceLabel = (side: 'sellPrice' | 'buyPrice') => (
    <span className="inline-flex items-center gap-1">
      {t(`home.${side}`)}
      <InfoPopover label={t(`home.${side}Info`)}>{t(`home.${side}Hint`)}</InfoPopover>
    </span>
  );

  return (
    <Section aria-labelledby="price-summary-title" className="card price-summary space-y-5">
      <div className="price-summary-heading">
        <h1 id="price-summary-title" className="text-xl font-semibold">
          {t('home.title')}
        </h1>
      </div>

      {latest.stale && <WarningBanner>{t('home.stale')}</WarningBanner>}

      <dl className="quote-grid grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Stat
          className="quote-panel quote-sell"
          size="lg"
          label={priceLabel('sellPrice')}
          value={
            <span style={{ color: CHART_COLORS.sell }}>
              {renderMoney(formatVnd(latest.sellPrice, locale), { smallUnit: true })}
            </span>
          }
          hint={t('common.perLuong')}
        />
        <Stat
          className="quote-panel quote-buy"
          size="lg"
          label={priceLabel('buyPrice')}
          value={
            <span style={{ color: CHART_COLORS.buy }}>
              {renderMoney(formatVnd(latest.buyPrice, locale), { smallUnit: true })}
            </span>
          }
          hint={t('common.perLuong')}
        />
      </dl>

      <div className="price-summary-footer flex items-center justify-between gap-4 text-xs text-stone-500">
        <p className="shrink-0">
          {t('home.spread')}:{' '}
          <span className="tabular-nums">{renderMoney(formatVnd(latest.spread, locale))}</span>
        </p>

        <div className="ml-auto flex min-w-0 items-center justify-end gap-1 text-right">
          <span>{t('home.updatedAt', { time: formatDateTime(latest.sourceUpdatedAt, locale) })}</span>
          <InfoPopover label={t('home.priceDetails')} fitContent>
            <div className="space-y-1">
              {latest.lastCheckedAt && (
                <p>{t('home.lastChecked', { time: formatDateTime(latest.lastCheckedAt, locale) })}</p>
              )}
              <p>{t('home.dataSource', { source: latest.source.toUpperCase() })}</p>
            </div>
          </InfoPopover>
        </div>
      </div>
    </Section>
  );
}
