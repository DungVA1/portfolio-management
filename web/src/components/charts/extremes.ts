/** Highest and lowest value of a series and when it happened (first occurrence wins). */
export type Extreme = { value: number; t: string };
export type Extremes = { high: Extreme; low: Extreme } | null;

export function extremes<T extends { t: string }>(points: readonly T[], valueOf: (p: T) => number): Extremes {
  let high: Extreme | null = null;
  let low: Extreme | null = null;
  for (const p of points) {
    const value = valueOf(p);
    if (!Number.isFinite(value)) continue;
    if (!high || value > high.value) high = { value, t: p.t };
    if (!low || value < low.value) low = { value, t: p.t };
  }
  return high && low ? { high, low } : null;
}
