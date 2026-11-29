import { screen, waitFor, within } from '@testing-library/react';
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
    expect(field).toHaveValue('Nov 20, 2026 9:15 AM');
    expect(document.querySelector('.ant-picker-dropdown')).toBeNull();
    await user.click(field);
    await waitFor(() => expect(document.querySelector('.ant-picker-dropdown')).toBeVisible());
    expect(document.querySelector('.ant-picker-header')).toHaveTextContent('Nov2026');
    expect(screen.getByTitle('2026-11-20')).toHaveClass('ant-picker-cell-selected');
  });

  it('picks a day and a time, keeping the other part', async () => {
    const user = setup();
    await user.click(screen.getByLabelText('When'));
    await user.click(screen.getByTitle('2026-11-03'));
    await user.click(
      within(screen.getByRole('listbox', { name: 'Select an hour' })).getByRole('option', {
        name: '21 hours',
      }),
    );
    await user.click(
      within(screen.getByRole('listbox', { name: 'Select a minute' })).getByRole('option', {
        name: '5 minutes',
      }),
    );
    await user.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.getByTestId('value')).toHaveTextContent('2026-11-03T21:05');
  });

  it('navigates months and picks a day in an earlier month', async () => {
    const user = setup();
    await user.click(screen.getByLabelText('When'));
    await user.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(document.querySelector('.ant-picker-header')).toHaveTextContent('Oct2026');
    await user.click(screen.getByTitle('2026-10-15'));
    await user.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.getByTestId('value')).toHaveTextContent('2026-10-15T09:15');
  });

  it('never allows a future time: future days, later hours today and the next month are disabled', async () => {
    const user = setup('2026-11-28T08:00');
    await user.click(screen.getByLabelText('When'));
    expect(screen.getByTitle('2026-11-29')).toHaveClass('ant-picker-cell-disabled');
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
    const hour = within(screen.getByRole('listbox', { name: 'Select an hour' }));
    expect(hour.getByRole('option', { name: '11 hours' })).toHaveAttribute('aria-disabled', 'true'); // hour 11 is after 10:30 today
    expect(hour.getByRole('option', { name: '10 hours' })).toHaveAttribute('aria-disabled', 'false');
  });

  it('prevents future time combinations when choosing today', async () => {
    const user = setup('2026-11-20T22:00');
    await user.click(screen.getByLabelText('When'));
    await user.click(screen.getByTitle('2026-11-28'));
    expect(screen.getByRole('option', { name: '22 hours' })).toHaveAttribute('aria-disabled', 'true');
    await user.click(screen.getByRole('option', { name: '10 hours' }));
    await user.click(screen.getByRole('option', { name: '30 minutes' }));
    await user.click(screen.getByRole('button', { name: 'OK' }));
    expect(screen.getByTestId('value')).toHaveTextContent('2026-11-28T10:30');
  });

  it('"Now" sets the current Vietnam time; OK, Escape and outside clicks close it', async () => {
    const user = setup();
    await user.click(screen.getByLabelText('When'));
    await user.click(screen.getByRole('button', { name: 'Now' }));
    expect(screen.getByTestId('value')).toHaveTextContent('2026-11-28T10:30');
    await waitFor(() =>
      expect(document.querySelector('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden)')).toBeNull(),
    );

    await user.click(screen.getByLabelText('When'));
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(document.querySelector('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden)')).toBeNull(),
    );

    await user.click(screen.getByLabelText('When'));
    await user.click(screen.getByRole('button', { name: 'outside' }));
    await waitFor(() =>
      expect(document.querySelector('.ant-picker-dropdown:not(.ant-picker-dropdown-hidden)')).toBeNull(),
    );
  });

  it('is translated in Vietnamese', async () => {
    const user = setup(undefined, 'vi');
    await user.click(screen.getByLabelText('When'));
    expect(screen.getByLabelText('When')).toHaveAttribute('placeholder', 'Chọn ngày và giờ');
    expect(screen.getByRole('button', { name: 'Bây giờ' })).toBeInTheDocument();
  });
});
