import { describe, expect, it } from 'vitest';
import { fromChi, priceInUnit, pricePerChi, toChi } from './units';

describe('units', () => {
  it('converts to chi', () => {
    expect(toChi(1, 'CAY')).toBe(10);
    expect(toChi(2.5, 'CHI')).toBe(2.5);
    expect(toChi(3.75, 'GRAM')).toBe(1);
    expect(toChi(7.5, 'GRAM')).toBe(2);
  });

  it('converts from chi', () => {
    expect(fromChi(15, 'CAY')).toBe(1.5);
    expect(fromChi(2, 'GRAM')).toBe(7.5);
  });

  it('converts prices', () => {
    expect(pricePerChi(136_000_000, 'CAY')).toBe(13_600_000);
    expect(pricePerChi(13_600_000, 'CHI')).toBe(13_600_000);
    expect(pricePerChi(3_626_667, 'GRAM')).toBeCloseTo(13_600_001.25, 2);
    expect(priceInUnit(13_600_000, 'CAY')).toBe(136_000_000);
  });

  it('avoids binary noise', () => {
    expect(toChi(0.1, 'CAY') + toChi(0.2, 'CAY')).toBe(3);
  });
});
