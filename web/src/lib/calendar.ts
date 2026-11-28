/**
 * Calendar math on Vietnam wall-clock values ("YYYY-MM-DDTHH:mm"), independent of the browser's
 * time zone. Months are 1-based.
 */
export type LocalParts = { year: number; month: number; day: number; hour: number; minute: number };
export type CalendarDay = { year: number; month: number; day: number; inMonth: boolean };

const LOCAL = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const pad = (n: number) => String(n).padStart(2, '0');

export function parseLocal(value: string): LocalParts | null {
  const m = LOCAL.exec(value);
  if (!m) return null;
  const [year, month, day, hour, minute] = m.slice(1).map(Number) as [number, number, number, number, number];
  if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month) || hour > 23 || minute > 59) return null;
  return { year, month, day, hour, minute };
}

export function toLocal(p: LocalParts): string {
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addMonths(year: number, month: number, n: number): { year: number; month: number } {
  const index = year * 12 + (month - 1) + n;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** -1, 0 or 1 comparing calendar days only. */
export function compareDay(a: Pick<LocalParts, 'year' | 'month' | 'day'>, b: Pick<LocalParts, 'year' | 'month' | 'day'>): number {
  const ka = a.year * 10000 + a.month * 100 + a.day;
  const kb = b.year * 10000 + b.month * 100 + b.day;
  return Math.sign(ka - kb);
}

export function compareLocal(a: LocalParts, b: LocalParts): number {
  return compareDay(a, b) || Math.sign(a.hour * 60 + a.minute - (b.hour * 60 + b.minute));
}

/** Six Monday-first weeks covering the month, with leading/trailing days of the neighbour months. */
export function monthGrid(year: number, month: number): CalendarDay[][] {
  const firstWeekday = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7; // Monday = 0
  const start = Date.UTC(year, month - 1, 1 - firstWeekday);
  const weeks: CalendarDay[][] = [];
  for (let w = 0; w < 6; w++) {
    const week: CalendarDay[] = [];
    for (let d = 0; d < 7; d++) {
      const date = new Date(start + (w * 7 + d) * 86_400_000);
      const m = date.getUTCMonth() + 1;
      week.push({ year: date.getUTCFullYear(), month: m, day: date.getUTCDate(), inMonth: m === month });
    }
    weeks.push(week);
  }
  return weeks;
}
