'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useEffect, useId, useRef, useState } from 'react';
import { addMonths, compareDay, compareLocal, monthGrid, parseLocal, toLocal, type LocalParts } from '@/lib/calendar';
import { intlLocale, utcIsoToVnLocal } from '@/lib/format';
import { Select } from './select';

type Props = {
  id: string;
  /** Vietnam wall-clock value "YYYY-MM-DDTHH:mm" (same format the form already uses). */
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  now?: () => Date;
  invalid?: boolean;
};

const pad = (n: number) => String(n).padStart(2, '0');
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = Array.from({ length: 60 }, (_, i) => i);

/** Format wall-clock parts without any time-zone shift (the parts are already Vietnam time). */
function formatParts(p: LocalParts, locale: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(intlLocale(locale), { ...options, timeZone: 'UTC' }).format(
    new Date(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute)),
  );
}

/**
 * Date and time picker styled like the other form fields: a large calendar (future days disabled) and
 * hour/minute selects. Works in Vietnam time regardless of the browser's time zone.
 */
export function DateTimePicker({ id, value, onChange, onBlur, now = () => new Date(), invalid }: Props) {
  const t = useTranslations('tx');
  const locale = useLocale();
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  const nowParts = parseLocal(utcIsoToVnLocal(now()))!;
  const selected = parseLocal(value);
  const [view, setView] = useState(() => ({ year: (selected ?? nowParts).year, month: (selected ?? nowParts).month }));

  // close on outside click and Escape
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  });

  function close() {
    setOpen(false);
    onBlur?.();
  }

  function toggle() {
    if (!open && selected) setView({ year: selected.year, month: selected.month });
    setOpen((o) => !o);
  }

  /** Never produce a future value: clamp to now. */
  function commit(p: LocalParts) {
    onChange(toLocal(compareLocal(p, nowParts) > 0 ? nowParts : p));
  }

  const base = selected ?? nowParts;
  const isCurrentMonth = view.year === nowParts.year && view.month === nowParts.month;
  const weekdays = monthGrid(2026, 6)[0]!.map((d) => formatParts({ ...d, hour: 0, minute: 0 }, locale, { weekday: 'short' })); // a Monday-first week
  const isToday = selected ? compareDay(selected, nowParts) === 0 : false;

  return (
    <div ref={rootRef} className="relative">
      <button
        id={id}
        type="button"
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        aria-invalid={invalid || undefined}
        className={`input flex min-h-11 items-center justify-between gap-2 text-left ${invalid ? 'border-red-600' : ''}`}
      >
        <span className={selected ? '' : 'text-stone-400'}>
          {selected ? formatParts(selected, locale, { dateStyle: 'medium', timeStyle: 'short' }) : t('pickDate')}
        </span>
        <CalendarIcon />
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label={t('pickDate')}
          className="absolute left-0 z-30 mt-2 w-full min-w-72 max-w-sm rounded-xl border border-stone-200 bg-white p-3 shadow-lg"
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-stone-600 hover:bg-stone-100"
              aria-label={t('prevMonth')}
              onClick={() => setView((v) => addMonths(v.year, v.month, -1))}
            >
              <Chevron dir="left" />
            </button>
            <div className="text-sm font-semibold text-stone-800" aria-live="polite">
              {formatParts({ year: view.year, month: view.month, day: 1, hour: 0, minute: 0 }, locale, { month: 'long', year: 'numeric' })}
            </div>
            <button
              type="button"
              className="flex h-10 w-10 items-center justify-center rounded-lg text-stone-600 hover:bg-stone-100 disabled:cursor-not-allowed disabled:opacity-30"
              aria-label={t('nextMonth')}
              disabled={isCurrentMonth}
              onClick={() => setView((v) => addMonths(v.year, v.month, 1))}
            >
              <Chevron dir="right" />
            </button>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-stone-500" aria-hidden="true">
            {weekdays.map((w) => (
              <div key={w} className="py-1">
                {w}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1" role="grid">
            {monthGrid(view.year, view.month)
              .flat()
              .map((d) => {
                const future = compareDay(d, nowParts) > 0;
                const isSelected = selected ? compareDay(d, selected) === 0 : false;
                const today = compareDay(d, nowParts) === 0;
                return (
                  <button
                    key={`${d.year}-${d.month}-${d.day}`}
                    type="button"
                    disabled={future}
                    aria-pressed={isSelected}
                    aria-label={formatParts({ ...d, hour: 0, minute: 0 }, locale, { dateStyle: 'full' })}
                    onClick={() => {
                      commit({ ...base, year: d.year, month: d.month, day: d.day });
                      if (!d.inMonth) setView({ year: d.year, month: d.month });
                    }}
                    className={[
                      'h-10 rounded-lg text-sm transition-colors',
                      isSelected
                        ? 'bg-amber-600 font-semibold text-white hover:bg-amber-700'
                        : d.inMonth
                          ? 'text-stone-800 hover:bg-amber-50'
                          : 'text-stone-400 hover:bg-stone-50',
                      today && !isSelected ? 'ring-1 ring-inset ring-amber-500' : '',
                      'disabled:cursor-not-allowed disabled:text-stone-300 disabled:hover:bg-transparent',
                    ].join(' ')}
                  >
                    {d.day}
                  </button>
                );
              })}
          </div>

          <div className="mt-3 flex items-end gap-2 border-t border-stone-100 pt-3">
            <div className="flex-1">
              <label htmlFor={`${id}-hour`} className="label">
                {t('hour')}
              </label>
              <Select id={`${id}-hour`} value={String(base.hour)} onChange={(e) => commit({ ...base, hour: Number(e.target.value) })}>
                {HOURS.map((h) => (
                  <option key={h} value={h} disabled={isToday && h > nowParts.hour}>
                    {pad(h)}
                  </option>
                ))}
              </Select>
            </div>
            <span className="pb-2 text-lg font-semibold text-stone-500">:</span>
            <div className="flex-1">
              <label htmlFor={`${id}-minute`} className="label">
                {t('minute')}
              </label>
              <Select id={`${id}-minute`} value={String(base.minute)} onChange={(e) => commit({ ...base, minute: Number(e.target.value) })}>
                {MINUTES.map((m) => (
                  <option key={m} value={m} disabled={isToday && base.hour === nowParts.hour && m > nowParts.minute}>
                    {pad(m)}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div className="mt-3 flex justify-between gap-2">
            <button
              type="button"
              className="btn-secondary"
              onClick={() => {
                commit(nowParts);
                setView({ year: nowParts.year, month: nowParts.month });
              }}
            >
              {t('now')}
            </button>
            <button type="button" className="btn-primary" onClick={close}>
              {t('done')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function CalendarIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5 shrink-0 text-stone-500">
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M16 3v4M8 3v4M3 10h18" />
    </svg>
  );
}

function Chevron({ dir }: { dir: 'left' | 'right' }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="h-5 w-5">
      <path d={dir === 'left' ? 'm12.5 5-5 5 5 5' : 'm7.5 5 5 5-5 5'} />
    </svg>
  );
}
