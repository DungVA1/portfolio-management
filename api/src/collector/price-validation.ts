import type { PricePoint } from './adapters/price-source.adapter.js';

// VND per luong. Generous bounds that still catch unit mistakes (x10 / x1000 errors).
export const MIN_PRICE_PER_LUONG = 10_000_000;
export const MAX_PRICE_PER_LUONG = 2_000_000_000;
/** Reject a change of more than this fraction versus the last stored price ("absurd jump"). */
export const MAX_JUMP = 0.2;
const MAX_CLOCK_SKEW_MS = 10 * 60_000;

export type PreviousPrice = { buyPrice: { toString(): string }; sellPrice: { toString(): string } } | null;

/** Returns a list of problems; empty means the point is acceptable (PLAN.md section 7). */
export function validatePricePoint(p: PricePoint, previous: PreviousPrice, now = new Date()): string[] {
  const problems: string[] = [];
  if (!p.buyPrice.gt(0) || !p.sellPrice.gt(0)) problems.push('price must be > 0');
  if (p.sellPrice.lt(p.buyPrice)) problems.push('sell price must be >= buy price');
  for (const [name, v] of [['buy', p.buyPrice], ['sell', p.sellPrice]] as const) {
    if (v.lt(MIN_PRICE_PER_LUONG) || v.gt(MAX_PRICE_PER_LUONG)) problems.push(`${name} price outside sane bounds`);
  }
  if (p.sourceUpdatedAt.getTime() > now.getTime() + MAX_CLOCK_SKEW_MS) problems.push('update time is in the future');
  if (previous) {
    for (const [name, v, prev] of [
      ['buy', p.buyPrice, previous.buyPrice],
      ['sell', p.sellPrice, previous.sellPrice],
    ] as const) {
      const prevNum = Number(prev.toString());
      if (prevNum > 0 && Math.abs(v.toNumber() - prevNum) / prevNum > MAX_JUMP) {
        problems.push(`${name} price jumped more than ${MAX_JUMP * 100}% since the last stored price`);
      }
    }
  }
  return problems;
}
