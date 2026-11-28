import { Decimal } from 'decimal.js';

/** Isolated Decimal constructor for money and quantity math (PLAN.md section 8). */
export const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Dec = InstanceType<typeof D>;
export type DecimalLike = Dec | string | number | { toString(): string };

export const ZERO = new D(0);

export function dec(value: DecimalLike): Dec {
  return value instanceof D ? value : new D(value.toString());
}

/** Fixed-point string, half up, no exponent notation. */
export function toFixed(value: DecimalLike, decimals: number): string {
  const s = dec(value).toDecimalPlaces(decimals, D.ROUND_HALF_UP).toFixed(decimals);
  return s === `-${(0).toFixed(decimals)}` ? s.slice(1) : s; // avoid "-0"
}

export const money = (v: DecimalLike) => toFixed(v, 0); // VND
export const unitPrice = (v: DecimalLike) => toFixed(v, 2); // VND per chi (average cost)
export const quantity = (v: DecimalLike) => toFixed(v, 4); // chi / cay / gram
export const percent = (v: DecimalLike) => toFixed(v, 2);
