import { dec, type Dec, type DecimalLike, ZERO } from '../common/decimal.js';

export type TxSide = 'BUY' | 'SELL';

export type LedgerTx = {
  id: string;
  type: TxSide;
  quantityChi: DecimalLike;
  pricePerChi: DecimalLike;
  occurredAt: Date;
  createdAt?: Date;
};

export type Position = {
  quantityChi: Dec;
  avgCostPerChi: Dec;
  costBasis: Dec; // quantityChi * avgCostPerChi
  realisedPnl: Dec;
};

export class InsufficientQuantityError extends Error {
  constructor(
    readonly transactionId: string,
    readonly occurredAt: Date,
    readonly shortByChi: Dec,
  ) {
    super('Selling more than is held at that time');
  }
}

export const EMPTY_POSITION: Position = { quantityChi: ZERO, avgCostPerChi: ZERO, costBasis: ZERO, realisedPnl: ZERO };

/** Chronological order; ties broken by creation time, then id, so replays are deterministic. */
export function sortLedger<T extends LedgerTx>(txs: readonly T[]): T[] {
  return [...txs].sort(
    (a, b) =>
      a.occurredAt.getTime() - b.occurredAt.getTime() ||
      (a.createdAt?.getTime() ?? 0) - (b.createdAt?.getTime() ?? 0) ||
      a.id.localeCompare(b.id),
  );
}

/** Apply one transaction to a position using the weighted-average method (PLAN.md section 8). */
export function applyTx(pos: Position, tx: LedgerTx): Position {
  const q = dec(tx.quantityChi);
  const p = dec(tx.pricePerChi);
  if (q.lte(0) || p.lte(0)) throw new RangeError('quantity and price must be positive');

  // Total cost is the state; the average is derived from it. Equivalent to the plan's
  // avg = (qty*avg + q*p) / (qty + q), but keeps the cost basis exact.
  if (tx.type === 'BUY') {
    const qty = pos.quantityChi.plus(q);
    const cost = pos.costBasis.plus(q.mul(p));
    return { quantityChi: qty, avgCostPerChi: cost.div(qty), costBasis: cost, realisedPnl: pos.realisedPnl };
  }

  if (q.gt(pos.quantityChi)) {
    throw new InsufficientQuantityError(tx.id, tx.occurredAt, q.minus(pos.quantityChi));
  }
  // SELL: average unchanged; realised += q * (p - avg)
  const qty = pos.quantityChi.minus(q);
  const soldCost = qty.isZero() ? pos.costBasis : q.mul(pos.costBasis).div(pos.quantityChi);
  const realised = pos.realisedPnl.plus(q.mul(p).minus(soldCost));
  if (qty.isZero()) return { quantityChi: qty, avgCostPerChi: ZERO, costBasis: ZERO, realisedPnl: realised }; // reset
  return { quantityChi: qty, avgCostPerChi: pos.avgCostPerChi, costBasis: pos.costBasis.minus(soldCost), realisedPnl: realised };
}

export type ReplayStep<T extends LedgerTx> = { tx: T; position: Position };

/** Replay the whole history in time order. Throws InsufficientQuantityError if qty would go negative. */
export function replay<T extends LedgerTx>(txs: readonly T[]): { position: Position; steps: ReplayStep<T>[] } {
  let position = EMPTY_POSITION;
  const steps: ReplayStep<T>[] = [];
  for (const tx of sortLedger(txs)) {
    position = applyTx(position, tx);
    steps.push({ tx, position });
  }
  return { position, steps };
}
