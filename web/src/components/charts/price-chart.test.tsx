import { tooltipText } from '@/test/tooltip-text';
import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { TimelineMarker } from '@/lib/api/types';
import { renderWithIntl } from '@/test/render';
import type { EChartsCoreOption } from './echart';
import { selectedTimeRange, sharedTimeRange } from './chart-theme';
import { extremes } from './extremes';

const captured: { option?: EChartsCoreOption; group?: string } = {};
vi.mock('./echart', () => ({
  EChart: ({ option, group }: { option: EChartsCoreOption; group?: string }) => {
    captured.option = option;
    captured.group = group;
    return null;
  },
}));

const { PriceChart } = await import('./price-chart');
const { HoldingsChart } = await import('./holdings-chart');

type LineSeries = {
  type: string;
  step?: unknown;
  showSymbol?: boolean;
  showAllSymbol?: boolean;
  data: unknown[];
  markPoint?: { data: { name: string; coord: number[] }[] };
};
type Tooltip = {
  trigger: string;
  axisPointer?: { type: string; lineStyle: { type: string } };
  formatter: (p: unknown) => string;
};

const pricePoints = [
  { t: '2026-11-01T10:00:00.000Z', buyPrice: '130000000', sellPrice: '136000000' },
  { t: '2026-11-05T10:00:00.000Z', buyPrice: '138400000', sellPrice: '142500000' }, // highest
  { t: '2026-11-21T10:00:00.000Z', buyPrice: '128300000', sellPrice: '133500000' }, // lowest
];

