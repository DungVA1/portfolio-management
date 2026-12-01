'use client';
import { renderMoney } from '@/components/money-amount';
import { moneyHtml } from '@/lib/money-text';

import { useLocale, useTranslations } from 'next-intl';
import { useMemo, useRef } from 'react';
import type { PricePoint, TimelineMarker } from '@/lib/api/types';
import {
  formatCompact,
  formatDate,
  formatDateTime,
  formatPercent,
  formatSignedVnd,
  formatVnd,
} from '@/lib/format';
import { CHI_PER_CAY } from '@/lib/units';
import {
  axisPointerFor,
  gridFor,
  CHART_DATA_ZOOM,
  CHART_LEGEND,
  CHART_COLORS,
  EXTREME_COLORS,
  LINE_POINTS,
  timeAxis,
  type SyncProps,
} from './chart-theme';
import { avgCostAt, avgCostSeries } from './avg-cost';
import { extremes } from './extremes';
import { EChart, type EChartsCoreOption } from './echart';
import { dot, hoveredTime, lastAtOrBefore } from './point-at';
import { quantityText } from './quantity-text';

const AVG_SERIES_ID = 'avg-cost';

type Props = SyncProps & {
  points: PricePoint[];
  /** Last real quote before the selected range, for the clipped entering segment. */
  previousPoint?: PricePoint | null;
  /** BUY/SELL markers drawn at the traded price per luong. */
  markers?: TimelineMarker[];
  height?: number;
};

