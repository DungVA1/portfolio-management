import { describe, expect, it, vi } from 'vitest';
import { joinChartGroup, type SyncableChart } from './chart-sync';

type Handler = (e: unknown) => void;

function fakeChart(pixelPerMs: number, zoom = { start: 0, end: 100 }) {
  const handlers = new Map<string, Handler[]>();
  const zrHandlers = new Map<string, Handler[]>();
  const add = (m: Map<string, Handler[]>) => (e: string, h: Handler) => m.set(e, [...(m.get(e) ?? []), h]);
  const remove = (m: Map<string, Handler[]>) => (e: string, h: Handler) =>
    m.set(
      e,
      (m.get(e) ?? []).filter((x) => x !== h),
    );
  const chart = {
    on: add(handlers),
    off: remove(handlers),
    dispatchAction: vi.fn(),
    convertToPixel: (_: unknown, value: number) => value * pixelPerMs,
    getHeight: () => 300,
    getOption: () => ({ dataZoom: [zoom] }),
    getZr: () => ({ on: add(zrHandlers), off: remove(zrHandlers) }),
    emit: (e: string, payload?: unknown) => (handlers.get(e) ?? []).forEach((h) => h(payload)),
    mouse: () => (zrHandlers.get('mousemove') ?? []).forEach((h) => h({})),
    out: () => (zrHandlers.get('globalout') ?? []).forEach((h) => h({})),
  };
  return chart as typeof chart & SyncableChart;
}

const pointer = (value: number) => ({ axesInfo: [{ axisDim: 'x', value }] });

describe('joinChartGroup', () => {
  it('moves the hover line on every other chart to the same TIME (not the same data index)', () => {
    const price = fakeChart(0.001);
    const holdings = fakeChart(0.002);
    joinChartGroup('g1', price);
    joinChartGroup('g1', holdings);

    price.mouse();
    price.emit('updateAxisPointer', pointer(100_000));
    expect(holdings.dispatchAction).toHaveBeenCalledWith({ type: 'showTip', x: 200, y: 150 });
    expect(price.dispatchAction).not.toHaveBeenCalled();
  });

  it('works in both directions and does not echo back from charts it updated', () => {
    const a = fakeChart(1);
    const b = fakeChart(1);
    joinChartGroup('g2', a);
    joinChartGroup('g2', b);
    b.mouse();
    b.emit('updateAxisPointer', pointer(42));
    expect(a.dispatchAction).toHaveBeenCalledWith({ type: 'showTip', x: 42, y: 150 });
    // `a` reacts to the showTip with its own pointer event; it is not the active chart, so no echo
    a.emit('updateAxisPointer', pointer(42));
    expect(b.dispatchAction).not.toHaveBeenCalled();
  });

  it('hides the tooltips and guide lines when the mouse leaves, and syncs zoom', () => {
    const a = fakeChart(1, { start: 20, end: 60 });
    const b = fakeChart(1);
    joinChartGroup('g3', a);
    joinChartGroup('g3', b);
    a.mouse();
    a.emit('datazoom');
    expect(b.dispatchAction).toHaveBeenCalledWith({ type: 'dataZoom', start: 20, end: 60 });
    a.out();
    for (const chart of [a, b]) {
      expect(chart.dispatchAction).toHaveBeenCalledWith({ type: 'updateAxisPointer', currTrigger: 'leave' });
      expect(chart.dispatchAction).toHaveBeenCalledWith({ type: 'hideTip' });
    }
  });

  it('stops syncing a chart after it leaves the group', () => {
    const a = fakeChart(1);
    const b = fakeChart(1);
    joinChartGroup('g4', a);
    const leave = joinChartGroup('g4', b);
    leave();
    a.mouse();
    a.emit('updateAxisPointer', pointer(1));
    expect(b.dispatchAction).not.toHaveBeenCalled();
  });
});
