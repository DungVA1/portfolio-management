import { dec, money, quantity, unitPrice, type Dec } from '../common/decimal.js';
import { luongPriceToChi } from '../common/units.js';
import { downsampleDaily, type Granularity } from '../prices/price-range.js';
import { applyTx, EMPTY_POSITION, sortLedger, type LedgerTx, type Position } from './cost-basis.js';

/** Price point as stored: VND per luong. */
export type PricePointLuong = { t: Date; buyPrice: Dec | string; sellPrice: Dec | string };

export type TimelinePoint = {
  t: string;
  quantityChi: string;
  sellPricePerChi: string;
  buyPricePerChi: string;
  value: string;
  costBasis: string;
};

export type TimelineMarker = {
  transactionId: string;
  t: string;
  type: 'BUY' | 'SELL';
  quantityChi: string;
  pricePerChi: string;
  /**
   * Weighted average cost per chi at the time of the transaction: after a BUY (the new average),
   * before a SELL (a sell does not change the average; selling everything resets it to 0 afterwards).
   */
  avgCostPerChi: string;
  /** Quantity held (chi) right after this transaction. */
  holdingChi: string;
};

/**
 * Portfolio value over time (PLAN.md section 8 "Timeline"): at each price point and each transaction
 * inside the range, value = quantity held at t * sell price at t (latest price at or before t).
 *
 * @param prices all price points needed, sorted ascending. Include the last point before `from` so the
 *               first in-range transaction can be valued.
 * @param from   range start (null = all history)
 */
export function buildTimeline(
  txs: readonly LedgerTx[],
  prices: readonly PricePointLuong[],
  from: Date | null,
  granularity: Granularity,
): { points: TimelinePoint[]; markers: TimelineMarker[] } {
  const ledger = sortLedger(txs);
  const inRange = (t: Date) => from === null || t.getTime() >= from.getTime();

  const times = new Set<number>();
  for (const p of prices) if (inRange(p.t)) times.add(p.t.getTime());
  for (const tx of ledger) if (inRange(tx.occurredAt)) times.add(tx.occurredAt.getTime());
  const sortedTimes = [...times].sort((a, b) => a - b);

  const raw: { t: Date; point: TimelinePoint }[] = [];
  let pos: Position = EMPTY_POSITION;
  let txIdx = 0;
  let priceIdx = -1;
  for (const time of sortedTimes) {
    while (txIdx < ledger.length && ledger[txIdx]!.occurredAt.getTime() <= time) pos = applyTx(pos, ledger[txIdx++]!);
    while (priceIdx + 1 < prices.length && prices[priceIdx + 1]!.t.getTime() <= time) priceIdx++;
    const price = priceIdx >= 0 ? prices[priceIdx]! : null;
    if (!price) continue; // cannot value before the first known price
    const sell = luongPriceToChi(dec(price.sellPrice));
    const buy = luongPriceToChi(dec(price.buyPrice));
    raw.push({
      t: new Date(time),
      point: {
        t: new Date(time).toISOString(),
        quantityChi: quantity(pos.quantityChi),
        sellPricePerChi: money(sell),
        buyPricePerChi: money(buy),
        value: money(pos.quantityChi.mul(sell)),
        costBasis: money(pos.costBasis),
      },
    });
  }

  const points = (granularity === 'daily' ? downsampleDaily(raw, (r) => r.t) : raw).map((r) => r.point);
  return { points, markers: buildMarkers(ledger, from) };
}

/** Replay all prior trades so in-range markers retain their correct cost and holdings. */
export function buildMarkers(txs: readonly LedgerTx[], from: Date | null): TimelineMarker[] {
  const ledger = sortLedger(txs);
  const avgAtTx = new Map<string, Dec>();
  const holdingAfterTx = new Map<string, Dec>();
  let replayPos: Position = EMPTY_POSITION;
  for (const tx of ledger) {
    const after = applyTx(replayPos, tx);
    avgAtTx.set(tx.id, tx.type === 'BUY' ? after.avgCostPerChi : replayPos.avgCostPerChi);
    holdingAfterTx.set(tx.id, after.quantityChi);
    replayPos = after;
  }
  return ledger
    .filter((tx) => from === null || tx.occurredAt >= from)
    .map((tx) => ({
      transactionId: tx.id,
      t: tx.occurredAt.toISOString(),
      type: tx.type,
      quantityChi: quantity(tx.quantityChi),
      pricePerChi: money(tx.pricePerChi),
      avgCostPerChi: unitPrice(avgAtTx.get(tx.id)!),
      holdingChi: quantity(holdingAfterTx.get(tx.id)!),
    }));
}
