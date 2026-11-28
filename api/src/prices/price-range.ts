import { vnDayKey } from '../common/timezone.js';

export const PRICE_RANGES = ['7d', '30d', '90d', '1y', 'all'] as const;
export type PriceRange = (typeof PRICE_RANGES)[number];
export type Granularity = 'raw' | 'daily';

const DAY_MS = 86_400_000;
const RANGE_DAYS: Record<Exclude<PriceRange, 'all'>, number> = { '7d': 7, '30d': 30, '90d': 90, '1y': 365 };

/** Start of the range, or null for "all". */
export function rangeStart(range: PriceRange, now: Date): Date | null {
  return range === 'all' ? null : new Date(now.getTime() - RANGE_DAYS[range] * DAY_MS);
}

export function granularityFor(range: PriceRange): Granularity {
  return range === '1y' || range === 'all' ? 'daily' : 'raw';
}

/** Keep the last point of each calendar day in Vietnam time. Input must be sorted ascending. */
export function downsampleDaily<T>(points: readonly T[], timeOf: (p: T) => Date): T[] {
  const out: T[] = [];
  let lastKey: string | null = null;
  for (const p of points) {
    const key = vnDayKey(timeOf(p));
    if (key === lastKey) out[out.length - 1] = p;
    else out.push(p);
    lastKey = key;
  }
  return out;
}
