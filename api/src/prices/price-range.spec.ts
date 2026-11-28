import { downsampleDaily, granularityFor, rangeStart } from './price-range.js';

describe('price ranges', () => {
  const now = new Date('2026-11-28T03:00:00Z');

  it('computes range starts', () => {
    expect(rangeStart('7d', now)?.toISOString()).toBe('2026-11-21T03:00:00.000Z');
    expect(rangeStart('1y', now)?.toISOString()).toBe('2025-11-28T03:00:00.000Z');
    expect(rangeStart('all', now)).toBeNull();
  });

  it('downsamples only 1y and all', () => {
    expect(granularityFor('90d')).toBe('raw');
    expect(granularityFor('1y')).toBe('daily');
    expect(granularityFor('all')).toBe('daily');
  });

  it('keeps the last point of each Vietnam calendar day', () => {
    const pts = [
      '2026-11-26T16:30:00Z', // 23:30 VN on the 26th
      '2026-11-26T17:30:00Z', // 00:30 VN on the 27th
      '2026-11-27T09:37:00Z', // 16:37 VN on the 27th
      '2026-11-28T01:00:00Z', // 08:00 VN on the 28th
    ].map((t) => ({ t: new Date(t) }));
    const out = downsampleDaily(pts, (p) => p.t).map((p) => p.t.toISOString());
    expect(out).toEqual(['2026-11-26T16:30:00.000Z', '2026-11-27T09:37:00.000Z', '2026-11-28T01:00:00.000Z']);
  });
});
