'use client';

import { TextInput } from './ui';

import { useLocale } from 'next-intl';
import { useLayoutEffect, useRef, useState, type ComponentPropsWithoutRef, type Ref } from 'react';
import { intlLocale } from '@/lib/format';

export type Separators = { group: string; decimal: string };

/** Thousands and decimal separators of the UI language: en "1,234.5", vi "1.234,5". */
export function separatorsFor(locale: string): Separators {
  const parts = new Intl.NumberFormat(intlLocale(locale)).formatToParts(12345.6);
  return {
    group: parts.find((p) => p.type === 'group')?.value ?? ',',
    decimal: parts.find((p) => p.type === 'decimal')?.value ?? '.',
  };
}

const CANONICAL = /^\d*(\.\d*)?$/;

/** What the user typed -> plain decimal string ("." for decimals, no grouping), e.g. "130.000.000,5" (vi) -> "130000000.5". */
export function parseDecimalInput(text: string, { group, decimal }: Separators): string {
  return text.replace(/[\s_]/g, '').split(group).join('').split(decimal).join('.');
}

/** Plain decimal string -> text with thousands separators. Keeps a trailing separator or zeros while typing ("12.", "1.50"). */
export function formatDecimalInput(value: string, { group, decimal }: Separators): string {
  if (!CANONICAL.test(value)) return value;
  const [int = '', frac] = value.split('.');
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, group);
  return frac === undefined ? grouped : `${grouped}${decimal}${frac}`;
}

/** Remove storage padding using strings so quantities never pass through floating-point numbers. */
function storedDecimalDisplay(value: string): string {
  return /^\d+\.\d+$/.test(value) ? value.replace(/0+$/, '').replace(/\.$/, '') : value;
}

/** Characters that carry meaning (digits and the decimal separator): used to keep the caret in place. */
const isSignificant = (ch: string, seps: Separators) => /\d/.test(ch) || ch === seps.decimal;

function caretAfterSignificant(text: string, count: number, seps: Separators): number {
  if (count <= 0) return 0;
  let seen = 0;
  for (let i = 0; i < text.length; i++) {
    if (isSignificant(text[i]!, seps) && ++seen === count) return i + 1;
  }
  return text.length;
}

type Props = Omit<ComponentPropsWithoutRef<'input'>, 'value' | 'onChange' | 'type' | 'inputMode'> & {
  /** Plain decimal string, as stored in the form and sent to the API. */
  value: string;
  onChange: (value: string) => void;
  ref?: Ref<HTMLInputElement>;
};

/**
 * Text input for quantities and prices that shows thousands separators while typing
 * ("130000000" is displayed as "130,000,000" in English, "130.000.000" in Vietnamese).
 * The form only ever sees the plain value; invalid text is passed through so validation can flag it.
 */
export function DecimalInput({ value, onChange, ref, ...inputProps }: Props) {
  const locale = useLocale();
  const seps = separatorsFor(locale);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const pendingCaret = useRef<number | null>(null);

  // Text shown in the box. Re-derived when the value is changed from outside (market price, reset)
  // or the language changes; kept as typed when it already means the same value.
  const [text, setText] = useState(() => formatDecimalInput(storedDecimalDisplay(value), seps));
  const [shown, setShown] = useState({ value, locale });
  if (shown.value !== value || shown.locale !== locale) {
    setShown({ value, locale });
    setText(
      shown.locale === locale && parseDecimalInput(text, seps) === value
        ? text
        : formatDecimalInput(storedDecimalDisplay(value), seps),
    );
  }

  useLayoutEffect(() => {
    const el = inputRef.current;
    if (el && pendingCaret.current !== null && document.activeElement === el)
      el.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  });

  return (
    <TextInput
      {...inputProps}
      ref={(el) => {
        inputRef.current = el;
        if (typeof ref === 'function') ref(el);
        else if (ref) ref.current = el;
      }}
      type="text"
      inputMode="decimal"
      value={text}
      onChange={(e) => {
        const raw = e.target.value;
        const caret = e.target.selectionStart ?? raw.length;
        const significantBefore = [...raw.slice(0, caret)].filter((ch) => isSignificant(ch, seps)).length;
        const next = parseDecimalInput(raw, seps);
        const display = CANONICAL.test(next) ? formatDecimalInput(next, seps) : raw;
        pendingCaret.current =
          display === raw ? caret : caretAfterSignificant(display, significantBefore, seps);
        setText(display);
        setShown({ value: next, locale });
        onChange(next);
      }}
    />
  );
}
