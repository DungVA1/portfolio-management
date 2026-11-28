import { describe, expect, it } from 'vitest';
import { addMonths, compareLocal, daysInMonth, monthGrid, parseLocal, toLocal } from './calendar';

describe('calendar helpers', () => {
  it('parses and formats Vietnam wall-clock values', () => {
    expect(parseLocal('2026-11-28T09:05')).toEqual({ year: 2026, month: 11, day: 28, hour: 9, minute: 5 });
    expect(toLocal({ year: 2026, month: 2, day: 3, hour: 7, minute: 0 })).toBe('2026-02-03T07:00');
    expect(parseLocal('2026-02-30T10:00')).toBeNull();
    expect(parseLocal('2026-11-28 10:00')).toBeNull();
  });

  it('handles month lengths, leap years and year boundaries', () => {
    expect(daysInMonth(2026, 2)).toBe(28);
    expect(daysInMonth(2028, 2)).toBe(29);
    expect(addMonths(2026, 12, 1)).toEqual({ year: 2027, month: 1 });
    expect(addMonths(2026, 1, -1)).toEqual({ year: 2025, month: 12 });
  });

  it('builds a Monday-first grid', () => {
    const grid = monthGrid(2026, 11); // 1 Nov 2026 is a Sunday
    expect(grid).toHaveLength(6);
    expect(grid[0]![0]).toEqual({ year: 2026, month: 10, day: 26, inMonth: false });
    expect(grid[0]![6]).toEqual({ year: 2026, month: 11, day: 1, inMonth: true });
    expect(grid.flat().filter((d) => d.inMonth)).toHaveLength(30);
  });

  it('compares date-times', () => {
    const a = parseLocal('2026-11-28T10:30')!;
    expect(compareLocal(a, parseLocal('2026-11-28T10:31')!)).toBe(-1);
    expect(compareLocal(a, parseLocal('2026-11-27T23:59')!)).toBe(1);
    expect(compareLocal(a, a)).toBe(0);
  });
});
