import { priceImportTarget, transferGoldPrices } from './price-transfer.js';
import type { PriceTransferPoint } from './price-import.dto.js';

const point = (source = 'btmc'): PriceTransferPoint => ({
  source, productCode: 'SJC_1L', buyPrice: '129500000.25', sellPrice: '136000000.50',
  sourceUpdatedAt: '2026-11-27T09:37:00.000Z', fetchedAt: '2026-11-27T09:38:00.000Z',
});
const rows = (points: PriceTransferPoint[]) => async function* () {
  for (const point of points) yield await Promise.resolve(point);
};
const secret = 'destination-import-secret-'.repeat(2);
const target = 'https://api.example.com';
const ok = (received = 1) => Response.json({ received, inserted: received, skipped: 0 });

describe('local gold-price transfer', () => {
  it('defaults to a dry run with no network request or destination credential', async () => {
    const fetchImpl = vi.fn();
    const result = await transferGoldPrices(rows([point(), point('btmc-daily')]), { fetchImpl });
    expect(result).toEqual({ dryRun: true, checked: 2, inserted: 0, skipped: 0, sources: { btmc: 1, 'btmc-daily': 1 } });
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('validates all rows before sending any batch', async () => {
    const fetchImpl = vi.fn();
    await expect(transferGoldPrices(rows([point(), { ...point(), source: 'unknown' }]), {
      apply: true, target, secret, batchSize: 1, fetchImpl,
    })).rejects.toThrow('Local gold-price data failed validation');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  it('sends bounded batches to the import endpoint with exact values and no redirect following', async () => {
    const fetchImpl = vi.fn().mockImplementation(() => Promise.resolve(ok()));
    const sleep = vi.fn().mockResolvedValue(undefined);
    const points = [point(), point('btmc-daily')];
    const result = await transferGoldPrices(rows(points), { apply: true, target, secret, batchSize: 1, fetchImpl, sleep });
    expect(result).toMatchObject({ dryRun: false, checked: 2, inserted: 2, skipped: 0 });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    for (const [index, call] of fetchImpl.mock.calls.entries()) {
      expect(call[0]).toBe('https://api.example.com/api/v1/internal/prices/import');
      const init = call[1] as RequestInit;
      expect(init.redirect).toBe('error');
      expect(init.headers).toMatchObject({ Authorization: `Bearer ${secret}` });
      expect(init.body).toBe(JSON.stringify({ points: [points[index]] }));
    }
    expect(sleep).toHaveBeenCalledWith(1100);
  });

  it('retries a lost response safely and accepts an acknowledged duplicate', async () => {
    const fetchImpl = vi.fn().mockRejectedValueOnce(new Error('socket reset')).mockResolvedValueOnce(Response.json({ received: 1, inserted: 0, skipped: 1 }));
    const result = await transferGoldPrices(rows([point()]), {
      apply: true, target, secret, fetchImpl, sleep: vi.fn().mockResolvedValue(undefined),
    });
    expect(result).toMatchObject({ checked: 1, inserted: 0, skipped: 1 });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[0]![1]).toMatchObject({ body: fetchImpl.mock.calls[1]![1].body });
  });

  it('honors Retry-After when rate limited', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(new Response('', { status: 429, headers: { 'Retry-After': '10' } })).mockResolvedValueOnce(ok());
    const sleep = vi.fn().mockResolvedValue(undefined);
    await transferGoldPrices(rows([point()]), { apply: true, target, secret, fetchImpl, sleep });
    expect(sleep).toHaveBeenCalledWith(10_000);
  });

  it.each([401, 403, 404, 422])('fails immediately on HTTP %s without printing the secret or raw body', async (status) => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(secret, { status }));
    const task = transferGoldPrices(rows([point()]), { apply: true, target, secret, fetchImpl });
    await expect(task).rejects.toThrow(`HTTP ${status}`);
    await expect(task).rejects.not.toThrow(secret);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });

  it('rejects inconsistent success counts', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(Response.json({ received: 1, inserted: 2, skipped: 0 }));
    await expect(transferGoldPrices(rows([point()]), { apply: true, target, secret, fetchImpl })).rejects.toThrow('inconsistent import counts');
  });

  it('does not require or contact a destination for an empty dry run', async () => {
    expect(await transferGoldPrices(rows([]))).toMatchObject({ dryRun: true, checked: 0 });
  });

  it.each(['http://api.example.com', 'https://user:password@api.example.com', 'https://api.example.com/api/v1', 'https://api.example.com/?secret=value'])('rejects unsafe destination %s', (url) => {
    expect(() => priceImportTarget(url)).toThrow();
  });

  it('permits local HTTP integration tests', () => {
    expect(priceImportTarget('http://127.0.0.1:3001')).toBe('http://127.0.0.1:3001/api/v1/internal/prices/import');
  });

  it('requires explicit apply credentials', async () => {
    await expect(transferGoldPrices(rows([point()]), { apply: true, target })).rejects.toThrow('destination collection secret');
  });
});
