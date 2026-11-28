'use client';

import { BarChart, LineChart, ScatterChart } from 'echarts/charts';
import { DataZoomComponent, GridComponent, LegendComponent, MarkPointComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import type { EChartsCoreOption } from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { useEffect, useRef } from 'react';
import { joinChartGroup, type SyncableChart } from './chart-sync';
import type { PointerTime } from './point-at';

// Tree-shaken registration: only what the app uses.
echarts.use([
  LineChart,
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
}: {
  option: EChartsCoreOption;
  height?: number;
  ariaLabel: string;
  group?: string;
  /** Receives the exact hovered time (ms) for tooltip formatters. */
  pointer?: PointerTime;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<echarts.ECharts | null>(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const chart = echarts.init(el, undefined, { renderer: 'canvas' });
    chartRef.current = chart;
    const onPointer = (e: unknown) => {
      const x = (e as { axesInfo?: { axisDim: string; value: number }[] }).axesInfo?.find((a) => a.axisDim === 'x');
      if (pointer && x) pointer.current = x.value;
    };
    chart.on('updateAxisPointer', onPointer);
    // link charts by time: same hover line/tooltip date and zoom across the group
    const leaveGroup = group ? joinChartGroup(group, chart as unknown as SyncableChart) : undefined;
    const observer = new ResizeObserver(() => chart.resize());
    observer.observe(el);
    return () => {
      observer.disconnect();
      leaveGroup?.();
      chart.off('updateAxisPointer', onPointer);
      chart.dispose();
      chartRef.current = null;
    };
  }, [group, pointer]);

  useEffect(() => {
    chartRef.current?.setOption(option, { notMerge: true });
  }, [option]);

  return <div ref={containerRef} role="img" aria-label={ariaLabel} className="w-full" style={{ height }} />;
}
