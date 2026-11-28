// Integration check with real ECharts (SVG renderer in jsdom): linked charts show the guide line at
// the same TIME, even when the other chart has no data point there.
import * as echarts from 'echarts';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { axisPointerFor, timeAxis } from './chart-theme';
import { joinChartGroup, type SyncableChart } from './chart-sync';
import { hoveredTime, type PointerTime } from './point-at';

// jsdom has no canvas; ECharts only uses it for text measurement here
const err = vi.spyOn(console, 'error').mockImplementation(() => undefined);
afterAll(() => err.mockRestore());

const GROUP = 'real-sync';
const range = { min: Date.UTC(2026, 0, 1), max: Date.UTC(2026, 11, 31) };
let tooltipSeen: number[] = [];

function chart(data: [number, number][], onTooltip?: (axisValue: number) => void) {
  const el = document.createElement('div');
  document.body.appendChild(el);
  const c = echarts.init(el, undefined, { renderer: 'svg', width: 600, height: 300 });
  const pointer: PointerTime = { current: undefined };
  c.on('updateAxisPointer', (e: unknown) => {
    const x = (e as { axesInfo?: { axisDim: string; value: number }[] }).axesInfo?.find((i) => i.axisDim === 'x');
    if (x) pointer.current = x.value;
  });
  c.setOption({
    animation: false,
    tooltip: {
      trigger: 'axis',
      axisPointer: axisPointerFor(GROUP),
      // same as the app: the formatter uses the time recorded from updateAxisPointer
      formatter: (params: unknown) => {
        const v = hoveredTime(params, pointer);
        if (v !== undefined) onTooltip?.(v);
        return 'x';
      },
    },
    xAxis: timeAxis(range, GROUP),
    yAxis: { type: 'value' },
    series: [{ type: 'line', data }],
  });
  joinChartGroup(GROUP, c as unknown as SyncableChart);
  const seen: number[] = [];
  c.on('updateAxisPointer', (e: unknown) => {
    const v = (e as { axesInfo?: { value: number }[] }).axesInfo?.[0]?.value;
    if (v !== undefined) seen.push(v);
  });
  return { c, seen };
}

describe('linked charts with real ECharts', () => {
  it('hovering the price chart puts the holdings guide line at the same date', () => {
    const day = 86_400_000;
    const price = chart(Array.from({ length: 360 }, (_, i) => [range.min + i * day, 130 + (i % 7)] as [number, number]));
    const tooltipValues: number[] = [];
    const holdings = chart(
      [
        [Date.UTC(2026, 2, 1), 5],
        [Date.UTC(2026, 8, 1), 9],
      ],
      (v) => tooltipValues.push(v),
    );

    const target = Date.UTC(2026, 4, 15); // between the two holdings points
    const x = price.c.convertToPixel({ xAxisIndex: 0 }, target) as unknown as number;
    // the mouse is over the price chart
    (price.c.getZr() as unknown as { trigger(n: string, e: unknown): void }).trigger('mousemove', { offsetX: x, offsetY: 150 });
    price.c.dispatchAction({ type: 'showTip', x, y: 150 });

    tooltipSeen = tooltipValues;
    const last = holdings.seen.at(-1);
    expect(last).toBeDefined();
    expect(Math.abs(last! - target)).toBeLessThan(day); // not snapped to Mar 1 or Sep 1
  });

  it('the tooltip sees the exact hovered time (not the nearest point), which the charts use to pick point A', async () => {
    await new Promise((r) => setTimeout(r, 50)); // ECharts renders the tooltip asynchronously
    expect(tooltipSeen.length).toBeGreaterThan(0);
    expect(Math.abs(tooltipSeen.at(-1)! - Date.UTC(2026, 4, 15))).toBeLessThan(86_400_000);
  });
});
