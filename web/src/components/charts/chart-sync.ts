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
  getZr(): { on(event: string, handler: Handler): void; off(event: string, handler: Handler): void };
};

type Group = { charts: Set<SyncableChart>; active: SyncableChart | null };
const groups = new Map<string, Group>();

type AxisPointerEvent = { axesInfo?: { axisDim: string; value: number }[] };
type ZoomOption = { dataZoom?: { start?: number; end?: number }[] };

export function joinChartGroup(name: string, chart: SyncableChart): () => void {
  const group = groups.get(name) ?? { charts: new Set<SyncableChart>(), active: null };
  groups.set(name, group);
  group.charts.add(chart);

  const others = () => [...group.charts].filter((c) => c !== chart);
  // only the chart under the mouse broadcasts, so charts updated by us do not echo back
  const onMouseMove: Handler = () => {
    group.active = chart;
  };
  const onPointer: Handler = (event) => {
    if (group.active !== chart) return;
    const x = (event as AxisPointerEvent).axesInfo?.find((a) => a.axisDim === 'x');
    if (!x) return;
    for (const other of others()) {
      const px = other.convertToPixel({ xAxisIndex: 0 }, x.value);
      const left = Array.isArray(px) ? px[0] : px;
      if (typeof left !== 'number' || !Number.isFinite(left)) continue;
      other.dispatchAction({ type: 'showTip', x: left, y: other.getHeight() / 2 });
    }
  };
  const onOut: Handler = () => {
    if (group.active !== chart) return;
    group.active = null;
    for (const other of others()) other.dispatchAction({ type: 'hideTip' });
  };
  const onZoom: Handler = () => {
    if (group.active !== chart) return;
    const zoom = (chart.getOption() as ZoomOption).dataZoom?.[0];
    if (zoom?.start === undefined || zoom.end === undefined) return;
    for (const other of others()) other.dispatchAction({ type: 'dataZoom', start: zoom.start, end: zoom.end });
  };

  const zr = chart.getZr();
  zr.on('mousemove', onMouseMove);
  zr.on('mousedown', onMouseMove); // dragging the zoom slider
  chart.on('updateAxisPointer', onPointer);
  chart.on('globalout', onOut);
  chart.on('datazoom', onZoom);

  return () => {
    zr.off('mousemove', onMouseMove);
    zr.off('mousedown', onMouseMove);
    chart.off('updateAxisPointer', onPointer);
    chart.off('globalout', onOut);
    chart.off('datazoom', onZoom);
    group.charts.delete(chart);
    if (group.active === chart) group.active = null;
    if (group.charts.size === 0) groups.delete(name);
  };
}
