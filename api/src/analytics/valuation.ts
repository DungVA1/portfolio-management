import { money, percent, quantity, unitPrice, type Dec } from '../common/decimal.js';
import { fromChi } from '../common/units.js';
import type { Position } from './cost-basis.js';

export type CurrentPrice = { buyPricePerChi: Dec; sellPricePerChi: Dec; sourceUpdatedAt: Date; stale: boolean };

export type Valuation = {
  quantity: { chi: string; cay: string; gram: string };
  averageCostPerChi: string;
  costBasis: string;
  realisedPnl: string;
  price: { buyPricePerChi: string; sellPricePerChi: string; sourceUpdatedAt: string; stale: boolean } | null;
  valueAtSellPrice: string | null;
  valueAtBuyPrice: string | null;
  spreadValue: string | null;
  unrealisedPnlAtSellPrice: string | null;
  unrealisedPnlAtBuyPrice: string | null;
  unrealisedPnlPctAtSellPrice: string | null;
  unrealisedPnlPctAtBuyPrice: string | null;
};

/** Raw (unrounded) valuation numbers, for summing across portfolios before rounding. */
export type RawValuation = {
  costBasis: Dec;
  realisedPnl: Dec;
  valueAtSellPrice: Dec | null;
  valueAtBuyPrice: Dec | null;
};

export function rawValuation(pos: Position, price: CurrentPrice | null): RawValuation {
  return {
    costBasis: pos.costBasis,
    realisedPnl: pos.realisedPnl,
    valueAtSellPrice: price ? pos.quantityChi.mul(price.sellPricePerChi) : null,
    valueAtBuyPrice: price ? pos.quantityChi.mul(price.buyPricePerChi) : null,
  };
}

const pct = (pnl: Dec, base: Dec) => (base.isZero() ? null : percent(pnl.div(base).mul(100)));

/** PLAN.md section 8 "Valuation". Value at the sell price is the primary value. */
export function valuePosition(pos: Position, price: CurrentPrice | null): Valuation {
  const raw = rawValuation(pos, price);
  const pnlSell = raw.valueAtSellPrice?.minus(pos.costBasis) ?? null;
  const pnlBuy = raw.valueAtBuyPrice?.minus(pos.costBasis) ?? null;
  return {
    quantity: {
      chi: quantity(pos.quantityChi),
      cay: quantity(fromChi(pos.quantityChi, 'CAY')),
      gram: quantity(fromChi(pos.quantityChi, 'GRAM')),
    },
    averageCostPerChi: unitPrice(pos.avgCostPerChi),
    costBasis: money(pos.costBasis),
    realisedPnl: money(pos.realisedPnl),
    price: price
      ? {
          buyPricePerChi: money(price.buyPricePerChi),
          sellPricePerChi: money(price.sellPricePerChi),
          sourceUpdatedAt: price.sourceUpdatedAt.toISOString(),
          stale: price.stale,
        }
      : null,
    valueAtSellPrice: raw.valueAtSellPrice ? money(raw.valueAtSellPrice) : null,
    valueAtBuyPrice: raw.valueAtBuyPrice ? money(raw.valueAtBuyPrice) : null,
    spreadValue: raw.valueAtSellPrice && raw.valueAtBuyPrice ? money(raw.valueAtSellPrice.minus(raw.valueAtBuyPrice)) : null,
    unrealisedPnlAtSellPrice: pnlSell ? money(pnlSell) : null,
    unrealisedPnlAtBuyPrice: pnlBuy ? money(pnlBuy) : null,
    unrealisedPnlPctAtSellPrice: pnlSell ? pct(pnlSell, pos.costBasis) : null,
    unrealisedPnlPctAtBuyPrice: pnlBuy ? pct(pnlBuy, pos.costBasis) : null,
  };
}
