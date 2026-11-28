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
  it('shows sell, buy and spread per luong and per chi', () => {
    renderWithIntl(<PriceSummary latest={latest} />);
    expect(screen.getByText('136,000,000 VND')).toBeInTheDocument();
    expect(screen.getByText('129,500,000 VND')).toBeInTheDocument();
    expect(screen.getByText('6,500,000 VND')).toBeInTheDocument();
    expect(screen.getByText(/13,600,000 VND per chi/)).toBeInTheDocument();
    expect(screen.getByText(/650,000 VND per chi/)).toBeInTheDocument();
  });

  it('shows the update time in Vietnam time', () => {
    renderWithIntl(<PriceSummary latest={latest} />);
    expect(screen.getByText(/Updated .*4:37/)).toBeInTheDocument();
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
    expect(screen.getByText('136.000.000 đ')).toBeInTheDocument();
    expect(screen.getByText(/Cập nhật .*16:37/)).toBeInTheDocument();
  });
});
