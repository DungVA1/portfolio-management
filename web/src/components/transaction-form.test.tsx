import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';
import type { Transaction } from '@/lib/api/types';
import { renderWithIntl } from '@/test/render';
import { TransactionForm, transactionToFormValues } from './transaction-form';

// 2026-11-28 10:30 in Vietnam
const NOW = new Date('2026-11-28T03:30:00.000Z');
const now = () => NOW;

function setup(props: Partial<Parameters<typeof TransactionForm>[0]> = {}) {
  const onSubmit = vi.fn().mockResolvedValue(undefined);
  const user = userEvent.setup();
  renderWithIntl(<TransactionForm mode="create" onSubmit={onSubmit} now={now} {...props} />);
  return { onSubmit, user };
}

describe('TransactionForm', () => {
  it('requires quantity and price', async () => {
    const { onSubmit, user } = setup();
    await user.click(screen.getByRole('button', { name: 'Add transaction' }));
    expect(await screen.findAllByText('This field is required.')).toHaveLength(2);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('rejects non-numeric, zero and over-precise values', async () => {
    const { onSubmit, user } = setup();
    await user.type(screen.getByLabelText('Quantity'), 'abc');
    await user.type(screen.getByLabelText('Price (VND)'), '0');
    await user.click(screen.getByRole('button', { name: 'Add transaction' }));
    expect(await screen.findByText(/Enter a number/)).toBeInTheDocument();
    expect(screen.getByText('Must be greater than 0.')).toBeInTheDocument();

    await user.clear(screen.getByLabelText('Quantity'));
    await user.type(screen.getByLabelText('Quantity'), '1.23456');
    await user.click(screen.getByRole('button', { name: 'Add transaction' }));
    expect(await screen.findByText('Use at most 4 decimals.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('does not let you pick a date in the future', async () => {
    const { user } = setup();
    await user.click(screen.getByLabelText('Date and time (Vietnam time)'));
    expect(screen.getByRole('button', { name: 'Sunday, November 29, 2026' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Next month' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Saturday, November 28, 2026' })).toBeEnabled();
  });

  it('Vietnamese: dots group thousands and a comma marks decimals; the API gets plain numbers', async () => {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const user = userEvent.setup();
    renderWithIntl(<TransactionForm mode="create" onSubmit={onSubmit} now={now} />, 'vi');
    await user.type(screen.getByLabelText('Số lượng'), '1,5');
    await user.type(screen.getByLabelText('Giá (VND)'), '136000000');
    expect(screen.getByLabelText('Giá (VND)')).toHaveValue('136.000.000');
    await user.click(screen.getByRole('button', { name: 'Thêm giao dịch' }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    expect(onSubmit).toHaveBeenCalledWith(expect.objectContaining({ quantity: '1.5', price: '136000000' }));
  });

  it('submits normalised values with the time converted to UTC', async () => {
    const { onSubmit, user } = setup();
    await user.click(screen.getByLabelText('Sell'));
    await user.type(screen.getByLabelText('Quantity'), '2.5');
    await user.selectOptions(screen.getByLabelText('Unit'), 'CHI');
    await user.type(screen.getByLabelText('Price (VND)'), '136,000,000');
    await user.selectOptions(screen.getByLabelText('Price per'), 'CAY');
    await user.click(screen.getByLabelText('Date and time (Vietnam time)'));
    await user.click(screen.getByRole('button', { name: 'Friday, November 27, 2026' }));
    await user.selectOptions(screen.getByLabelText('Hour'), '16');
    await user.selectOptions(screen.getByLabelText('Minute'), '37');
    await user.click(screen.getByRole('button', { name: 'Done' }));
    expect(screen.getByLabelText('Date and time (Vietnam time)')).toHaveTextContent('Nov 27, 2026, 4:37 PM');
    await user.type(screen.getByLabelText('Note (optional)'), '  at the shop  ');

    expect(screen.getByText('Estimated total: 34,000,000 VND')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add transaction' }));

    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
    expect(onSubmit).toHaveBeenCalledWith({
      type: 'SELL',
      quantity: '2.5',
      unit: 'CHI',
      price: '136000000',
      priceUnit: 'CAY',
      occurredAt: '2026-11-27T09:37:00.000Z',
      note: 'at the shop',
    });
  });

  it('shows the INSUFFICIENT_QUANTITY server error', () => {
    setup({
      serverError: new ApiError(422, {
        code: 'INSUFFICIENT_QUANTITY',
        message: 'x',
        details: { shortByChi: '1.5000' },
      }),
    });
    expect(screen.getByRole('alert')).toHaveTextContent('short by 1.5000 chi');
  });

  it('prefills edits from a transaction in Vietnam time and per-chi price', () => {
    const tx: Transaction = {
      id: 't1',
      portfolioId: 'p1',
      type: 'BUY',
      productCode: 'SJC_1L',
      quantityChi: '10.0000',
      inputQuantity: '1.0000',
      inputUnit: 'CAY',
      pricePerChi: '13600000.0000',
      totalAmount: '136000000',
      occurredAt: '2026-11-27T09:37:00.000Z',
      note: null,
      createdAt: '2026-11-27T09:40:00.000Z',
    };
    expect(transactionToFormValues(tx)).toEqual({
      type: 'BUY',
      quantity: '1.0000',
      unit: 'CAY',
      price: '13600000.0000',
      priceUnit: 'CHI',
      occurredAt: '2026-11-27T16:37',
      note: '',
    });
  });
});
