import type { TimelineMarker } from '@/lib/api/types';
import type { SyncProps } from './chart-theme';

export type HoldingPoint = { t: number; holdingChi: number; marker?: TimelineMarker };

/**
 * Quantity held over time from the transactions in range. Adds a point at the start of the range when
 * gold was already held before the first transaction, and one at the end so the current amount shows.
 */
export function holdingSeries(markers: readonly TimelineMarker[], timeRange?: SyncProps['timeRange']): HoldingPoint[] {
  const sorted = [...markers].sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
  const points: HoldingPoint[] = sorted.map((m) => ({ t: Date.parse(m.t), holdingChi: Number(m.holdingChi), marker: m }));
  const first = sorted[0];
  const last = points.at(-1);
  if (!first || !last) return [];

  const q = Number(first.quantityChi);
  const before = Number(first.holdingChi) + (first.type === 'BUY' ? -q : q);
  if (timeRange && before > 1e-9 && timeRange.min < points[0]!.t) {
    points.unshift({ t: timeRange.min, holdingChi: Math.round(before * 1e4) / 1e4 });
  }
  if (timeRange && last.holdingChi > 0 && timeRange.max > last.t) {
    points.push({ t: timeRange.max, holdingChi: last.holdingChi });
  }
  return points;
}

/** Quantity held at time `t` (the last point at or before t; 0 before the first). */
export function holdingAt(points: readonly HoldingPoint[], t: number): number {
  let held = 0;
  for (const p of points) {
    if (p.t > t) break;
    held = p.holdingChi;
  }
  return held;
}
