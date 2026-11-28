'use client';

import { useLocale, useTranslations } from 'next-intl';
import type { LatestPrice } from '@/lib/api/types';
import { formatDateTime, formatVnd } from '@/lib/format';
import { Stat } from './stat';
import { WarningBanner } from './states';

/** Current sell/buy price per luong and per chi, spread, update time and stale warning. */
export function PriceSummary({ latest }: { latest: LatestPrice }) {
  const t = useTranslations();
  const locale = useLocale();
  const perChi = (v: string) => `${formatVnd(v, locale)} ${t('common.perChi')}`;

  return (
    <section aria-labelledby="price-summary-title" className="card space-y-4">
      <div>
        <h1 id="price-summary-title" className="text-xl font-semibold">
          {t('home.title')}
        </h1>
        <p className="text-sm text-stone-500">{t('home.subtitle')}</p>
      </div>

      {latest.stale && <WarningBanner>{t('home.stale')}</WarningBanner>}

      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Stat
          size="lg"
          label={`${t('home.sellPrice')} (${t('home.sellPriceHint')})`}
          value={formatVnd(latest.sellPrice, locale)}
          hint={`${t('common.perLuong')} · ${perChi(latest.sellPricePerChi)}`}
        />
        <Stat
          size="lg"
          label={`${t('home.buyPrice')} (${t('home.buyPriceHint')})`}
          value={formatVnd(latest.buyPrice, locale)}
          hint={`${t('common.perLuong')} · ${perChi(latest.buyPricePerChi)}`}
        />
        <Stat
          size="lg"
          label={t('home.spread')}
          value={formatVnd(latest.spread, locale)}
          hint={`${t('common.perLuong')} · ${perChi(latest.spreadPerChi)}`}
        />
      </dl>

      <p className="text-xs text-stone-500">
        {t('home.updatedAt', { time: formatDateTime(latest.sourceUpdatedAt, locale) })}
        {latest.lastCheckedAt && (
          <> · {t('home.lastChecked', { time: formatDateTime(latest.lastCheckedAt, locale) })}</>
        )}
        {' · '}
        {t('common.disclaimer', { source: latest.source.toUpperCase() })}
      </p>
    </section>
  );
}
