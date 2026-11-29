import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { LatestPrice } from '@/lib/api/types';
import { renderWithIntl } from '@/test/render';
import { PriceSummary } from './price-summary';

const latest: LatestPrice = {
  productCode: 'SJC_1L',
  source: 'btmc',
  buyPrice: '129500000',
  sellPrice: '136000000',
  buyPricePerChi: '12950000',
  sellPricePerChi: '13600000',
  spread: '6500000',
  spreadPerChi: '650000',
  sourceUpdatedAt: '2026-11-27T09:37:00.000Z',
  lastCheckedAt: '2026-11-28T03:30:00.000Z',
  stale: false,
};

describe('PriceSummary', () => {
  it('emphasizes sell and buy per luong with secondary spread and info buttons', () => {
    renderWithIntl(<PriceSummary latest={latest} />);
    expect(screen.getByText('136,000,000').parentElement).toHaveTextContent('136,000,000 VND');
    expect(screen.getByText('129,500,000').parentElement).toHaveTextContent('129,500,000 VND');
    expect(screen.getByText('6,500,000').parentElement).toHaveTextContent('6,500,000 VND');
    expect(screen.getAllByText('per luong')).toHaveLength(2);
    expect(screen.getByRole('button', { name: 'About sell price' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'About buy price' })).toBeInTheDocument();
    expect(screen.queryByText(/VND per chi/)).not.toBeInTheDocument();
    expect(screen.queryByText(/what you pay/)).not.toBeInTheDocument();
  });

  it('shows the update time in Vietnam time', () => {
    renderWithIntl(<PriceSummary latest={latest} />);
    expect(screen.getByText(/Updated .*4:37/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Price update details' })).toBeInTheDocument();
    expect(screen.queryByText(/Last checked/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Data source:/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Prices are informational only/)).not.toBeInTheDocument();
  });

  it('has no stale warning for a fresh price', () => {
    renderWithIntl(<PriceSummary latest={latest} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('warns when the price is stale', () => {
    renderWithIntl(<PriceSummary latest={{ ...latest, stale: true }} />);
    expect(screen.getByRole('alert')).toHaveTextContent(/out of date/);
  });

  it('formats for Vietnamese', () => {
    renderWithIntl(<PriceSummary latest={latest} />, 'vi');
    expect(screen.getByText('136.000.000').parentElement).toHaveTextContent('136.000.000 đ');
    expect(screen.getByText(/Cập nhật .*16:37/)).toBeInTheDocument();
  });
});
