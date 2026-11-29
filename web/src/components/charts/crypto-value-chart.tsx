'use client';
import { moneyRichText, MONEY_RICH_STYLE } from '@/lib/money-text';

import { useMemo, useRef } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { CryptoTrade, CryptoView, PriceRange } from '@/lib/api/types';
import { formatCoinQuantity, formatCompact, formatDateTime, formatVnd } from '@/lib/format';
import { EmptyState } from '../states';
import { EChart, type EChartsCoreOption } from './echart';
import {
  axisPointerFor,
  gridFor,
  ASSET_LINE_COLORS,
  CHART_COLORS,
  CHART_DATA_ZOOM,
  CHART_LEGEND,
  LINE_POINTS,
  timeAxis,
  type SyncProps,
} from './chart-theme';
import { hoveredTime, lastAtOrBefore } from './point-at';

/** Gold's time-chart presentation; crypto values still come exclusively from recorded manual quotes. */
export function CryptoValueChart({
  series,
  range,
  group,
  timeRange,
  trades,
  activeTradeId,
}: {
  series: CryptoView['series'];
  range: PriceRange;
  group: string;
  timeRange: NonNullable<SyncProps['timeRange']>;
  trades: CryptoTrade[];
  activeTradeId?: string | null;
}) {
  const t = useTranslations('assets');
  const locale = useLocale();
  const pointer = useRef<number | undefined>(undefined);
  const visible = useMemo(() => {
    const end = timeRange.max;
    const start = range === 'all' ? undefined : timeRange.min;
    return series.map((s) => {
      const sorted = [...s.points].sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
      const prior = start === undefined ? undefined : lastAtOrBefore(sorted, start, (p) => Date.parse(p.t));
      const points = sorted.filter(
        (p) => (start === undefined || Date.parse(p.t) >= start) && Date.parse(p.t) <= end,
      );
      // Carry the state known at the range boundary, never a price from after it.
      if (prior && start !== undefined && !points.some((p) => Date.parse(p.t) === start))
        points.unshift({ ...prior, t: new Date(start).toISOString() });
      const last = points.at(-1);
      if (last && Date.parse(last.t) < end) points.push({ ...last, t: new Date(end).toISOString() });
      return { ...s, points };
    });
  }, [series, range, timeRange]);
  const itemFocus = useMemo(() => {
    const trade = trades.find((trade) => trade.id === activeTradeId);
    if (!trade) return null;
    const seriesIndex = visible.findIndex((coin) => coin.coinKey === trade.coinKey);
    const dataIndex =
      visible[seriesIndex]?.points.findIndex(
        (point) => point.value !== null && Date.parse(point.t) === Date.parse(trade.occurredAt),
      ) ?? -1;
    return dataIndex < 0 ? null : { seriesIndex, dataIndex };
  }, [trades, activeTradeId, visible]);
  const option = useMemo<EChartsCoreOption>(
    () => ({
      animation: false,
      grid: gridFor(group),
      legend: CHART_LEGEND,
      tooltip: {
        trigger: 'axis',
        axisPointer: axisPointerFor(group),
        confine: true,
        renderMode: 'richText',
        backgroundColor: '#fff',
        borderColor: CHART_COLORS.grid,
        textStyle: { color: '#57534e', fontSize: 12, rich: MONEY_RICH_STYLE },
        formatter: (params: unknown) => {
          const hovered = hoveredTime(params, pointer);
          if (hovered === undefined) return '';
          const rows = visible.flatMap((s) => {
            const p = lastAtOrBefore(s.points, hovered, (p) => Date.parse(p.t));
            if (!p) return [];
            return [
              `${s.symbol} · ${s.coinKey}: ${p.value === null ? t('missingPrice') : formatVnd(p.value, locale)}`,
              `${formatCoinQuantity(p.quantity, locale)} ${s.symbol} × ${p.marketPrice === null ? t('missingPrice') : formatVnd(p.marketPrice, locale)}`,
              p.marketObservedAt
                ? `${t('quoteDate')}: ${formatDateTime(p.marketObservedAt, locale)}`
                : t('unpricedTrade'),
            ];
          });
          return rows.length
            ? moneyRichText([formatDateTime(new Date(hovered), locale), ...rows].join('\n'))
            : '';
        },
      },
      xAxis: {
        ...timeAxis(timeRange, group),
        axisPointer: { snap: false, triggerEmphasis: false },
      },
      yAxis: {
        type: 'value',
        scale: true,
        axisLabel: { formatter: (value: number) => formatCompact(value, locale) },
        splitLine: { lineStyle: { color: CHART_COLORS.grid } },
      },
      dataZoom: CHART_DATA_ZOOM,
      series: visible.map((s, index) => ({
        id: s.coinKey,
        name: `${s.symbol} · ${s.coinKey}`,
        type: 'line',
        ...LINE_POINTS,
        connectNulls: false,
        color: ASSET_LINE_COLORS[index % ASSET_LINE_COLORS.length],
        data: s.points.map((p) => [Date.parse(p.t), p.value === null ? null : Number(p.value)]),
      })),
    }),
    [visible, group, timeRange, t, locale],
  );
  const hasValues = visible.some((s) => s.points.some((point) => point.value !== null));
  if (!hasValues) return <EmptyState>{t('noQuoteHistory')}</EmptyState>;
  return (
    <EChart
      option={option}
      height={Math.max(320, visible.length * 66 + 72)}
      ariaLabel={t('cryptoTimeline')}
      group={group}
      pointer={pointer}
      preferHoveredPoint
      itemFocus={itemFocus}
    />
  );
}
