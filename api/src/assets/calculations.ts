import { dec, toFixed, ZERO, type Dec } from '../common/decimal.js';
import { validationFailed } from '../common/validation.js';
import type { BankDeposit, CryptoQuote, CryptoTrade } from '../generated/prisma/client.js';

export function invalid(path: string, message: string): never {
  throw validationFailed([{ path, message }]);
}
export const currencyScale = (currency: string): number => {
  try {
    return (
      new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits ??
      2
    );
  } catch {
    return 2;
  }
};

export function calendarDate(value: string, field: string): Date {
  const date = new Date(`${value}T00:00:00.000Z`);
  if (
    !Number.isFinite(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value ||
    value < '1990-01-01' ||
    value > '2200-12-31'
  )
    invalid(field, 'must be a real calendar date between 1990 and 2200');
  return date;
}

export function maturityDate(start: Date, value: number, unit: 'MONTHS' | 'DAYS'): Date {
  const end = new Date(start);
  if (unit === 'DAYS') end.setUTCDate(end.getUTCDate() + value);
  else {
    if (value > 1200) invalid('termValue', 'must be at most 1200 months');
    const day = end.getUTCDate();
    end.setUTCDate(1);
    end.setUTCMonth(end.getUTCMonth() + value);
    const last = new Date(Date.UTC(end.getUTCFullYear(), end.getUTCMonth() + 1, 0)).getUTCDate();
    end.setUTCDate(Math.min(day, last));
  }
  return end;
}

export function depositProjection(
  d: Pick<BankDeposit, 'principal' | 'annualRate' | 'currency' | 'depositDate' | 'maturityDate'>,
) {
  const days = Math.round((d.maturityDate.getTime() - d.depositDate.getTime()) / 86400000);
  const interest = dec(d.principal).mul(dec(d.annualRate)).div(100).mul(days).div(365);
  const scale = currencyScale(d.currency);
  return {
    projectedInterest: toFixed(interest, scale),
    maturityAmount: toFixed(dec(d.principal).plus(interest), scale),
  };
}

export function depositDto(d: BankDeposit) {
  return {
    id: d.id,
    label: d.label,
    bankCode: d.bankCode,
    bankName: d.bankName,
    currency: d.currency,
    termValue: d.termValue,
    termUnit: d.termUnit,
    principal: toFixed(d.principal, 4),
    annualRate: toFixed(d.annualRate, 4),
    depositDate: d.depositDate.toISOString().slice(0, 10),
    maturityDate: d.maturityDate.toISOString().slice(0, 10),
    ...depositProjection(d),
  };
}

export function tradeDto(t: CryptoTrade) {
  return {
    id: t.id,
    coinKey: t.coinKey,
    symbol: t.symbol,
    type: t.type,
    quantity: toFixed(t.quantity, 12),
    price: toFixed(t.price, 8),
    fee: toFixed(t.fee, 4),
    occurredAt: t.occurredAt.toISOString(),
  };
}
export function quoteDto(q: CryptoQuote) {
  return {
    id: q.id,
    coinKey: q.coinKey,
    price: toFixed(q.price, 8),
    observedAt: q.observedAt.toISOString(),
  };
}

type Trade = Pick<CryptoTrade, 'id' | 'type' | 'quantity' | 'price' | 'fee' | 'occurredAt' | 'createdAt'>;
/** Weighted-average ledger per coin. Fees are paid in VND. No coin conversions or float math. */
type CryptoPosition = { held: Dec; cost: Dec; realised: Dec; averageCost: Dec };
const emptyPosition = (): CryptoPosition => ({ held: ZERO, cost: ZERO, realised: ZERO, averageCost: ZERO });
const tradeOrder = (a: Trade, b: Trade) =>
  a.occurredAt.getTime() - b.occurredAt.getTime() ||
  a.createdAt.getTime() - b.createdAt.getTime() ||
  a.id.localeCompare(b.id);
function applyCrypto(position: CryptoPosition, t: Trade): CryptoPosition {
  let { held, cost, realised } = position;
  const q = dec(t.quantity),
    gross = q.mul(dec(t.price)),
    fee = dec(t.fee);
  if (t.type === 'BUY') {
    held = held.plus(q);
    cost = cost.plus(gross).plus(fee);
  } else {
    if (q.gt(held))
      invalid('quantity', `This change would sell more coins than held on ${t.occurredAt.toISOString()}`);
    const soldCost = q.eq(held) ? cost : cost.mul(q).div(held);
    held = held.minus(q);
    cost = cost.minus(soldCost);
    realised = realised.plus(gross).minus(fee).minus(soldCost);
  }
  return { held, cost, realised, averageCost: held.isZero() ? ZERO : cost.div(held) };
}
export function cryptoPosition(trades: readonly Trade[]) {
  return [...trades].sort(tradeOrder).reduce(applyCrypto, emptyPosition());
}

export function cryptoView(trades: CryptoTrade[], quotes: CryptoQuote[]) {
  const keys = [...new Set(trades.map((t) => t.coinKey))].sort();
  const now = Date.now();
  const coins = keys.map((coinKey) => {
    const own = trades.filter((t) => t.coinKey === coinKey);
    const p = cryptoPosition(own);
    const quote = quotes
      .filter((q) => q.coinKey === coinKey && q.observedAt.getTime() <= now)
      .sort((a, b) => b.observedAt.getTime() - a.observedAt.getTime())[0];
    const value = p.held.isZero() ? ZERO : quote ? p.held.mul(dec(quote.price)) : null;
    return {
      coinKey,
      symbol: own[0]!.symbol,
      quantity: toFixed(p.held, 12),
      costBasis: toFixed(p.cost, 0),
      averageCost: toFixed(p.averageCost, 8),
      quote: quote ? { price: toFixed(quote.price, 8) } : null,
      value: value === null ? null : toFixed(value, 0),
      unrealisedPnl: value === null ? null : toFixed(value.minus(p.cost), 0),
    };
  });
  // Historical values use only quotes actually recorded at/before that time. No backfilling from today's quote.
  const series = keys.map((coinKey) => {
    const ownTrades = trades.filter((t) => t.coinKey === coinKey).sort(tradeOrder);
    const ownQuotes = quotes
      .filter((q) => q.coinKey === coinKey)
      .sort((a, b) => a.observedAt.getTime() - b.observedAt.getTime());
    const firstTrade = ownTrades[0]!.occurredAt.getTime();
    const times = [
      ...new Set([
        ...ownTrades.map((t) => t.occurredAt.getTime()),
        ...ownQuotes.map((q) => q.observedAt.getTime()),
        now,
      ]),
    ]
      .filter((t) => t >= firstTrade && t <= now)
      .sort((a, b) => a - b);
    let tradeIndex = 0,
      quoteIndex = 0,
      position = emptyPosition();
    let quote: CryptoQuote | undefined;
    return {
      coinKey,
      symbol: ownTrades[0]!.symbol,
      points: times.map((t) => {
        while (tradeIndex < ownTrades.length && ownTrades[tradeIndex]!.occurredAt.getTime() <= t)
          position = applyCrypto(position, ownTrades[tradeIndex++]!);
        while (quoteIndex < ownQuotes.length && ownQuotes[quoteIndex]!.observedAt.getTime() <= t)
          quote = ownQuotes[quoteIndex++];
        return {
          t: new Date(t).toISOString(),
          averageCost: position.held.isZero() ? null : toFixed(position.averageCost, 8),
          marketPrice: quote ? toFixed(quote.price, 8) : null,
          value: position.held.isZero()
            ? '0'
            : quote
              ? toFixed(position.held.mul(dec(quote.price)), 0)
              : null,
        };
      }),
    };
  });
  const missing = coins.some((c) => c.value === null);
  return {
    coins,
    series,
    totalValue: missing
      ? null
      : toFixed(
          coins.reduce((v, c) => v.plus(c.value ?? '0'), ZERO),
          0,
        ),
  };
}
