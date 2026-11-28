/** Gold units (PLAN.md section 5): 1 cay (= luong) = 10 chi, 1 chi = 3.75 g. Display-only math. */
export type Unit = 'CHI' | 'CAY' | 'GRAM';
export const UNITS: readonly Unit[] = ['CHI', 'CAY', 'GRAM'];

export const CHI_PER_CAY = 10;
export const GRAMS_PER_CHI = 3.75;

const CHI_PER_UNIT: Record<Unit, number> = {
  CHI: 1,
  CAY: CHI_PER_CAY,
  GRAM: 1 / GRAMS_PER_CHI,
};

/** Round to a number of decimals without binary noise (e.g. 0.1 + 0.2). */
export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function toChi(quantity: number, unit: Unit): number {
  return roundTo(quantity * CHI_PER_UNIT[unit], 8);
}

export function fromChi(quantityChi: number, unit: Unit): number {
  return roundTo(quantityChi / CHI_PER_UNIT[unit], 8);
}

/** Price per `unit` -> price per chi. */
export function pricePerChi(price: number, unit: Unit): number {
  return roundTo(price / CHI_PER_UNIT[unit], 8);
}

/** Price per chi -> price per `unit`. */
export function priceInUnit(pricePerChiValue: number, unit: Unit): number {
  return roundTo(pricePerChiValue * CHI_PER_UNIT[unit], 8);
}