/** Buy and sell price per luong over time: straight lines between published prices. */
export function PriceChart({ points, previousPoint, markers = [], height = 320, group, timeRange }: Props) {
  const t = useTranslations('chart');
  const locale = useLocale();
  const pointer = useRef<number | undefined>(undefined); // exact hovered time, set by EChart

  const visiblePoints = useMemo(
    () =>
      points.filter(
        (p) => !timeRange || (Date.parse(p.t) >= timeRange.min && Date.parse(p.t) <= timeRange.max),
      ),
    [points, timeRange],
  );
  const option = useMemo<EChartsCoreOption>(() => {
    const timed = [...(previousPoint ? [previousPoint] : []), ...points]
      .map((p) => ({ time: Date.parse(p.t), point: p }))
      .sort((x, y) => x.time - y.time);
    const sortedMarkers = [...new Map(markers.map((marker) => [marker.transactionId, marker])).values()].sort(
      (x, y) => Date.parse(x.t) - Date.parse(y.t),
    );
    const lineData = (key: 'sellPrice' | 'buyPrice') => {
      const data: unknown[] = timed.map(({ time, point }) => [time, Number(point[key])]);
      const last = timed.at(-1);
      // Continue the last known quote to now without inventing a new observed price or marker.
      if (last && timeRange && last.time < timeRange.max) {
        data.push({ value: [timeRange.max, Number(last.point[key])], symbol: 'none' });
      }
      return data;
    };
    const sell = lineData('sellPrice');
    const buy = lineData('buyPrice');
    const toMarker = (m: TimelineMarker) => ({
      transactionId: m.transactionId,
      value: [Date.parse(m.t), Number(m.pricePerChi) * 10],
      quantityChi: m.quantityChi,
    });
    const buyMarkers = sortedMarkers.filter((m) => m.type === 'BUY').map(toMarker);
    const sellMarkers = sortedMarkers.filter((m) => m.type === 'SELL').map(toMarker);

    // highest / lowest point of each line within the selected range
    const markPoint = (key: 'sellPrice' | 'buyPrice') => {
      const ext = extremes(visiblePoints, (p) => Number(p[key]));
      return {
        symbol: 'circle',
        symbolSize: 10,
        data: ext
          ? (['high', 'low'] as const).map((kind) => ({
              coord: [Date.parse(ext[kind].t), ext[kind].value],
              value: ext[kind].value,
              name: t(kind),
              itemStyle: { color: EXTREME_COLORS[kind] },
              label: { position: kind === 'high' ? 'top' : 'bottom' },
            }))
          : [],
        label: {
          show: true,
          fontSize: 10,
          formatter: (p: { name: string; value: number }) => `${p.name} ${formatCompact(p.value, locale)}`,
        },
      };
    };
    const series: unknown[] = [
      {
        name: t('sell'),
        type: 'line',
        ...LINE_POINTS,
        data: sell,
        color: CHART_COLORS.sell,
        markPoint: markPoint('sellPrice'),
      },
      {
        name: t('buy'),
        type: 'line',
        ...LINE_POINTS,
        data: buy,
        color: CHART_COLORS.buy,
        markPoint: markPoint('buyPrice'),
      },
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
    const avgPoints = avgCostSeries(sortedMarkers, timeRange);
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
      media: [
        {
          query: { maxWidth: 420 },
          option: {
            xAxis: { splitNumber: 3, axisLabel: { hideOverlap: true } },
            yAxis: { splitNumber: 4 },
            series: [{ markPoint: { label: { show: false } } }, { markPoint: { label: { show: false } } }],
          },
        },
        {
          option: {
            xAxis: { splitNumber: 5 },
            yAxis: { splitNumber: 5 },
            series: [{ markPoint: { label: { show: true } } }, { markPoint: { label: { show: true } } }],
          },
        },
      ],
      grid: gridFor(group),
      legend: CHART_LEGEND,
      tooltip: {
        trigger: 'axis',
        axisPointer: axisPointerFor(group),
        confine: true,
        formatter: (params: unknown) => {
          const targetId = !Array.isArray(params)
            ? (params as { data?: { transactionId?: string } } | null)?.data?.transactionId
            : undefined;
          const target = targetId
            ? sortedMarkers.find((marker) => marker.transactionId === targetId)
            : undefined;
          const hovered = target ? Date.parse(target.t) : hoveredTime(params, pointer);
          if (hovered === undefined) return '';
          // between price A and price B, show A (the last published price at or before the mouse)
          const a = lastAtOrBefore(timed, hovered, (p) => p.time);
          if (!a) return '';
          const sellA = Number(a.point.sellPrice);
          const buyA = Number(a.point.buyPrice);
          const rows = [
            formatDateTime(a.point.t, locale),
            `${dot(CHART_COLORS.sell)}${t('sell')}: ${moneyHtml(formatVnd(sellA, locale))}`,
            `${dot(CHART_COLORS.buy)}${t('buy')}: ${moneyHtml(formatVnd(buyA, locale))}`,
          ];
          // Show the hovered trade, or the latest trade in this quote interval, exactly once.
          const m = target ?? lastAtOrBefore(sortedMarkers, hovered, (marker) => Date.parse(marker.t));
          if (m && (target || Date.parse(m.t) >= a.time)) {
            const color = m.type === 'BUY' ? CHART_COLORS.buyMarker : CHART_COLORS.sellMarker;
            const indent = '<br/>&nbsp;&nbsp;&nbsp;';
            rows.push(
              `${dot(color)}${t(m.type === 'BUY' ? 'buyMarker' : 'sellMarker')} (${formatDateTime(m.t, locale)}): ` +
                `${moneyHtml(formatVnd(Number(m.pricePerChi) * CHI_PER_CAY, locale))}` +
                `${indent}${quantityText(m.quantityChi, locale, t)}` +
                `${indent}${t('avgAtTx')}: ${moneyHtml(formatVnd(Number(m.avgCostPerChi) * CHI_PER_CAY, locale))}`,
            );
          }
          // your average in effect at the mouse position (portfolio page only)
          const avgPerChi = avgPoints.length ? avgCostAt(avgPoints, hovered) : null;
          if (avgPoints.length && !(avgPerChi !== null && avgPerChi > 0)) {
            rows.push(`${dot(CHART_COLORS.avgCostLight)}${t('yourAvgCost')}: ${t('nothingHeld')}`);
          }
          if (avgPerChi !== null && avgPerChi > 0) {
            const avgLuong = avgPerChi * CHI_PER_CAY;
            rows.push(
              `${dot(CHART_COLORS.avgCostLight)}${t('yourAvgCost')}: ${moneyHtml(formatVnd(avgLuong, locale))}`,
            );
            for (const [market, key] of [
              [sellA, 'sellVsAvg'],
              [buyA, 'buyVsAvg'],
            ] as const) {
              const diff = market - avgLuong;
              rows.push(
                `${t(key)}: ${moneyHtml(formatSignedVnd(diff, locale))} (${formatPercent((diff / avgLuong) * 100, locale)})`,
              );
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
      dataZoom: CHART_DATA_ZOOM,
      series,
    };
  }, [points, previousPoint, visiblePoints, markers, locale, t, group, timeRange]);

  const sellExt = extremes(visiblePoints, (p) => Number(p.sellPrice));
  const buyExt = extremes(visiblePoints, (p) => Number(p.buyPrice));

  return (
    <div className="space-y-2">
      {sellExt && buyExt && (
        <dl
          className="chart-extremes grid grid-cols-2 gap-2 text-xs sm:text-sm"
          aria-label={t('rangeExtremes')}
        >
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
                <span className="font-medium" style={{ color: EXTREME_COLORS.high }}>
                  {renderMoney(formatVnd(ext.high.value, locale))}
                </span>
                <span className="text-stone-500"> · {formatDate(ext.high.t, locale)}</span>
              </dd>
              <dd>
                <span className="text-stone-500">{t('low')}: </span>
                <span className="font-medium" style={{ color: EXTREME_COLORS.low }}>
                  {renderMoney(formatVnd(ext.low.value, locale))}
                </span>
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
