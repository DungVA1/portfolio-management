'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useRef } from 'react';
import type { PricePoint, TimelineMarker } from '@/lib/api/types';
import { formatCompact, formatDate, formatDateTime, formatPercent, formatSignedVnd, formatVnd } from '@/lib/format';
import { CHI_PER_CAY } from '@/lib/units';
import { axisPointerFor, gridFor, CHART_COLORS, EXTREME_COLORS, LINE_POINTS, timeAxis, type SyncProps } from './chart-theme';
import { avgCostAt, avgCostSeries } from './avg-cost';
import { extremes } from './extremes';
import { EChart, type EChartsCoreOption } from './echart';
import { dot, hoveredTime, lastAtOrBefore } from './point-at';
import { quantityText } from './quantity-text';

const AVG_SERIES_ID = 'avg-cost';

type Props = SyncProps & {
  points: PricePoint[];
  /** BUY/SELL markers drawn at the traded price per luong. */
  markers?: TimelineMarker[];
  height?: number;
};

/** Buy and sell price per luong over time: straight lines between published prices. */
export function PriceChart({ points, markers = [], height = 320, group, timeRange }: Props) {
  const t = useTranslations('chart');
  const locale = useLocale();
  const pointer = useRef<number | undefined>(undefined); // exact hovered time, set by EChart

  const option = useMemo<EChartsCoreOption>(() => {
    const timed = points.map((p) => ({ time: Date.parse(p.t), point: p })).sort((x, y) => x.time - y.time);
    const sortedMarkers = [...markers].sort((x, y) => Date.parse(x.t) - Date.parse(y.t));
    const sell = points.map((p) => [Date.parse(p.t), Number(p.sellPrice)]);
    const buy = points.map((p) => [Date.parse(p.t), Number(p.buyPrice)]);
    const toMarker = (m: TimelineMarker) => ({
      value: [Date.parse(m.t), Number(m.pricePerChi) * 10],
      quantityChi: m.quantityChi,
    });
    const buyMarkers = markers.filter((m) => m.type === 'BUY').map(toMarker);
    const sellMarkers = markers.filter((m) => m.type === 'SELL').map(toMarker);

    // highest / lowest point of each line within the selected range
    const markPoint = {
      symbol: 'circle',
      symbolSize: 10,
      data: [
        { type: 'max', valueIndex: 1, name: t('high'), itemStyle: { color: EXTREME_COLORS.high }, label: { position: 'top' } },
        { type: 'min', valueIndex: 1, name: t('low'), itemStyle: { color: EXTREME_COLORS.low }, label: { position: 'bottom' } },
      ],
      label: {
        show: true,
        fontSize: 10,
        formatter: (p: { name: string; value: number }) => `${p.name} ${formatCompact(p.value, locale)}`,
      },
    };
    const series: unknown[] = [
      { name: t('sell'), type: 'line', ...LINE_POINTS, data: sell, color: CHART_COLORS.sell, markPoint },
      { name: t('buy'), type: 'line', ...LINE_POINTS, data: buy, color: CHART_COLORS.buy, markPoint },
    ];
    if (buyMarkers.length) {
      series.push({
        name: t('buyMarker'),
        type: 'scatter',
        symbol: 'triangle',
        symbolSize: 12,
        data: buyMarkers,
        color: CHART_COLORS.buyMarker,
        tooltip: { trigger: 'item' },
      });
    }
    // your weighted average cost (per luong, like the market lines), straight from point to point;
    // the tooltip shows the exact average in effect at the hovered time
    const avgPoints = avgCostSeries(markers, timeRange);
    if (avgPoints.length) {
      series.push({
        id: AVG_SERIES_ID,
        name: t('yourAvgCost'),
        type: 'line',
        showSymbol: false,
        connectNulls: false,
        lineStyle: { type: 'dashed', width: 1.5, opacity: 0.7 },
        color: CHART_COLORS.avgCostLight,
        data: avgPoints.map((a) => [a.t, a.avgPerChi === null ? null : a.avgPerChi * CHI_PER_CAY]),
      });
    }
    if (sellMarkers.length) {
      series.push({
        name: t('sellMarker'),
        type: 'scatter',
        symbol: 'triangle',
        symbolRotate: 180,
        symbolSize: 12,
        data: sellMarkers,
        color: CHART_COLORS.sellMarker,
        tooltip: { trigger: 'item' },
      });
    }

    return {
      animation: false,
      grid: gridFor(group),
      legend: { top: 0, type: 'scroll' },
      tooltip: {
        trigger: 'axis',
        axisPointer: axisPointerFor(group),
        confine: true,
        formatter: (params: unknown) => {
          const hovered = hoveredTime(params, pointer);
          if (hovered === undefined) return '';
          // between price A and price B, show A (the last published price at or before the mouse)
          const a = lastAtOrBefore(timed, hovered, (p) => p.time);
          if (!a) return '';
          const sellA = Number(a.point.sellPrice);
          const buyA = Number(a.point.buyPrice);
          const rows = [
            formatDateTime(a.point.t, locale),
            `${dot(CHART_COLORS.sell)}${t('sell')}: ${formatVnd(sellA, locale)}`,
            `${dot(CHART_COLORS.buy)}${t('buy')}: ${formatVnd(buyA, locale)}`,
          ];
          // your transactions since price A, up to the mouse
          for (const m of sortedMarkers) {
            const mt = Date.parse(m.t);
            if (mt < a.time || mt > hovered) continue;
            const color = m.type === 'BUY' ? CHART_COLORS.buyMarker : CHART_COLORS.sellMarker;
            const indent = '<br/>&nbsp;&nbsp;&nbsp;';
            rows.push(
              `${dot(color)}${t(m.type === 'BUY' ? 'buyMarker' : 'sellMarker')} (${formatDateTime(m.t, locale)}): ` +
                `${formatVnd(Number(m.pricePerChi) * CHI_PER_CAY, locale)}` +
                `${indent}${quantityText(m.quantityChi, locale, t)}` +
                `${indent}${t('avgAtTx')}: ${formatVnd(Number(m.avgCostPerChi) * CHI_PER_CAY, locale)}`,
            );
          }
          // your average in effect at the mouse position (portfolio page only)
          const avgPerChi = avgPoints.length ? avgCostAt(avgPoints, hovered) : null;
          if (avgPoints.length && !(avgPerChi !== null && avgPerChi > 0)) {
            rows.push(`${dot(CHART_COLORS.avgCostLight)}${t('yourAvgCost')}: ${t('nothingHeld')}`);
          }
          if (avgPerChi !== null && avgPerChi > 0) {
            const avgLuong = avgPerChi * CHI_PER_CAY;
            rows.push(`${dot(CHART_COLORS.avgCostLight)}${t('yourAvgCost')}: ${formatVnd(avgLuong, locale)}`);
            for (const [market, key] of [
              [sellA, 'sellVsAvg'],
              [buyA, 'buyVsAvg'],
            ] as const) {
              const diff = market - avgLuong;
              rows.push(`${t(key)}: ${formatSignedVnd(diff, locale)} (${formatPercent((diff / avgLuong) * 100, locale)})`);
            }
          }
          return rows.join('<br/>');
        },
      },
      xAxis: timeAxis(timeRange, group),
      yAxis: {
        type: 'value',
        scale: true,
        axisLabel: { formatter: (v: number) => formatCompact(v, locale) },
        splitLine: { lineStyle: { color: CHART_COLORS.grid } },
      },
      dataZoom: [{ type: 'inside' }, { type: 'slider', height: 18, bottom: 8 }],
      series,
    };
  }, [points, markers, locale, t, group, timeRange]);

  const sellExt = extremes(points, (p) => Number(p.sellPrice));
  const buyExt = extremes(points, (p) => Number(p.buyPrice));

  return (
    <div className="space-y-2">
      {sellExt && buyExt && (
        <dl className="grid grid-cols-2 gap-2 text-xs sm:text-sm" aria-label={t('rangeExtremes')}>
          {(
            [
              ['sell', sellExt],
              ['buy', buyExt],
            ] as const
          ).map(([key, ext]) => (
            <div key={key} className="rounded-lg bg-stone-50 px-3 py-2">
              <dt className="font-medium text-stone-700">{t(key)}</dt>
              <dd className="mt-0.5">
                <span className="text-stone-500">{t('high')}: </span>
                <span className="font-medium" style={{ color: EXTREME_COLORS.high }}>{formatVnd(ext.high.value, locale)}</span>
                <span className="text-stone-500"> · {formatDate(ext.high.t, locale)}</span>
              </dd>
              <dd>
                <span className="text-stone-500">{t('low')}: </span>
                <span className="font-medium" style={{ color: EXTREME_COLORS.low }}>{formatVnd(ext.low.value, locale)}</span>
                <span className="text-stone-500"> · {formatDate(ext.low.t, locale)}</span>
              </dd>
            </div>
          ))}
        </dl>
      )}
      <EChart option={option} height={height} ariaLabel={t('sell')} group={group} pointer={pointer} />
    </div>
  );
}
