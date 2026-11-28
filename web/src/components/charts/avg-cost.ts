import type { TimelineMarker } from '@/lib/api/types';
import type { SyncProps } from './chart-theme';

/** Average cost per chi from time `t` until the next point; null = nothing held (no line). */
export type AvgCostPoint = { t: number; avgPerChi: number | null; marker?: TimelineMarker };

/**
 * Weighted average cost over time from the transactions in range. The average only changes at a
 * transaction, so it is constant between points (draw it as steps). Adds a start point when gold was
 * already held before the first transaction in range, and an end point at the end of the range.
 */
export function avgCostSeries(markers: readonly TimelineMarker[], timeRange?: SyncProps['timeRange']): AvgCostPoint[] {
  const sorted = [...markers].sort((a, b) => Date.parse(a.t) - Date.parse(b.t));
  const first = sorted[0];
  if (!first) return [];

  // average after each transaction: a sell keeps the average, selling everything leaves nothing held
  const points: AvgCostPoint[] = sorted.map((m) => ({
    t: Date.parse(m.t),
    avgPerChi: Number(m.holdingChi) > 0 ? Number(m.avgCostPerChi) : null,
    marker: m,
  }));

  if (timeRange && timeRange.min < points[0]!.t) {
    const q = Number(first.quantityChi);
    const heldAfter = Number(first.holdingChi);
    const heldBefore = heldAfter + (first.type === 'BUY' ? -q : q);
    if (heldBefore > 1e-9) {
      // SELL: the marker carries the average at the time of sale (= before).
      // BUY: undo the buy from the new average.
      const before =
        first.type === 'SELL'
          ? Number(first.avgCostPerChi)
          : (Number(first.avgCostPerChi) * heldAfter - q * Number(first.pricePerChi)) / heldBefore;
      points.unshift({ t: timeRange.min, avgPerChi: before });
    }
  }
  const last = points.at(-1)!;
  if (timeRange && last.avgPerChi !== null && timeRange.max > last.t) {
    points.push({ t: timeRange.max, avgPerChi: last.avgPerChi });
  }
  return points;
}

/** Average cost per chi in effect at time `t` (the last point at or before t), or null. */
export function avgCostAt(points: readonly AvgCostPoint[], t: number): number | null {
  let value: number | null = null;
  for (const p of points) {
    if (p.t > t) break;
    value = p.avgPerChi;
  }
  return value;
}

/** Transaction price minus the average cost at that time (VND per chi), and the same in percent. */
export function diffVsAverage(m: Pick<TimelineMarker, 'pricePerChi' | 'avgCostPerChi'>): { diff: number; pct: number | null } {
  const price = Number(m.pricePerChi);
  const avg = Number(m.avgCostPerChi);
  return { diff: price - avg, pct: avg > 0 ? ((price - avg) / avg) * 100 : null };
}
