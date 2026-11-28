import { dec, type Dec, type DecimalLike } from './decimal.js';

/** All unit conversion constants live here (PLAN.md section 5). */
export const CHI_PER_CAY = 10; // 1 cay = 1 luong = 10 chi
export const GRAM_PER_CHI = 3.75; // 1 chi = 3.75 g

export const UNITS = ['CHI', 'CAY', 'GRAM'] as const;
export type UnitCode = (typeof UNITS)[number];

/** Quantity in `unit` -> chi. Exact: multiplies or divides by 10 or 3.75 only. */
export function toChi(qty: DecimalLike, unit: UnitCode): Dec {
  const q = dec(qty);
  if (unit === 'CAY') return q.mul(CHI_PER_CAY);
  if (unit === 'GRAM') return q.div(GRAM_PER_CHI);
  return q;
}

/** Quantity in chi -> `unit`. */
export function fromChi(qtyChi: DecimalLike, unit: UnitCode): Dec {
  const q = dec(qtyChi);
  if (unit === 'CAY') return q.div(CHI_PER_CAY);
  if (unit === 'GRAM') return q.mul(GRAM_PER_CHI);
  return q;
}

/** Price per `unit` -> price per chi. */
export function pricePerChi(price: DecimalLike, unit: UnitCode): Dec {
  const p = dec(price);
  if (unit === 'CAY') return p.div(CHI_PER_CAY);
  if (unit === 'GRAM') return p.mul(GRAM_PER_CHI);
  return p;
}

/** Source prices are VND per luong (= cay). */
export function luongPriceToChi(pricePerLuong: DecimalLike): Dec {
  return dec(pricePerLuong).div(CHI_PER_CAY);
}
