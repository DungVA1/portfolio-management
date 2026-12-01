import type { PriceRange } from '@/lib/api/types';

export const CHART_COLORS = {
  sell: '#b45309', // amber-700
  buy: '#0369a1', // sky-700
  buyMarker: '#047857', // emerald-700
  sellMarker: '#b91c1c', // red-700
  value: '#b45309',
  costBasis: '#57534e', // stone-600
  avgCostLight: '#a8a29e', // stone-400
  grid: '#e7e5e4',
};

export const BASE_GRID = { left: 8, right: 16, top: 36, bottom: 56, containLabel: true };

/**
 * Linked charts (same `group`) are stacked on one page and share a time axis, so their plot areas
 * must start at the same x. `containLabel` sizes the left margin from each chart's own y labels
 * ("13.6M" vs "1.5"), which shifts the dates; use one fixed left gutter instead. 64 px fits the
 * widest labels we draw: compact VND ("136.5M", "136,5 Tr") and chi with up to 4 decimals.
 */
export const LINKED_GRID = { left: 64, right: 16, top: 36, bottom: 56, containLabel: false };

export function gridFor(group?: string) {
  return group ? LINKED_GRID : BASE_GRID;
}

/**
 * Line series always draw every data point (even a single one), not only on hover.
 * `showAllSymbol: true` stops ECharts from thinning points on long ranges.
 */
export const LINE_POINTS = {
  showSymbol: true,
  showAllSymbol: true,
  symbol: 'circle',
  symbolSize: 6,
  emphasis: { scale: 1.6 },
} as const;

/** Vertical dashed guide line that follows the mouse on every time chart (tooltip trigger 'axis'). */
export const AXIS_POINTER = {
  type: 'line',
  snap: false,
  lineStyle: { type: 'dashed', width: 1, color: '#78716c' }, // stone-500
} as const;

export const EXTREME_COLORS = { high: '#15803d', low: '#b91c1c' }; // green-700, red-700

/** Props shared by charts that can be linked to each other (portfolio page). */
export type SyncProps = {
  /** Connect charts with the same group: one hover line and one zoom for all of them. */
  group?: string;
  /** Same time axis for every chart in the group (ms since epoch), so dates line up. */
  timeRange?: { min: number; max: number };
};

/**
 * Time x-axis. The guide line stays at the hovered time instead of jumping to the nearest data point;
 * ECharts only honours `snap` on the axis (not on tooltip.axisPointer).
 */
export function timeAxis(timeRange?: SyncProps['timeRange'], _group?: string) {
  return {
    type: 'time',
    axisLabel: { hideOverlap: true },
    ...(timeRange ? { min: timeRange.min, max: timeRange.max } : {}),
    axisPointer: { snap: false },
  };
}

/**
 * The guide line stays exactly where the mouse is (no snapping to the nearest point), so it matches
 * the popup rule "show point A until point B" and lines up across linked charts.
 */
export function axisPointerFor(_group?: string) {
  return AXIS_POINTER;
}

/** One time range covering every series of the linked charts (earliest to latest point). */
export function sharedTimeRange(...series: readonly (readonly { t: string }[])[]): SyncProps['timeRange'] {
  const times = series
    .flat()
    .map((p) => Date.parse(p.t))
    .filter(Number.isFinite);
  if (!times.length) return undefined;
  const min = Math.min(...times);
  const max = Math.max(...times);
  return min === max ? { min: min - 43_200_000, max: max + 43_200_000 } : { min, max }; // pad a single point by 12 h
}

/** Range controls select a complete window through now, regardless of how sparse the data is. */
export function selectedTimeRange(
  range: PriceRange,
  now: number,
  ...series: readonly (readonly { t: string }[])[]
) {
  const times = series
    .flat()
    .map((point) => Date.parse(point.t))
    .filter(Number.isFinite);
  const end = Math.max(now, ...times);
  if (range === 'all') {
    const first = times.length ? Math.min(...times) : end - 86_400_000;
    return { min: first < end ? first : end - 43_200_000, max: end };
  }
  const days = { '7d': 7, '30d': 30, '90d': 90, '1y': 365 };
  return { min: end - days[range] * 86_400_000, max: end };
}

/** Shared Gold chart controls and palette; extend these for new portfolio charts. */
export const CHART_LEGEND = { top: 0, type: 'scroll' } as const;
export const CHART_DATA_ZOOM = [
  { type: 'inside', filterMode: 'none' },
  { type: 'slider', filterMode: 'none', height: 18, bottom: 8 },
];
export const ASSET_LINE_COLORS = [
  CHART_COLORS.value,
  CHART_COLORS.buy,
  '#047857',
  '#7c3aed',
  '#be185d',
  '#0e7490',
];
