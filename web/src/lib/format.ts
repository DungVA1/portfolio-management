import { TIME_ZONE } from '@/i18n/config';

type Numeric = string | number;

const INTL_LOCALE: Record<string, string> = { en: 'en-US', vi: 'vi-VN' };
const CURRENCY_SUFFIX: Record<string, string> = { en: 'VND', vi: 'đ' };

export function intlLocale(locale: string): string {
  return INTL_LOCALE[locale] ?? INTL_LOCALE.en!;
}

export function toNumber(value: Numeric): number {
  return typeof value === 'number' ? value : Number(value);
}

/** `1,234,567 VND` (en) or `1.234.567 đ` (vi). Rounded to whole VND. */
export function formatVnd(value: Numeric, locale: string): string {
  const n = Math.round(toNumber(value));
  const formatted = new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 0 }).format(
    Object.is(n, -0) ? 0 : n,
  );
  return `${formatted} ${CURRENCY_SUFFIX[locale] ?? CURRENCY_SUFFIX.en}`;
}

/** Signed VND amount for profit/loss: `+1,000 VND`, `-1,000 VND`. */
export function formatSignedVnd(value: Numeric, locale: string): string {
  const n = Math.round(toNumber(value));
  return n > 0 ? `+${formatVnd(n, locale)}` : formatVnd(n, locale);
}

/** Compact axis labels, e.g. `136M` / `136 Tr`. */
export function formatCompact(value: Numeric, locale: string): string {
  return new Intl.NumberFormat(intlLocale(locale), { notation: 'compact', maximumFractionDigits: 1 }).format(
    toNumber(value),
  );
}

/** Quantity with up to 4 decimals. */
export function formatQuantity(value: Numeric, locale: string): string {
  return new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 4 }).format(toNumber(value));
}

/** Percent string from the API (already in percent, e.g. "5.25") -> `+5.25%`. */
export function formatPercent(value: Numeric, locale: string): string {
  const n = toNumber(value);
  const formatted = new Intl.NumberFormat(intlLocale(locale), {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
  return `${n > 0 ? '+' : ''}${formatted}%`;
}

/** Date and time in Vietnam time. */
export function formatDateTime(iso: string | Date, locale: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), {
    timeZone: TIME_ZONE,
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(typeof iso === 'string' ? new Date(iso) : iso);
}

export function formatDate(iso: string | Date, locale: string): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { timeZone: TIME_ZONE, dateStyle: 'medium' }).format(
    typeof iso === 'string' ? new Date(iso) : iso,
  );
}

// Vietnam has used a fixed UTC+07:00 offset without daylight saving time since 1975.
const VN_OFFSET = '+07:00';
const VN_OFFSET_MS = 7 * 60 * 60 * 1000;

/** `YYYY-MM-DDTHH:mm` typed in Vietnam time -> UTC ISO string. Returns null when invalid. */
export function vnLocalToUtcIso(local: string): string | null {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(local)) return null;
  const date = new Date(`${local}:00${VN_OFFSET}`);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/** UTC ISO string -> `YYYY-MM-DDTHH:mm` in Vietnam time (for <input type="datetime-local">). */
export function utcIsoToVnLocal(iso: string | Date): string {
  const date = typeof iso === 'string' ? new Date(iso) : iso;
  return new Date(date.getTime() + VN_OFFSET_MS).toISOString().slice(0, 16);
}

/** Currency codes outside Intl's ISO format still have a readable fallback. */
export function formatMoney(value: Numeric, currency: string, locale: string): string {
  let digits = 2;
  try {
    digits =
      new Intl.NumberFormat(intlLocale(locale), { style: 'currency', currency }).resolvedOptions()
        .maximumFractionDigits ?? 2;
  } catch {
    /* Custom currency code. */
  }
  return `${new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: digits }).format(toNumber(value))} ${currency}`;
}

export function formatCoinQuantity(value: Numeric, locale: string): string {
  return new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 12 }).format(toNumber(value));
}
