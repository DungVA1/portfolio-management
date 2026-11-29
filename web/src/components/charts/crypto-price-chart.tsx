'use client';
import { moneyRichText, MONEY_RICH_STYLE } from '@/lib/money-text';

import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import type { CryptoQuote, CryptoTrade, CryptoView } from '@/lib/api/types';
import { formatCoinQuantity, formatCompact, formatDateTime, formatVnd } from '@/lib/format';
import { EChart, type EChartsCoreOption } from './echart';
import {
  ASSET_LINE_COLORS,
  CHART_COLORS,
  CHART_DATA_ZOOM,
  CHART_LEGEND,
  LINE_POINTS,
  axisPointerFor,
  gridFor,
  timeAxis,
  type SyncProps,
} from './chart-theme';
import { hoveredTime, lastAtOrBefore } from './point-at';

/** Recorded market quotes and weighted average cost, with every trade at its execution price. */
export function CryptoPriceChart({
  series,
  quotes,
  trades,
  activeTradeId,
  group,
  timeRange,
}: {
  series: CryptoView['series'];
  quotes: CryptoQuote[];
  trades: CryptoTrade[];
  activeTradeId?: string | null;
  group: string;
  timeRange: NonNullable<SyncProps['timeRange']>;
}) {
  const t = useTranslations('assets');
  const tx = useTranslations('tx');
  const locale = useLocale();
  const pointer = useRef<number | undefined>(undefined);
  const hoveredTrade = useRef<string | null>(null);
  const focusedTrade = useRef<string | null>(null);
  useLayoutEffect(() => {
    focusedTrade.current = activeTradeId ?? null;
  }, [activeTradeId]);
  const sortedTrades = useMemo(
    () =>
      [...trades].sort(
        (a, b) => Date.parse(a.occurredAt) - Date.parse(b.occurredAt) || a.id.localeCompare(b.id),
      ),
    [trades],
  );
  const scatterIndex = series.length * 2;
  const onItemHover = useCallback(
    (index: number | null, seriesIndex?: number) => {
      hoveredTrade.current =
        seriesIndex === scatterIndex && index !== null ? (sortedTrades[index]?.id ?? null) : null;
    },
    [scatterIndex, sortedTrades],
  );
  const itemFocus = useMemo(() => {
    const dataIndex = sortedTrades.findIndex((trade) => trade.id === activeTradeId);
    return dataIndex < 0 ? null : { seriesIndex: scatterIndex, dataIndex };
  }, [activeTradeId, sortedTrades, scatterIndex]);
  const option = useMemo<EChartsCoreOption>(() => {
    const byCoin = new Map(
      series.map((coin) => [
        coin.coinKey,
        quotes
          .filter((quote) => quote.coinKey === coin.coinKey)
          .sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt)),
      ]),
    );
    const quoteAt = (coinKey: string, time: number) =>
      lastAtOrBefore(byCoin.get(coinKey) ?? [], time, (quote) => Date.parse(quote.observedAt));
    const tradeRows = (trade: CryptoTrade) => {
      const quote = quoteAt(trade.coinKey, Date.parse(trade.occurredAt));
      return [
        `${tx(trade.type)} · ${trade.symbol} · ${trade.coinKey}`,
        formatDateTime(trade.occurredAt, locale),
        `${tx('quantity')}: ${formatCoinQuantity(trade.quantity, locale)} ${trade.symbol}`,
        `${t('tradeExecutionPrice')}: ${formatVnd(trade.price, locale)}`,
        `${t('fee')}: ${formatVnd(trade.fee, locale)}`,
        `${t('marketPrice')}: ${quote ? formatVnd(quote.price, locale) : t('missingPrice')}`,
        quote ? `${t('quoteDate')}: ${formatDateTime(quote.observedAt, locale)}` : t('unpricedTrade'),
      ];
    };
    const lines = series.flatMap((coin, index) => {
      const color = ASSET_LINE_COLORS[index % ASSET_LINE_COLORS.length];
      const own = (byCoin.get(coin.coinKey) ?? []).filter(
        (quote) => Date.parse(quote.observedAt) <= timeRange.max,
      );
      const previous = lastAtOrBefore(own, timeRange.min, (quote) => Date.parse(quote.observedAt));
      const inRange = own.filter((quote) => Date.parse(quote.observedAt) > timeRange.min);
      const market = [...(previous ? [previous] : []), ...inRange];
      const marketData: unknown[] = market.map((quote) => [
        Date.parse(quote.observedAt),
        Number(quote.price),
      ]);
      const lastQuote = market.at(-1);
      if (lastQuote && Date.parse(lastQuote.observedAt) < timeRange.max)
        marketData.push({ value: [timeRange.max, Number(lastQuote.price)], symbol: 'none' });
      const before = lastAtOrBefore(coin.points, timeRange.min, (point) => Date.parse(point.t));
      const average = coin.points.filter(
        (point) => Date.parse(point.t) > timeRange.min && Date.parse(point.t) <= timeRange.max,
      );
      if (before) average.unshift({ ...before, t: new Date(timeRange.min).toISOString() });
      const last = average.at(-1);
      if (last && Date.parse(last.t) < timeRange.max)
        average.push({ ...last, t: new Date(timeRange.max).toISOString() });
      const costData: [number, number | null][] = [];
      for (const point of average) {
        const time = Date.parse(point.t);
        const previous = costData.at(-1);
        // Keep the known cost through the holding period, then leave a gap after a full sale.
        if (point.averageCost === null && previous && previous[1] !== null && time > previous[0])
          costData.push([time - 1, previous[1]]);
        costData.push([time, point.averageCost === null ? null : Number(point.averageCost)]);
      }
      return [
        {
          id: `${coin.coinKey}-market`,
          name: `${coin.symbol} · ${coin.coinKey} · ${t('marketPrice')}`,
          type: 'line',
          ...LINE_POINTS,
          color,
          data: marketData,
        },
        {
          id: `${coin.coinKey}-average`,
          name: `${coin.symbol} · ${coin.coinKey} · ${t('averageBuyCost')}`,
          type: 'line',
          color,
          step: 'end',
          showSymbol: false,
          connectNulls: false,
          lineStyle: { type: 'dashed', width: 1.5 },
          data: costData,
        },
      ];
    });
    return {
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
          const directId = !Array.isArray(params)
            ? (params as { data?: { tradeId?: string } } | null)?.data?.tradeId
            : undefined;
          const trade = sortedTrades.find(
            (trade) => trade.id === (directId ?? hoveredTrade.current ?? focusedTrade.current),
          );
          if (trade) return moneyRichText(tradeRows(trade).join('\n'));
          const time = hoveredTime(params, pointer);
          if (time === undefined) return '';
          const rows = series.flatMap((coin) => {
            const quote = quoteAt(coin.coinKey, time);
            const position = lastAtOrBefore(coin.points, time, (point) => Date.parse(point.t));
            if (!quote && !position) return [];
            return [
              `${coin.symbol} · ${coin.coinKey}`,
              `${t('marketPrice')}: ${quote ? formatVnd(quote.price, locale) : t('missingPrice')}`,
              ...(quote
                ? [`${t('quoteDate')}: ${formatDateTime(quote.observedAt, locale)}`]
                : [t('unpricedTrade')]),
              `${t('averageBuyCost')}: ${position?.averageCost != null ? formatVnd(position.averageCost, locale) : t('missingPrice')}`,
            ];
          });
          return rows.length
            ? moneyRichText([formatDateTime(new Date(time), locale), ...rows].join('\n'))
            : '';
        },
      },
      xAxis: { ...timeAxis(timeRange, group), axisPointer: { snap: false, triggerEmphasis: false } },
      yAxis: {
        type: 'value',
        scale: true,
        boundaryGap: ['8%', '8%'],
        axisLabel: { formatter: (value: number) => formatCompact(value, locale) },
        splitLine: { lineStyle: { color: CHART_COLORS.grid } },
      },
      dataZoom: CHART_DATA_ZOOM,
      series: [
        ...lines,
        {
          id: 'crypto-trades',
          name: t('trades'),
          type: 'scatter',
          symbolSize: 12,
          emphasis: { scale: 1.8 },
          tooltip: { trigger: 'item' },
          data: sortedTrades.map((trade) => {
            const color = trade.type === 'BUY' ? CHART_COLORS.buyMarker : CHART_COLORS.sellMarker;
            const unpriced = !quoteAt(trade.coinKey, Date.parse(trade.occurredAt));
            return {
              id: trade.id,
              tradeId: trade.id,
              value: [Date.parse(trade.occurredAt), Number(trade.price)],
              symbol: unpriced ? 'emptyTriangle' : 'triangle',
              symbolRotate: trade.type === 'SELL' ? 180 : 0,
              itemStyle: { color, borderColor: color, borderWidth: 1.5 },
              emphasis: {
                itemStyle: { color: unpriced ? '#fff' : color, borderColor: color, borderWidth: 2 },
              },
            };
          }),
        },
      ],
    };
  }, [series, quotes, sortedTrades, timeRange, group, t, tx, locale]);
  return (
    <EChart
      option={option}
      height={Math.max(320, series.length * 92 + 72)}
      ariaLabel={t('cryptoPriceChart')}
      group={group}
      pointer={pointer}
      itemFocus={itemFocus}
      onItemHover={onItemHover}
      preferHoveredPoint
    />
  );
}
