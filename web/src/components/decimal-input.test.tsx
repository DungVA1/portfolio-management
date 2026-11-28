import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { DecimalInput, formatDecimalInput, parseDecimalInput, separatorsFor } from './decimal-input';

const en = separatorsFor('en');
const vi = separatorsFor('vi');

describe('decimal input helpers', () => {
  it('uses the separators of the UI language', () => {
    expect(en).toEqual({ group: ',', decimal: '.' });
    expect(vi).toEqual({ group: '.', decimal: ',' });
  });
  it.each([
    ['130000000', '130,000,000', '130.000.000'],
    ['1234567.5', '1,234,567.5', '1.234.567,5'],
    ['12.', '12.', '12,'],
    ['1.50', '1.50', '1,50'],
    ['999', '999', '999'],
    ['', '', ''],
  ])('%s -> en %s, vi %s', (value, enText, viText) => {
    expect(formatDecimalInput(value, en)).toBe(enText);
    expect(formatDecimalInput(value, vi)).toBe(viText);
    expect(parseDecimalInput(enText, en)).toBe(value);
    expect(parseDecimalInput(viText, vi)).toBe(value);
  });
  it('accepts spaces and underscores as grouping, and leaves invalid text for validation', () => {
    expect(parseDecimalInput('1 000_000', en)).toBe('1000000');
    expect(formatDecimalInput('abc', en)).toBe('abc');
    expect(parseDecimalInput('1,2,3', vi)).toBe('1.2.3'); // two decimal separators: invalid
  });
});

function Harness({ initial = '', onValue }: { initial?: string; onValue?: (v: string) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="amount">Amount</label>
      <DecimalInput
        id="amount"
        value={value}
        onChange={(v) => {
          setValue(v);
          onValue?.(v);
        }}
      />
      <button type="button" onClick={() => setValue('12950000')}>
        Fill
      </button>
      <output>{value}</output>
    </>
  );
}

describe('DecimalInput', () => {
  it('groups thousands while typing (English) and keeps the plain value', async () => {
    const user = userEvent.setup();
    renderWithIntl(<Harness />);
    const input = screen.getByLabelText('Amount');
    await user.type(input, '130000000.5');
    expect(input).toHaveValue('130,000,000.5');
    expect(screen.getByRole('status')).toHaveTextContent('130000000.5');
  });

  it('uses dots for thousands and a comma for decimals in Vietnamese', async () => {
    const user = userEvent.setup();
    renderWithIntl(<Harness />, 'vi');
    const input = screen.getByLabelText('Amount');
    await user.type(input, '130000000,25');
    expect(input).toHaveValue('130.000.000,25');
    expect(screen.getByRole('status')).toHaveTextContent('130000000.25');
  });

  it('keeps the caret where the user is typing, even when separators move', async () => {
    const user = userEvent.setup();
    renderWithIntl(<Harness initial="100000" />);
    const input = screen.getByLabelText<HTMLInputElement>('Amount');
    expect(input).toHaveValue('100,000');
    await user.type(input, '5', { initialSelectionStart: 1, initialSelectionEnd: 1 }); // after the first "1"
    expect(input).toHaveValue('1,500,000');
    expect(input.selectionStart).toBe(3); // right after the typed "5"
  });

  it('shows invalid text as typed (validation reports it)', async () => {
    const user = userEvent.setup();
    renderWithIntl(<Harness />);
    const input = screen.getByLabelText('Amount');
    await user.type(input, '12abc');
    expect(input).toHaveValue('12abc');
  });

  it('formats values set from outside (market price, reset)', async () => {
    const user = userEvent.setup();
    renderWithIntl(<Harness />);
    await user.click(screen.getByRole('button', { name: 'Fill' }));
    expect(screen.getByLabelText('Amount')).toHaveValue('12,950,000');
  });
});
