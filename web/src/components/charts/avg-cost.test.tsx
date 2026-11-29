import { tooltipText } from '@/test/tooltip-text';
import { describe, expect, it, vi } from 'vitest';
import type { TimelineMarker } from '@/lib/api/types';
import { renderWithIntl } from '@/test/render';
import { avgCostAt, avgCostSeries, diffVsAverage } from './avg-cost';
import { CHART_COLORS } from './chart-theme';
import type { EChartsCoreOption } from './echart';

const captured: { option?: EChartsCoreOption } = {};
vi.mock('./echart', () => ({
  EChart: ({ option }: { option: EChartsCoreOption }) => {
    captured.option = option;
    return null;
  },
}));
const { PriceChart } = await import('./price-chart');

const m = (
  t: string,
  type: 'BUY' | 'SELL',
  quantityChi: string,
  pricePerChi: string,
  avgCostPerChi: string,
  holdingChi: string,
): TimelineMarker => ({
  transactionId: t,
  t,
  type,
  quantityChi,
  pricePerChi,
  avgCostPerChi,
  holdingChi,
});
const day = (d: string) => Date.parse(`${d}T03:00:00.000Z`);
const range = { min: day('2026-10-01'), max: day('2026-11-27') };

describe('avgCostSeries', () => {
  it('keeps the average between transactions, leaves a gap after selling everything, and runs to the range end', () => {
    const markers = [
      m('2026-10-05T03:00:00.000Z', 'BUY', '2.0000', '12000000', '12000000.00', '2.0000'),
      m('2026-10-10T03:00:00.000Z', 'BUY', '2.0000', '14000000', '13000000.00', '4.0000'),
      m('2026-10-20T03:00:00.000Z', 'SELL', '4.0000', '15000000', '13000000.00', '0.0000'), // sells everything
      m('2026-11-01T03:00:00.000Z', 'BUY', '1.0000', '13500000', '13500000.00', '1.0000'),
    ];
    const points = avgCostSeries(markers, range);
    expect(points.map((p) => [new Date(p.t).toISOString().slice(0, 10), p.avgPerChi])).toEqual([
      ['2026-10-05', 12000000],
      ['2026-10-10', 13000000],
      ['2026-10-20', null], // nothing held: no line
      ['2026-11-01', 13500000],
      ['2026-11-27', 13500000],
    ]);
    expect(avgCostAt(points, day('2026-10-15'))).toBe(13000000); // between transactions
    expect(avgCostAt(points, day('2026-10-25'))).toBeNull();
    expect(avgCostAt(points, day('2026-09-01'))).toBeNull(); // before anything
  });

  it('starts at the range start with the average already held before it', () => {
    // held 4 chi at avg 13M before the range; buy 1 at 18M -> 5 chi at 14M
    const buyFirst = avgCostSeries(
      [m('2026-10-10T03:00:00.000Z', 'BUY', '1.0000', '18000000', '14000000.00', '5.0000')],
      range,
    );
    expect(buyFirst[0]).toEqual({ t: range.min, avgPerChi: 13000000 });
    // sell first: the marker carries the average at the time of sale
    const sellFirst = avgCostSeries(
      [m('2026-10-10T03:00:00.000Z', 'SELL', '1.0000', '15000000', '12500000.00', '3.0000')],
      range,
    );
    expect(sellFirst[0]).toEqual({ t: range.min, avgPerChi: 12500000 });
  });
});

describe('PriceChart with your average cost', () => {
  const prices = [
    { t: '2026-10-01T03:00:00.000Z', buyPrice: '126000000', sellPrice: '131000000' },
    { t: '2026-10-15T03:00:00.000Z', buyPrice: '135000000', sellPrice: '140000000' },
  ];
  const markers = [
    m('2026-10-05T03:00:00.000Z', 'BUY', '2.0000', '12000000', '12000000.00', '2.0000'),
    m('2026-10-10T03:00:00.000Z', 'BUY', '2.0000', '14000000', '13000000.00', '4.0000'),
  ];

  it('adds a light, dashed, straight line of the average per luong', () => {
    renderWithIntl(<PriceChart points={prices} markers={markers} timeRange={range} />);
    type S = {
      id?: string;
      name: string;
      step?: string;
      color: string;
      lineStyle: { type: string };
      data: [number, number | null][];
    };
    const avg = (captured.option!.series as S[]).find((s) => s.id === 'avg-cost')!;
    expect(avg.name).toBe('Your average cost');
    expect(avg.step).toBeUndefined(); // straight from point to point
    expect(avg.color).toBe(CHART_COLORS.avgCostLight);
    expect(avg.lineStyle.type).toBe('dashed');
    expect(avg.data.map((d) => d[1])).toEqual([120000000, 130000000, 130000000]);
  });

  it('shows the average at the hovered time and compares market prices with it', () => {
    renderWithIntl(<PriceChart points={prices} markers={markers} timeRange={range} />);
    const tooltip = captured.option!.tooltip as { formatter: (p: unknown) => string };
    const hovered = day('2026-10-15');
    const text = tooltipText(
      tooltip.formatter([
        { seriesName: 'Sell', marker: '', axisValue: hovered, value: [hovered, 140000000], data: null },
        { seriesName: 'Buy', marker: '', axisValue: hovered, value: [hovered, 135000000], data: null },
        // the step line's nearest point could be another transaction; the tooltip ignores it
        {
          seriesId: 'avg-cost',
          seriesName: 'Your average cost',
          marker: '',
          axisValue: hovered,
          value: [day('2026-11-27'), 999],
          data: null,
        },
      ]),
    );
    expect(text).toContain('Your average cost: 130,000,000 VND');
    expect(text).toContain('Sell price vs your average: +10,000,000 VND (+7.69%)');
    expect(text).toContain('Buy price vs your average: +5,000,000 VND (+3.85%)');
  });

  it('has no average line on the home page (no transactions)', () => {
    renderWithIntl(<PriceChart points={prices} />);
    expect((captured.option!.series as { id?: string }[]).some((s) => s.id === 'avg-cost')).toBe(false);
  });
});

describe('diffVsAverage', () => {
  it('compares the transaction price with the average, with no percent when the average is 0', () => {
    expect(diffVsAverage({ pricePerChi: '14000000', avgCostPerChi: '12500000.00' })).toEqual({
      diff: 1500000,
      pct: 12,
    });
    expect(diffVsAverage({ pricePerChi: '1', avgCostPerChi: '0.00' }).pct).toBeNull();
  });
});
