import { vnDayKey } from '../common/timezone.js';
import type { PricePoint } from './adapters/price-source.adapter.js';
import { validatePricePoint, type PreviousPrice } from './price-validation.js';

export type BackfillPlan = {
  accepted: PricePoint[];
  skipped: { day: string; reason: string }[];
  rejected: { day: string; problems: string[] }[];
};

/**
 * Decide which history points to store. Days that already have collected prices are kept as they
 * are (collected prices have real timestamps). Each point is validated against the previous one,
 * so an absurd jump between consecutive days is rejected (PLAN.md section 7).
 */
export function planBackfill(points: readonly PricePoint[], collectedDays: ReadonlySet<string>, previous: PreviousPrice, now = new Date()): BackfillPlan {
  const plan: BackfillPlan = { accepted: [], skipped: [], rejected: [] };
  let prev = previous;
  for (const p of [...points].sort((a, b) => a.sourceUpdatedAt.getTime() - b.sourceUpdatedAt.getTime())) {
    const day = vnDayKey(p.sourceUpdatedAt);
    if (collectedDays.has(day)) {
      plan.skipped.push({ day, reason: 'already has collected prices' });
      continue;
    }
    const problems = validatePricePoint(p, prev, now);
    if (problems.length) {
      plan.rejected.push({ day, problems });
      continue;
    }
    plan.accepted.push(p);
    prev = p;
  }
  return plan;
}
