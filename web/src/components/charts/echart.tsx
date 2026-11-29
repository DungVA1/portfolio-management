'use client';

import { BarChart, LineChart, PieChart, ScatterChart } from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkPointComponent,
  TooltipComponent,
} from 'echarts/components';
import * as echarts from 'echarts/core';
import type { EChartsCoreOption } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { useEffect, useRef } from 'react';
import { joinChartGroup, type SyncableChart } from './chart-sync';
import type { PointerTime } from './point-at';

// Tree-shaken registration: only what the app uses.
echarts.use([
  LineChart,
  PieChart,
  ScatterChart,
  BarChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  DataZoomComponent,
  MarkPointComponent,
  CanvasRenderer,
]);

export type { EChartsCoreOption };
export type ChartItemFocus = { seriesIndex: number; dataIndex: number };

/**
 * Minimal ECharts wrapper: init once, resize with the container, replace the option on change.
 * Charts with the same `group` are connected: hovering or zooming one moves the others too.
 */
export function EChart({
  option,
  height = 300,
  ariaLabel,
  group,
  pointer,
  itemFocus,
  onPointerEnter,
  onItemHover,
  preferHoveredPoint = false,
}: {
  option: EChartsCoreOption;
  height?: number;
  ariaLabel: string;
  group?: string;
  /** Receives the exact hovered time (ms) for tooltip formatters. */
  pointer?: PointerTime;
  /** A list row can emphasize its matching chart item. Null clears the row's emphasis. */
  itemFocus?: ChartItemFocus | null;
  onPointerEnter?: () => void;
  onItemHover?: (dataIndex: number | null, seriesIndex?: number) => void;
  /** A directly hovered dot supplies its own timestamp instead of the axis's nearest datum. */
  preferHoveredPoint?: boolean;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);
  const externalItemFocus = useRef(false);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const chart = echarts.init(el, undefined, { renderer: 'canvas' });
    chartRef.current = chart;
    let hoveredPointTime: number | undefined;
    const onPointer = (e: unknown) => {
      const x = (e as { axesInfo?: { axisDim: string; value: number }[] }).axesInfo?.find(
        (a) => a.axisDim === 'x',
      );
      if (pointer) pointer.current = x ? (hoveredPointTime ?? x.value) : undefined;
    };
    chart.on('updateAxisPointer', onPointer);
    const onPointOver = (event: unknown) => {
      const item = event as { componentType?: string; value?: unknown };
      if (item.componentType !== 'series' || !Array.isArray(item.value)) return;
      const time = item.value[0] as unknown;
      if (typeof time !== 'number' || !Number.isFinite(time)) return;
      hoveredPointTime = time;
      if (pointer) pointer.current = time;
    };
    const onPointOut = () => {
      hoveredPointTime = undefined;
      if (pointer) pointer.current = undefined;
    };
    if (preferHoveredPoint) {
      chart.on('mouseover', onPointOver);
      chart.on('mouseout', onPointOut);
      chart.on('globalout', onPointOut);
    }
    const takePointerOwnership = () => {
      if (!externalItemFocus.current) return;
      externalItemFocus.current = false;
      chart.dispatchAction({ type: 'downplay' });
      chart.dispatchAction({ type: 'hideTip' });
    };
    // Clear the list's emphasis before ECharts handles the slice under the pointer.
    el.addEventListener('pointerenter', takePointerOwnership);
    // link charts by time: same hover line/tooltip date and zoom across the group
    const leaveGroup = group ? joinChartGroup(group, chart as unknown as SyncableChart) : undefined;
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(el);
    return () => {
      observer.disconnect();
      leaveGroup?.();
      chart.off('updateAxisPointer', onPointer);
      if (preferHoveredPoint) {
        chart.off('mouseover', onPointOver);
        chart.off('mouseout', onPointOut);
        chart.off('globalout', onPointOut);
      }
      el.removeEventListener('pointerenter', takePointerOwnership);
      chart.dispose();
      chartRef.current = null;
    };
  }, [group, pointer, preferHoveredPoint]);

  useEffect(() => {
    chartRef.current?.setOption(option, { notMerge: true });
  }, [option]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || itemFocus === undefined) return;
    if (!itemFocus && !externalItemFocus.current) return;
    chart.dispatchAction({ type: 'downplay' });
    chart.dispatchAction({ type: 'hideTip' });
    externalItemFocus.current = itemFocus != null;
    if (itemFocus) {
      chart.dispatchAction({ type: 'highlight', ...itemFocus });
      chart.dispatchAction({ type: 'showTip', ...itemFocus });
    }
  }, [itemFocus, option]);

  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !onItemHover) return;
    const over = (event: unknown) => {
      const item = event as { componentType?: string; dataIndex?: number; seriesIndex?: number };
      if (item.componentType === 'series' && typeof item.dataIndex === 'number')
        onItemHover(item.dataIndex, item.seriesIndex);
    };
    const out = () => onItemHover(null);
    chart.on('mouseover', over);
    chart.on('mouseout', out);
    chart.on('globalout', out);
    return () => {
      chart.off('mouseover', over);
      chart.off('mouseout', out);
      chart.off('globalout', out);
    };
  }, [onItemHover, group, pointer]);

  return (
    <div
      ref={containerRef}
      role="img"
      aria-label={ariaLabel}
      className="w-full min-w-0 max-w-full"
      style={{ height }}
      onPointerEnter={onPointerEnter}
    />
  );
}
