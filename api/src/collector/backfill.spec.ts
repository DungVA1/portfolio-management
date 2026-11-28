import { readFileSync } from 'node:fs';
import { dec } from '../common/decimal.js';
import { dayRange } from '../common/timezone.js';
import { BTMC_HISTORY_DELAY_MS, BtmcAdapter, parseBtmcDay } from './adapters/btmc.adapter.js';
import { PriceSourceError } from './adapters/price-source.adapter.js';
import { planBackfill } from './backfill.js';

// Response captured from GET https://btmc.vn/ProductHome/getGoldDate?date=28/10/2026 (trimmed)
const dayFixture = JSON.parse(readFileSync(new URL('./adapters/__fixtures__/btmc-day.json', import.meta.url), 'utf8')) as unknown;

describe('BTMC daily history', () => {
  it('parses the SJC bar row into VND per luong at 17:00 Vietnam time', () => {
    const p = parseBtmcDay(dayFixture, '2026-10-28');
    expect(p.buyPrice.toString()).toBe('137400000');
    expect(p.sellPrice.toString()).toBe('142700000');
    expect(p.sourceUpdatedAt.toISOString()).toBe('2026-10-28T10:00:00.000Z');
  });

  it('rejects days without an SJC price', () => {
    expect(() => parseBtmcDay({ Data: { sjcmua: null, sjcban: null } }, '2026-10-28')).toThrow(PriceSourceError);
    expect(() => parseBtmcDay({ Data: { sjcmua: '<b>Liên hệ</b>', sjcban: '<b>1</b>' } }, '2026-10-28')).toThrow(/buy price/);
    expect(() => parseBtmcDay(null, '2026-10-28')).toThrow(PriceSourceError);
  });

  it('requests one day at a time, with dd/MM/yyyy, an honest User-Agent and a pause between requests', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(Response.json(dayFixture))
      .mockResolvedValueOnce(new Response('busy', { status: 503 }))
      .mockResolvedValueOnce(Response.json(dayFixture));
    const sleep = vi.fn().mockResolvedValue(undefined);
    const onDay = vi.fn();
    const points = await new BtmcAdapter(fetchMock, sleep).fetchHistory('2026-10-30', '2026-11-01', onDay);

    expect(fetchMock.mock.calls.map((c) => String(c[0]))).toEqual([
      'https://btmc.vn/ProductHome/getGoldDate?date=30%2F10%2F2026',
      'https://btmc.vn/ProductHome/getGoldDate?date=31%2F10%2F2026',
      'https://btmc.vn/ProductHome/getGoldDate?date=01%2F11%2F2026',
    ]);
    expect(((fetchMock.mock.calls[0]![1] as RequestInit).headers as Record<string, string>)['User-Agent']).toMatch(/price-collector/);
    expect(sleep).toHaveBeenCalledTimes(2);
    expect(sleep).toHaveBeenCalledWith(BTMC_HISTORY_DELAY_MS);
    expect(points).toHaveLength(2); // the failing day is skipped, not fatal
    expect(onDay).toHaveBeenCalledWith('2026-10-31', null, 'BTMC: HTTP 503');
  });

  it('does not request days that are already stored', async () => {
    const fetchMock = vi.fn().mockImplementation(() => Promise.resolve(Response.json(dayFixture)));
    const points = await new BtmcAdapter(fetchMock, vi.fn().mockResolvedValue(undefined)).fetchHistory('2026-10-30', '2026-11-01', undefined, new Set(['2026-10-31']));
    expect(fetchMock.mock.calls.map((c) => String(c[0]))).toEqual([
      'https://btmc.vn/ProductHome/getGoldDate?date=30%2F10%2F2026',
      'https://btmc.vn/ProductHome/getGoldDate?date=01%2F11%2F2026',
    ]);
    expect(points).toHaveLength(2);
  });

  it('builds inclusive day ranges across month ends', () => {
    expect(dayRange('2026-10-30', '2026-11-02')).toEqual(['2026-10-30', '2026-10-31', '2026-11-01', '2026-11-02']);
  });
});

describe('planBackfill', () => {
  const point = (day: string, buy: number, sell: number) => ({
    productCode: 'SJC_1L',
    buyPrice: dec(buy),
    sellPrice: dec(sell),
    sourceUpdatedAt: new Date(`${day}T10:00:00Z`),
  });
  const now = new Date('2026-11-28T00:00:00Z');

  it('accepts valid days in order and skips days the collector already recorded', () => {
    const plan = planBackfill(
      [point('2026-11-02', 130e6, 136e6), point('2026-11-01', 131e6, 137e6), point('2026-11-03', 129e6, 135e6)],
      new Set(['2026-11-03']),
      null,
      now,
    );
    expect(plan.accepted.map((p) => p.sourceUpdatedAt.toISOString().slice(0, 10))).toEqual(['2026-11-01', '2026-11-02']);
    expect(plan.skipped).toEqual([{ day: '2026-11-03', reason: 'already has collected prices' }]);
  });

  it('rejects an absurd jump from the previous day and keeps comparing with the last good day', () => {
    const plan = planBackfill(
      [point('2026-11-01', 130e6, 136e6), point('2026-11-02', 13e6, 13.6e6), point('2026-11-03', 131e6, 137e6)],
      new Set(),
      { buyPrice: dec(129e6), sellPrice: dec(135e6) },
      now,
    );
    expect(plan.accepted).toHaveLength(2);
    expect(plan.rejected[0]!.day).toBe('2026-11-02');
  });
});
