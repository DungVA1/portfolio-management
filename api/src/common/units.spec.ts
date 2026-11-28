import { quantity, toFixed } from './decimal.js';
import { fromChi, luongPriceToChi, pricePerChi, toChi } from './units.js';

describe('units', () => {
  it('converts cay and gram to chi', () => {
    expect(toChi(1, 'CAY').toString()).toBe('10');
    expect(toChi('2.5', 'CHI').toString()).toBe('2.5');
    expect(toChi('3.75', 'GRAM').toString()).toBe('1');
    expect(toChi('37.5', 'GRAM').toString()).toBe('10');
  });

  it('converts chi back to cay and gram', () => {
    expect(fromChi(15, 'CAY').toString()).toBe('1.5');
    expect(fromChi(2, 'GRAM').toString()).toBe('7.5');
  });

  it('normalises prices to VND per chi', () => {
    expect(pricePerChi('136000000', 'CAY').toString()).toBe('13600000');
    expect(pricePerChi('3626666.67', 'GRAM').toFixed(2)).toBe('13600000.01');
    expect(toChi('1', 'GRAM').toFixed(4)).toBe('0.2667');
    expect(luongPriceToChi('129500000').toString()).toBe('12950000');
  });

  it('round-trips without float error', () => {
    // 0.1 + 0.2 style errors must not appear
    expect(toChi('0.1', 'CAY').plus(toChi('0.2', 'CAY')).toString()).toBe('3');
    expect(quantity(fromChi(toChi('1', 'GRAM'), 'GRAM'))).toBe('1.0000');
  });

  it('rounds half up and never prints -0', () => {
    expect(toFixed('2.345', 2)).toBe('2.35');
    expect(toFixed('-2.345', 2)).toBe('-2.35');
    expect(toFixed('-0.0001', 2)).toBe('0.00');
  });
});
