/** Vietnam has no DST: Asia/Ho_Chi_Minh is always UTC+07:00. */
export const VN_TZ = 'Asia/Ho_Chi_Minh';
const VN_OFFSET_MS = 7 * 3_600_000;

/** Calendar day key (yyyy-mm-dd) of an instant in Vietnam time. */
export function vnDayKey(date: Date): string {
  return new Date(date.getTime() + VN_OFFSET_MS).toISOString().slice(0, 10);
}

/** Build a UTC Date from a wall-clock time in Vietnam. Month is 1-based. */
export function fromVnWallClock(year: number, month: number, day: number, hour: number, minute: number): Date {
  return new Date(Date.UTC(year, month - 1, day, hour, minute) - VN_OFFSET_MS);
}

/** yyyy-mm-dd calendar day shifted by `days` (calendar math, no time zone involved). */
export function addDays(dayKey: string, days: number): string {
  const d = new Date(`${dayKey}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** All calendar days from `from` to `to`, inclusive, as yyyy-mm-dd. */
export function dayRange(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}
