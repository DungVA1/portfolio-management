import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { LatestPrice } from '@/lib/api/types';
import { ApiError } from '@/lib/api/errors';
import { renderWithIntl } from '@/test/render';
import { marketPriceFor, TransactionForm } from './transaction-form';

const LATEST: LatestPrice = {
  productCode: 'SJC_1L',
  source: 'btmc',
  buyPrice: '129500000',
  sellPrice: '136000000',
  buyPricePerChi: '12950000',
  sellPricePerChi: '13600000',
  spread: '6500000',
  spreadPerChi: '650000',
  sourceUpdatedAt: '2026-11-27T09:37:00.000Z',
  lastCheckedAt: '2026-11-28T03:00:00.000Z',
  stale: false,
};
const NOW = () => new Date('2026-11-28T03:30:00.000Z');

describe('marketPriceFor', () => {
  it('uses the shop sell price for BUY and the shop buy price for SELL, in the chosen unit', () => {
    expect(marketPriceFor(LATEST, 'BUY', 'CAY')).toBe('136000000');
    expect(marketPriceFor(LATEST, 'BUY', 'CHI')).toBe('13600000');
    expect(marketPriceFor(LATEST, 'SELL', 'CHI')).toBe('12950000');
    expect(marketPriceFor(LATEST, 'BUY', 'GRAM')).toBe('3626666.67'); // 13,600,000 / 3.75
  });
});

describe('TransactionForm market price button', () => {
  function setup(getMarketPrice = vi.fn().mockResolvedValue(LATEST)) {
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    renderWithIntl(
      <TransactionForm mode="create" onSubmit={onSubmit} now={NOW} getMarketPrice={getMarketPrice} />,
    );
    return { user: userEvent.setup(), onSubmit, getMarketPrice };
  }

  it('fills the sell price per luong for a buy and says which price was used', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Market price' }));
    expect(screen.getByLabelText('Price (VND)')).toHaveValue('136,000,000');
    expect(
      await screen.findByText(/Shop's current sell price \(what you pay\), updated Nov 27, 2026/),
    ).toBeInTheDocument();
  });

  it('fills the buy price for a sell, converted to the selected unit', async () => {
    const { user } = setup();
    await user.click(screen.getByLabelText('Sell'));
    await user.click(screen.getByLabelText('Price per'));
    await user.click(screen.getByText('chi', { selector: '.ant-select-item-option-content' }));
    await user.click(screen.getByRole('button', { name: 'Market price' }));
    expect(screen.getByLabelText('Price (VND)')).toHaveValue('12,950,000');
    expect(await screen.findByText(/Shop's current buy price \(what you get\)/)).toBeInTheDocument();
  });

  it('does not submit the form and the filled price can be submitted', async () => {
    const { user, onSubmit } = setup();
    await user.click(screen.getByRole('button', { name: 'Market price' }));
    expect(onSubmit).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('Quantity'), '1');
    await user.click(screen.getByRole('button', { name: 'Add transaction' }));
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'BUY', price: '136000000', priceUnit: 'CAY' }),
    );
  });

  it('shows a clear message when no price is available', async () => {
    const { user } = setup(
      vi.fn().mockRejectedValue(new ApiError(503, { code: 'PRICE_NOT_AVAILABLE', message: 'x' })),
    );
    await user.click(screen.getByRole('button', { name: 'Market price' }));
    expect(
      await screen.findByText('Could not load the market price. Enter the price manually.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Price (VND)')).toHaveValue('');
  });

  it('warns when the price is stale', async () => {
    const { user } = setup(vi.fn().mockResolvedValue({ ...LATEST, stale: true }));
    await user.click(screen.getByRole('button', { name: 'Market price' }));
    expect(await screen.findByText('This price may be out of date.')).toBeInTheDocument();
  });
});