describe('PriceChart', () => {
  it('draws a single price point as a visible symbol with a price/time tooltip', () => {
    renderWithIntl(
      <PriceChart
        points={[{ t: '2026-11-27T09:37:00.000Z', buyPrice: '129500000', sellPrice: '136000000' }]}
      />,
    );
    const lines = (captured.option!.series as LineSeries[]).filter((s) => s.type === 'line');
    expect(lines).toHaveLength(2);
    for (const s of lines) {
      expect(s.showSymbol).toBe(true);
      expect(s.showAllSymbol).toBe(true);
      expect(s.step).toBeUndefined(); // straight lines between points, not steps
      expect(s.data).toHaveLength(1);
    }
    const tooltip = captured.option!.tooltip as Tooltip;
    const text = tooltipText(
      tooltip.formatter([
        {
          seriesName: 'Sell',
          marker: '',
          value: [Date.parse('2026-11-27T09:37:00.000Z'), 136000000],
          data: null,
        },
      ]),
    );
    expect(text).toContain('136,000,000 VND');
    expect(text).toMatch(/Nov 27, 2026/);
    expect(text).toMatch(/4:37/); // Vietnam time
  });

  it('marks the highest and lowest price of each line and lists them above the chart', () => {
    const previousPoint = { t: '2026-10-31T10:00:00.000Z', buyPrice: '999000000', sellPrice: '999000000' };
    const timeRange = { min: Date.parse('2026-11-01T00:00:00Z'), max: Date.parse('2026-11-22T00:00:00Z') };
    renderWithIntl(<PriceChart points={pricePoints} previousPoint={previousPoint} timeRange={timeRange} />);
    expect(
      (captured.option!.dataZoom as { filterMode: string }[]).every((zoom) => zoom.filterMode === 'none'),
    ).toBe(true);
    for (const s of (captured.option!.series as LineSeries[]).filter((x) => x.type === 'line')) {
      expect(s.markPoint!.data.map((d) => d.name)).toEqual(['High', 'Low']);
      expect(s.markPoint!.data.map((d) => d.coord[0])).toEqual([
        Date.parse(pricePoints[1]!.t),
        Date.parse(pricePoints[2]!.t),
      ]);
      expect(s.data[0]).toEqual([Date.parse(previousPoint.t), 999000000]);
      expect(s.data.at(-1)).toMatchObject({ value: [timeRange.max, expect.any(Number)], symbol: 'none' });
    }
    const summary = screen.getByLabelText('Highest and lowest price in the selected range');
    expect(summary).toHaveTextContent('High: 142,500,000 VND · Nov 5, 2026');
    expect(summary).toHaveTextContent('Low: 133,500,000 VND · Nov 21, 2026');
    expect(summary).toHaveTextContent('High: 138,400,000 VND');
    expect(summary).toHaveTextContent('Low: 128,300,000 VND');
  });

  it('shows how much gold was bought or sold in the popup once the mouse passes the transaction', () => {
    const marker: TimelineMarker = {
      transactionId: 'a',
      t: '2026-11-02T03:00:00.000Z',
      type: 'BUY',
      quantityChi: '10.0000',
      pricePerChi: '13600000',
      avgCostPerChi: '13600000.00',
      holdingChi: '10.0000',
    };
    const earlierSell: TimelineMarker = {
      ...marker,
      transactionId: 'sell-a',
      t: '2026-11-03T03:00:00.000Z',
      type: 'SELL',
      quantityChi: '1',
      pricePerChi: '14000000',
      holdingChi: '9',
    };
    const lastSell: TimelineMarker = {
      ...earlierSell,
      transactionId: 'sell-b',
      t: '2026-11-03T03:01:00.000Z',
      quantityChi: '2',
      pricePerChi: '15000000',
      holdingChi: '7',
    };
    renderWithIntl(<PriceChart points={pricePoints} markers={[marker, earlierSell, lastSell, lastSell]} />);
    const tooltip = captured.option!.tooltip as Tooltip;
    const before = tooltipText(
      tooltip.formatter([{ axisValue: Date.parse('2026-11-01T20:00:00.000Z'), value: [0, 0] }]),
    );
    expect(before).not.toContain('Your buy');
    const after = tooltipText(
      tooltip.formatter([{ axisValue: Date.parse('2026-11-03T00:00:00.000Z'), value: [0, 0] }]),
    );
    expect(after).toContain('Your buy');
    expect(after).toContain('Quantity: 10 chi (1 cây · 37.5 g)');
    expect(after).toContain('Average cost at that time: 136,000,000 VND');
    expect(after).toContain('Your average cost: 136,000,000 VND'); // the average in effect at the mouse
    // before the transaction the portfolio held nothing
    expect(before).toContain('Your average cost: nothing held');
    const last = tooltipText(tooltip.formatter([{ axisValue: Date.parse(lastSell.t), value: [0, 0] }]));
    expect(last.match(/Your sell \(/g)).toHaveLength(1);
    expect(last).toContain('Quantity: 2 chi');
    expect(last).not.toContain('Quantity: 1 chi');
    const direct = tooltipText(tooltip.formatter({ data: { transactionId: earlierSell.transactionId } }));
    expect(direct.match(/Your sell \(/g)).toHaveLength(1);
    expect(direct).toContain('Quantity: 1 chi');
    expect(direct).not.toContain('Quantity: 2 chi');
  });

  it('between price A and price B always shows A, even close to B', () => {
    renderWithIntl(<PriceChart points={pricePoints} />);
    const tooltip = captured.option!.tooltip as Tooltip;
    const justBeforeB = Date.parse('2026-11-05T09:00:00.000Z'); // B is 2026-11-05 10:00
    const text = tooltipText(
      tooltip.formatter([{ axisValue: justBeforeB, value: [Date.parse(pricePoints[1]!.t), 142500000] }]),
    );
    expect(text).toContain('Nov 1, 2026');
    expect(text).toContain('Sell: 136,000,000 VND');
    expect(text).not.toContain('142,500,000');
    const atB = tooltipText(
      tooltip.formatter([{ axisValue: Date.parse('2026-11-05T10:00:00.000Z'), value: [0, 0] }]),
    );
    expect(atB).toContain('Sell: 142,500,000 VND');
    // before the first price there is nothing to show
    expect(
      tooltipText(tooltip.formatter([{ axisValue: Date.parse('2026-10-01T00:00:00.000Z'), value: [0, 0] }])),
    ).toBe('');
  });

  it('shows a dashed vertical guide line on hover', () => {
    renderWithIntl(<PriceChart points={pricePoints} />);
    const tooltip = captured.option!.tooltip as Tooltip;
    expect(tooltip.trigger).toBe('axis');
    expect(tooltip.axisPointer).toMatchObject({ type: 'line', lineStyle: { type: 'dashed' } });
  });
});

describe('extremes', () => {
  it('finds the first highest and lowest values', () => {
    expect(extremes(pricePoints, (p) => Number(p.sellPrice))).toEqual({
      high: { value: 142500000, t: '2026-11-05T10:00:00.000Z' },
      low: { value: 133500000, t: '2026-11-21T10:00:00.000Z' },
    });
    expect(extremes([], () => 1)).toBeNull();
  });
});

describe('linked charts on the portfolio page', () => {
  const marker: TimelineMarker = {
    transactionId: 'a',
    t: '2026-10-20T03:00:00.000Z',
    type: 'BUY',
    quantityChi: '1.0000',
    pricePerChi: '13000000',
    avgCostPerChi: '13000000.00',
    holdingChi: '1.0000',
  };
  const range = sharedTimeRange(pricePoints, [marker])!;

  it('computes one time range covering prices and transactions', () => {
    expect(range).toEqual({
      min: Date.parse('2026-10-20T03:00:00.000Z'),
      max: Date.parse('2026-11-21T10:00:00.000Z'),
    });
    expect(sharedTimeRange([], [])).toBeUndefined();
    const single = sharedTimeRange([{ t: '2026-11-01T00:00:00.000Z' }])!;
    expect(single.max - single.min).toBe(86_400_000); // padded so a single point is not on the edge
    const now = Date.parse('2026-11-29T03:00:00Z');
    for (const [selected, days] of [
      ['7d', 7],
      ['30d', 30],
      ['90d', 90],
      ['1y', 365],
    ] as const) {
      expect(selectedTimeRange(selected, now, [pricePoints.at(-1)!])).toEqual({
        min: now - days * 86_400_000,
        max: now,
      });
    }
    expect(selectedTimeRange('all', now, pricePoints, [marker])).toEqual({
      min: Date.parse(marker.t),
      max: now,
    });
  });

  it.each([
    [
      'PriceChart',
      () => <PriceChart points={pricePoints} markers={[marker]} group="portfolio-1" timeRange={range} />,
    ],
    ['HoldingsChart', () => <HoldingsChart markers={[marker]} group="portfolio-1" timeRange={range} />],
  ])('%s joins the group, uses the shared time axis and a non-snapping guide line', (_name, ui) => {
    renderWithIntl(ui());
    expect(captured.group).toBe('portfolio-1');
    expect(captured.option!.xAxis).toEqual({
      type: 'time',
      axisLabel: { hideOverlap: true },
      min: range.min,
      max: range.max,
      axisPointer: { snap: false },
    });
    expect((captured.option!.tooltip as { axisPointer: { snap: boolean } }).axisPointer.snap).toBe(false);
  });

  it('stays standalone on the home page, with a guide line that follows the mouse', () => {
    renderWithIntl(<PriceChart points={pricePoints} />);
    expect(captured.group).toBeUndefined();
    expect(captured.option!.xAxis).toEqual({ type: 'time', axisLabel: { hideOverlap: true }, axisPointer: { snap: false } });
    expect(captured.option!.grid).toMatchObject({ containLabel: true }); // alone: the margin can fit its own labels
  });

  it('gives both linked charts the same plot area, so their dates line up', () => {
    renderWithIntl(
      <PriceChart points={pricePoints} markers={[marker]} group="portfolio-1" timeRange={range} />,
    );
    const priceGrid = captured.option!.grid;
    renderWithIntl(<HoldingsChart markers={[marker]} group="portfolio-1" timeRange={range} />);
    expect(captured.option!.grid).toEqual(priceGrid);
    expect(priceGrid).toMatchObject({
      containLabel: false,
      left: expect.any(Number),
      right: expect.any(Number),
    });
  });
});
