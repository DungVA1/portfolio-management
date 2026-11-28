/**
 * Tooltip rule for every chart: between point A and point B the popup shows A (the last point at or
 * before the hovered time), never the nearest point. Binary search; `items` must be sorted by time.
 */
export function lastAtOrBefore<T>(items: readonly T[], t: number, timeOf: (item: T) => number): T | undefined {
  let lo = 0;
  let hi = items.length - 1;
  let found: T | undefined;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const item = items[mid]!;
    if (timeOf(item) <= t) {
      found = item;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return found;
}

/** Latest guide-line position of one chart, written by EChart from the `updateAxisPointer` event. */
export type PointerTime = { current: number | undefined };

/**
 * Hovered time. ECharts gives tooltip formatters the NEAREST data point's time (`axisValue`), which
 * may be point B; the exact mouse time only arrives with `updateAxisPointer`, so prefer that.
 */
export function hoveredTime(params: unknown, pointer?: PointerTime): number | undefined {
  if (pointer?.current !== undefined) return pointer.current;
  const first = (Array.isArray(params) ? params[0] : params) as { axisValue?: number; value?: [number, unknown] } | undefined;
  return first?.axisValue ?? first?.value?.[0];
}

/** ECharts-style coloured dot for custom tooltip rows. */
export function dot(color: string): string {
  return `<span style="display:inline-block;margin-right:4px;border-radius:50%;width:10px;height:10px;background:${color}"></span>`;
}
