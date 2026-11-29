'use client';
import { moneyHtml } from '@/lib/money-text';

import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useRef } from 'react';
import type { TimelineMarker } from '@/lib/api/types';
import { formatDateTime, formatPercent, formatQuantity, formatSignedVnd, formatVnd } from '@/lib/format';
import {
  axisPointerFor,
  gridFor,
  CHART_DATA_ZOOM,
  CHART_LEGEND,
  CHART_COLORS,
  LINE_POINTS,
  timeAxis,
  type SyncProps,
} from './chart-theme';
import { EChart, type EChartsCoreOption } from './echart';
import { diffVsAverage } from './avg-cost';
import { holdingSeries } from './holdings';
import { hoveredTime, lastAtOrBefore } from './point-at';
import { quantityText } from './quantity-text';

/**
 * Gold held (chi) over time, changing at each buy and sell. Hovering a transaction shows its price
 * compared with the average cost at that time.
 */
export function HoldingsChart({
  markers,
  height = 240,
  group,
  timeRange,
}: SyncProps & { markers: TimelineMarker[]; height?: number }) {
  const t = useTranslations('chart');
  const tTx = useTranslations('tx');
  const locale = useLocale();
  const pointer = useRef<number | undefined>(undefined); // exact hovered time, set by EChart

  const option = useMemo<EChartsCoreOption>(() => {
    const series = holdingSeries(markers, timeRange);
    const data = series.map((p) => ({
      value: [p.t, p.holdingChi],
      point: p,
      ...(p.marker
        ? {
            symbol: 'circle',
            symbolSize: 10,
            itemStyle: { color: p.marker.type === 'BUY' ? CHART_COLORS.buyMarker : CHART_COLORS.sellMarker },
          }
        : { symbol: 'none' }), // start / end of range: no dot, the line just continues
    }));

    return {
      animation: false,
      grid: gridFor(group),
      legend: CHART_LEGEND,
      tooltip: {
        trigger: 'axis',
        axisPointer: axisPointerFor(group),
        confine: true,
        formatter: (params: unknown) => {
          const hovered = hoveredTime(params, pointer);
          if (hovered === undefined) return '';
          // between point A and point B, show A (the last point at or before the mouse)
          const a = lastAtOrBefore(series, hovered, (p) => p.t);
          if (!a) return '';
          const m = a.marker;
          if (!m) {
            // start or end of the range: just the amount held
            return [
              formatDateTime(new Date(a.t), locale),
              quantityText(a.holdingChi, locale, t, 'heldDetail'),
            ].join('<br/>');
          }
          const sign = m.type === 'BUY' ? '+' : '-';
          const { diff, pct } = diffVsAverage(m);
          return [
            formatDateTime(m.t, locale),
            `<b>${tTx(m.type)}</b> ${sign}${formatQuantity(m.quantityChi, locale)} ${t('chi')}`,
            quantityText(m.holdingChi, locale, t, 'heldDetail'),
            `${t('txPrice')}: ${moneyHtml(formatVnd(m.pricePerChi, locale))} / ${t('chi')}`,
            `${t('avgCost')}: ${moneyHtml(formatVnd(m.avgCostPerChi, locale))} / ${t('chi')}`,
            `${t('vsAverage')}: ${moneyHtml(formatSignedVnd(diff, locale))}${pct === null ? '' : ` (${formatPercent(pct, locale)})`}`,
          ].join('<br/>');
        },
      },
      xAxis: timeAxis(timeRange, group),
      yAxis: {
        type: 'value',
        min: 0,
        name: t('chi'),
        nameTextStyle: { align: 'left' },
        axisLabel: { formatter: (v: number) => formatQuantity(v, locale) },
        splitLine: { lineStyle: { color: CHART_COLORS.grid } },
      },
      dataZoom: CHART_DATA_ZOOM,
      series: [
        {
          name: t('held'),
          type: 'line',
          ...LINE_POINTS,
          data,
          color: CHART_COLORS.value,
          areaStyle: { opacity: 0.1 },
        },
      ],
    };
  }, [markers, locale, t, tTx, group, timeRange]);

  return <EChart option={option} height={height} ariaLabel={t('held')} group={group} pointer={pointer} />;
}
