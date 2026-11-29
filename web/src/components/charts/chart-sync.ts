/**
 * Links charts on the same page by TIME, not by data index: hovering one chart shows the guide line
 * and tooltip at the same date on every chart in the group, and zooming one zooms the others.
 *
 * (echarts.connect maps the hovered data index from one chart to the others, which is wrong when the
 * charts have different data, e.g. hundreds of prices vs a few transactions.)
 */

type Handler = (event: unknown) => void;

/** The subset of the ECharts instance API used here (keeps the module testable). */
export type SyncableChart = {
  on(event: string, handler: Handler): void;
  off(event: string, handler: Handler): void;
  dispatchAction(action: Record<string, unknown>): void;
  convertToPixel(finder: { xAxisIndex: number }, value: number): number | number[];
  getHeight(): number;
  getOption(): unknown;
  containPixel?(finder: { gridIndex: number }, point: number[]): boolean;
  getZr(): { on(event: string, handler: Handler): void; off(event: string, handler: Handler): void };
};

type Group = { charts: Set<SyncableChart>; active: SyncableChart | symbol | null };
const groups = new Map<string, Group>();

type AxisPointerEvent = { axesInfo?: { axisDim: string; value: number }[] };
type ZoomOption = { dataZoom?: { start?: number; end?: number }[] };

function hideHover(chart: SyncableChart) {
  // hideTip only hides the popup; the axis pointer needs its own leave action.
  chart.dispatchAction({ type: 'updateAxisPointer', currTrigger: 'leave' });
  chart.dispatchAction({ type: 'hideTip' });
}

function clearHover(group: Group) {
  // Clear ownership before dispatching, so pointer updates cannot echo back.
  group.active = null;
  for (const chart of group.charts) hideHover(chart);
}

/** Focus linked time charts from a transaction row, without snapping to a nearby transaction. */
export function focusChartGroup(name: string, time: number, owner: symbol) {
  const group = groups.get(name);
  if (!group || !Number.isFinite(time)) return;
  group.active = owner;
  for (const chart of group.charts) {
    hideHover(chart);
    const y = chart.getHeight() / 2;
    const pixel = () => {
      const value = chart.convertToPixel({ xAxisIndex: 0 }, time);
      return Array.isArray(value) ? value[0] : value;
    };
    let x = pixel();
    if (typeof x !== 'number' || !Number.isFinite(x)) continue;
    if (chart.containPixel && !chart.containPixel({ gridIndex: 0 }, [x, y])) {
      // Reveal a transaction hidden by the user's zoom without changing the selected time range.
      chart.dispatchAction({ type: 'dataZoom', start: 0, end: 100 });
      x = pixel();
      if (typeof x !== 'number' || !Number.isFinite(x) || !chart.containPixel({ gridIndex: 0 }, [x, y]))
        continue;
    }
    chart.dispatchAction({
      type: 'updateAxisPointer',
      x,
      y,
      axesInfo: [{ axisDim: 'x', axisIndex: 0, value: time }],
    });
  }
}

/** A stale row leave/blur must not clear a chart that now owns the pointer. */
export function clearChartGroupFocus(name: string, owner: symbol) {
  const group = groups.get(name);
  if (group?.active === owner) clearHover(group);
}

export function joinChartGroup(name: string, chart: SyncableChart): () => void {
  const group = groups.get(name) ?? { charts: new Set<SyncableChart>(), active: null };
  groups.set(name, group);
  group.charts.add(chart);

  const others = () => [...group.charts].filter((c) => c !== chart);
  // only the chart under the mouse broadcasts, so charts updated by us do not echo back
  const onMouseMove: Handler = () => {
    group.active = chart;
  };
  const onOut: Handler = () => {
    if (group.active === chart) clearHover(group);
  };
  const onPointer: Handler = (event) => {
    if (group.active !== chart) return;
    const x = (event as AxisPointerEvent).axesInfo?.find((a) => a.axisDim === 'x');
    if (!x) {
      onOut(event);
      return;
    }
    for (const other of others()) {
      const px = other.convertToPixel({ xAxisIndex: 0 }, x.value);
      const left = Array.isArray(px) ? px[0] : px;
      if (typeof left !== 'number' || !Number.isFinite(left)) continue;
      other.dispatchAction({ type: 'showTip', x: left, y: other.getHeight() / 2 });
    }
  };
  const onZoom: Handler = () => {
    if (group.active !== chart) return;
    const zoom = (chart.getOption() as ZoomOption).dataZoom?.[0];
    if (zoom?.start === undefined || zoom.end === undefined) return;
    for (const other of others())
      other.dispatchAction({ type: 'dataZoom', start: zoom.start, end: zoom.end });
  };

  const zr = chart.getZr();
  zr.on('mousemove', onMouseMove);
  zr.on('mousedown', onMouseMove); // dragging the zoom slider
  zr.on('globalout', onOut);
  chart.on('updateAxisPointer', onPointer);
  chart.on('datazoom', onZoom);

  return () => {
    zr.off('mousemove', onMouseMove);
    zr.off('mousedown', onMouseMove);
    zr.off('globalout', onOut);
    chart.off('updateAxisPointer', onPointer);
    chart.off('datazoom', onZoom);
    onOut(undefined);
    group.charts.delete(chart);
    if (group.charts.size === 0) groups.delete(name);
  };
}
