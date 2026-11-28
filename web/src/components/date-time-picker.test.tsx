import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { renderWithIntl } from '@/test/render';
import { DateTimePicker } from './date-time-picker';

// 2026-11-28 10:30 in Vietnam
const NOW = () => new Date('2026-11-28T03:30:00.000Z');

function Harness({ initial = '2026-11-20T09:15' }: { initial?: string }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <label htmlFor="when">When</label>
      <DateTimePicker id="when" value={value} onChange={setValue} now={NOW} />
      <output data-testid="value">{value}</output>
      <button type="button">outside</button>
    </>
  );
}

function setup(initial?: string, locale: 'en' | 'vi' = 'en') {
  renderWithIntl(<Harness initial={initial} />, locale);
  return userEvent.setup();
}

describe('DateTimePicker', () => {
  it('shows the value like the other fields and opens a calendar on click', async () => {
    const user = setup();
    const field = screen.getByLabelText('When');
    expect(field).toHaveTextContent('Nov 20, 2026, 9:15 AM');
    expect(field).toHaveAttribute('aria-expanded', 'false');
    await user.click(field);
    expect(field).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('dialog', { name: 'Choose date and time' })).toHaveTextContent('November 2026');
    expect(screen.getByRole('button', { name: 'Friday, November 20, 2026' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('picks a day and a time, keeping the other part', async () => {
    const user = setup();
    await user.click(screen.getByLabelText('When'));
    await user.click(screen.getByRole('button', { name: 'Tuesday, November 3, 2026' }));
    expect(screen.getByTestId('value')).toHaveTextContent('2026-11-03T09:15');
    await user.selectOptions(screen.getByLabelText('Hour'), '21');
    await user.selectOptions(screen.getByLabelText('Minute'), '5');
    expect(screen.getByTestId('value')).toHaveTextContent('2026-11-03T21:05');
  });

  it('navigates months and picks a day in an earlier month', async () => {
    const user = setup();
    await user.click(screen.getByLabelText('When'));
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('October 2026');
    await user.click(screen.getByRole('button', { name: 'Thursday, October 15, 2026' }));
    expect(screen.getByTestId('value')).toHaveTextContent('2026-10-15T09:15');
  });

  it('never allows a future time: future days, later hours today and the next month are disabled', async () => {
    const user = setup('2026-11-28T08:00');
    await user.click(screen.getByLabelText('When'));
    expect(screen.getByRole('button', { name: 'Sunday, November 29, 2026' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
    const hour = within(screen.getByLabelText('Hour'));
    expect(hour.getByRole('option', { name: '11' })).toBeDisabled(); // hour 11 is after 10:30 today
    expect(hour.getByRole('option', { name: '10' })).toBeEnabled();
  });

  it('clamps to now when a chosen combination would be in the future', async () => {
    const user = setup('2026-11-20T22:00');
    await user.click(screen.getByLabelText('When'));
    await user.click(screen.getByRole('button', { name: 'Saturday, November 28, 2026' })); // today at 22:00 -> future
    expect(screen.getByTestId('value')).toHaveTextContent('2026-11-28T10:30');
  });

  it('"Now" sets the current Vietnam time; Done, Escape and outside clicks close it', async () => {
    const user = setup();
    await user.click(screen.getByLabelText('When'));
    await user.click(screen.getByRole('button', { name: 'Now' }));
    expect(screen.getByTestId('value')).toHaveTextContent('2026-11-28T10:30');
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByLabelText('When'));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();

    await user.click(screen.getByLabelText('When'));
    await user.click(screen.getByRole('button', { name: 'outside' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('is translated in Vietnamese', async () => {
    const user = setup(undefined, 'vi');
    await user.click(screen.getByLabelText('When'));
    expect(screen.getByRole('dialog', { name: 'Chọn ngày và giờ' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Bây giờ' })).toBeInTheDocument();
  });
});
