import { dec } from '../common/decimal.js';
import { validatePricePoint } from './price-validation.js';

const point = (buy: number, sell: number, t = '2026-11-27T09:37:00Z') => ({
  productCode: 'SJC_1L',
  buyPrice: dec(buy),
  sellPrice: dec(sell),
  sourceUpdatedAt: new Date(t),
});
const now = new Date('2026-11-28T00:00:00Z');

describe('validatePricePoint', () => {
  it('accepts a normal price', () => {
    expect(validatePricePoint(point(129_500_000, 136_000_000), null, now)).toEqual([]);
  });
  it('rejects zero, inverted and out-of-bounds prices', () => {
    expect(validatePricePoint(point(0, 136_000_000), null, now)).toContain('price must be > 0');
    expect(validatePricePoint(point(136_000_000, 129_500_000), null, now)).toContain('sell price must be >= buy price');
    expect(validatePricePoint(point(12_950_000 / 1000, 13_600_000 / 1000), null, now).join()).toMatch(/sane bounds/);
  });
  it('rejects absurd jumps against the previous price', () => {
    const prev = { buyPrice: dec(129_500_000), sellPrice: dec(136_000_000) };
    expect(validatePricePoint(point(130_000_000, 137_000_000), prev, now)).toEqual([]);
    expect(validatePricePoint(point(129_500_000, 180_000_000), prev, now).join()).toMatch(/jumped/);
  });
  it('rejects timestamps in the future', () => {
    expect(validatePricePoint(point(1e8, 1.1e8, '2026-11-29T00:00:00Z'), null, now)).toContain('update time is in the future');
  });
});
