import { describe, expect, it } from 'vitest';
import {
  formatDateTime,
  formatPercent,
  formatQuantity,
  formatSignedVnd,
  formatVnd,
  utcIsoToVnLocal,
  vnLocalToUtcIso,
} from './format';

describe('formatVnd', () => {
  it('formats per locale with the right suffix', () => {
    expect(formatVnd('1234567', 'en')).toBe('1,234,567 VND');
    expect(formatVnd(1234567, 'vi')).toBe('1.234.567 đ');
  });

  it('rounds to whole VND and handles negatives', () => {
    expect(formatVnd('1234.5', 'en')).toBe('1,235 VND');
    expect(formatVnd('-2500000', 'en')).toBe('-2,500,000 VND');
    expect(formatVnd('-0.2', 'en')).toBe('0 VND');
  });

  it('adds a plus sign for gains', () => {
    expect(formatSignedVnd('1000', 'en')).toBe('+1,000 VND');
    expect(formatSignedVnd('-1000', 'vi')).toBe('-1.000 đ');
    expect(formatSignedVnd('0', 'en')).toBe('0 VND');
  });
});

describe('other formatters', () => {
  it('formats quantities with up to 4 decimals', () => {
    expect(formatQuantity('2.50000', 'en')).toBe('2.5');
    expect(formatQuantity('1.23456', 'en')).toBe('1.2346');
    expect(formatQuantity('1234.5', 'vi')).toBe('1.234,5');
  });

  it('formats percents', () => {
    expect(formatPercent('5.25', 'en')).toBe('+5.25%');
    expect(formatPercent('-1.5', 'vi')).toBe('-1,50%');
  });

  it('displays times in Vietnam time', () => {
    // 09:37 UTC = 16:37 in Asia/Ho_Chi_Minh
    expect(formatDateTime('2026-11-27T09:37:00.000Z', 'en')).toContain('4:37');
    expect(formatDateTime('2026-11-27T09:37:00.000Z', 'vi')).toContain('16:37');
  });
});

describe('Vietnam local time conversion', () => {
  it('converts datetime-local input (Vietnam time) to UTC', () => {
    expect(vnLocalToUtcIso('2026-11-28T10:30')).toBe('2026-11-28T03:30:00.000Z');
    expect(vnLocalToUtcIso('2026-01-01T03:00')).toBe('2025-12-31T20:00:00.000Z');
  });

  it('rejects malformed values', () => {
    expect(vnLocalToUtcIso('')).toBeNull();
    expect(vnLocalToUtcIso('2026-13-45T99:99')).toBeNull();
    expect(vnLocalToUtcIso('28/11/2026 10:30')).toBeNull();
  });

  it('round-trips', () => {
    expect(utcIsoToVnLocal('2026-11-28T03:30:00.000Z')).toBe('2026-11-28T10:30');
    expect(vnLocalToUtcIso(utcIsoToVnLocal('2025-12-31T20:00:00.000Z'))).toBe('2025-12-31T20:00:00.000Z');
  });
});
