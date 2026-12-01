import { tooltipText } from '@/test/tooltip-text';
import { describe, expect, it, vi } from 'vitest';
import type { TimelineMarker } from '@/lib/api/types';
import { renderWithIntl } from '@/test/render';
import { CHART_COLORS } from './chart-theme';
import type { EChartsCoreOption } from './echart';
import { holdingSeries } from './holdings';

const captured: { option?: EChartsCoreOption; group?: string } = {};
vi.mock('./echart', () => ({
  EChart: ({ option, group }: { option: EChartsCoreOption; group?: string }) => {
    captured.option = option;
    captured.group = group;
    return null;
  },
}));
const { HoldingsChart } = await import('./holdings-chart');

const m = (
  id: string,
  t: string,
  type: 'BUY' | 'SELL',
  quantityChi: string,
  holdingChi: string,
): TimelineMarker => ({
  transactionId: id,
  t,
  type,
  quantityChi,
  holdingChi,
  pricePerChi: '13000000',
  avgCostPerChi: '13000000.00',
});
// already held 3 chi before the range; sell 1 (-> 2), buy 10 (-> 12)
const markers = [
  m('b', '2026-11-10T03:00:00.000Z', 'BUY', '10.0000', '12.0000'),
  m('a', '2026-11-01T03:00:00.000Z', 'SELL', '1.0000', '2.0000'),
];
const range = { min: Date.parse('2026-10-01T00:00:00.000Z'), max: Date.parse('2026-11-27T00:00:00.000Z') };

describe('holdingSeries', () => {
  it('follows the quantity held, starting from what was held before the range and ending at the range end', () => {
    expect(
      holdingSeries(markers, range).map((p) => [
        new Date(p.t).toISOString().slice(0, 10),
        p.holdingChi,
        p.marker?.type ?? '-',
      ]),
    ).toEqual([
      ['2026-10-01', 3, '-'], // held before the first transaction in range
      ['2026-11-01', 2, 'SELL'],
      ['2026-11-10', 12, 'BUY'],
      ['2026-11-27', 12, '-'], // still held at the end of the range
    ]);
  });

  it('adds no start point when nothing was held before, and no end point after selling everything', () => {
    const fresh = [
      m('a', '2026-11-01T03:00:00.000Z', 'BUY', '2.0000', '2.0000'),
      m('b', '2026-11-05T03:00:00.000Z', 'SELL', '2.0000', '0.0000'),
    ];
    expect(holdingSeries(fresh, range).map((p) => p.holdingChi)).toEqual([2, 0]);
    expect(holdingSeries([], range)).toEqual([]);
  });
});

describe('HoldingsChart', () => {
  it('draws green/red circles at transactions, nothing at the range ends, and joins the linked group', () => {
    renderWithIntl(<HoldingsChart markers={markers} group="portfolio-1" timeRange={range} />);
    expect(captured.group).toBe('portfolio-1');
    expect(captured.option!.xAxis).toEqual({
      type: 'time',
      axisLabel: { hideOverlap: true },
      min: range.min,
      max: range.max,
      axisPointer: { snap: false },
    });
    const [series] = captured.option!.series as {
      name: string;
      data: { symbol: string; itemStyle?: { color: string } }[];
    }[];
    expect(series!.name).toBe('Gold held');
    expect(series!.data.map((d) => [d.symbol, d.itemStyle?.color ?? null])).toEqual([
      ['none', null],
      ['circle', CHART_COLORS.sellMarker],
      ['circle', CHART_COLORS.buyMarker],
      ['none', null],
    ]);
  });

  it('shows the transaction, quantity held and price vs average when hovering a transaction', () => {
    renderWithIntl(<HoldingsChart markers={markers} group="portfolio-1" timeRange={range} />);
    const [series] = captured.option!.series as { data: { value: [number, number] }[] }[];
    const tooltip = captured.option!.tooltip as {
      axisPointer: { snap: boolean };
      formatter: (p: unknown) => string;
    };
    expect(tooltip.axisPointer.snap).toBe(false);
    const buyPoint = series!.data[2]!;
    const text = tooltipText(
      tooltip.formatter([{ seriesIndex: 0, axisValue: buyPoint.value[0] + 3_600_000, data: buyPoint }]),
    );
    expect(text).toContain('Buy +10 chi');
    expect(text).toContain('Held: 12 chi (1.2 cây · 45 g)');
    expect(text).toContain('Transaction price: 13,000,000 VND / chi');
    expect(text).toContain('Average cost: 13,000,000 VND / chi');
    expect(text).toContain('vs average: 0 VND (0.00%)');
  });

  it('between transaction A and B shows A (not the nearest point), also when hovering a linked chart', () => {
    renderWithIntl(<HoldingsChart markers={markers} group="portfolio-1" timeRange={range} />);
    const [series] = captured.option!.series as { data: unknown[] }[];
    const tooltip = captured.option!.tooltip as { formatter: (p: unknown) => string };
    // after the SELL on Nov 1 and just before the BUY on Nov 10: ECharts' nearest point would be the BUY
    const hovered = Date.parse('2026-11-09T23:00:00.000Z');
    const text = tooltipText(
      tooltip.formatter([{ seriesIndex: 0, axisValue: hovered, data: series!.data[2] }]),
    );
    expect(text).toContain('Nov 1, 2026');
    expect(text).toContain('Sell -1 chi');
    expect(text).toContain('Held: 2 chi');
    expect(text).not.toContain('Buy');
    // before the first transaction: the start of the range
    const start = tooltipText(
      tooltip.formatter([{ seriesIndex: 0, axisValue: range.min + 3_600_000, data: series!.data[1] }]),
    );
    expect(start).toContain('Held: 3 chi');
    expect(start).not.toContain('Sell');
  });
});
