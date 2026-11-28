import { durationToMs } from './duration.js';

describe('durationToMs', () => {
  it('parses supported units', () => {
    expect(durationToMs('500ms')).toBe(500);
    expect(durationToMs('15m')).toBe(900_000);
    expect(durationToMs('1h')).toBe(3_600_000);
    expect(durationToMs('30d')).toBe(2_592_000_000);
  });
  it('rejects invalid input', () => {
    expect(() => durationToMs('15 minutes')).toThrow();
  });
});
