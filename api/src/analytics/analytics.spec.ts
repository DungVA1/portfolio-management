import { dec } from '../common/decimal.js';
import { pricePerChi, toChi } from '../common/units.js';
import { InsufficientQuantityError, replay, type LedgerTx } from './cost-basis.js';
import { buildTimeline } from './timeline.js';
import { valuePosition, type CurrentPrice } from './valuation.js';

let seq = 0;
const tx = (type: 'BUY' | 'SELL', qtyChi: string | number, pricePerChiVnd: string | number, day: string): LedgerTx => ({
  id: `tx-${++seq}`,
  type,
  quantityChi: dec(qtyChi),
  pricePerChi: dec(pricePerChiVnd),
  occurredAt: new Date(`${day}T03:00:00Z`),
  createdAt: new Date(`2026-01-01T00:00:${String(seq % 60).padStart(2, '0')}Z`),
});

// Current price used in the scenarios: buy 12,950,000 / sell 13,600,000 VND per chi
const PRICE: CurrentPrice = {
  buyPricePerChi: dec(12_950_000),
  sellPricePerChi: dec(13_600_000),
  sourceUpdatedAt: new Date('2026-11-27T09:37:00Z'),
  stale: false,
};

/*
 * Hand-built scenarios. Expected values were computed by hand and cross-checked with Python Decimal
 * (40 significant digits, half-up rounding at the end only).
 */
describe('weighted-average cost basis: scenario A (several buys at different prices, partial sell)', () => {
  // BUY 2 chi @ 12,000,000; BUY 1 cay (10 chi) @ 125,000,000/cay; SELL 3 chi @ 13,000,000
  const txs = [
    tx('BUY', 2, 12_000_000, '2026-03-01'),
    tx('BUY', toChi(1, 'CAY').toString(), pricePerChi(125_000_000, 'CAY').toString(), '2026-03-05'),
    tx('SELL', 3, 13_000_000, '2026-03-10'),
  ];

  it('matches the spreadsheet', () => {
    // avg after buys = (2*12,000,000 + 10*12,500,000) / 12 = 149,000,000 / 12 = 12,416,666.67
    // realised = 3 * (13,000,000 - 12,416,666.666...) = 1,750,000
    // cost basis = 9 * 12,416,666.666... = 111,750,000
    const v = valuePosition(replay(txs).position, PRICE);
    expect(v).toEqual({
      quantity: { chi: '9.0000', cay: '0.9000', gram: '33.7500' },
      averageCostPerChi: '12416666.67',
      costBasis: '111750000',
      realisedPnl: '1750000',
      price: { buyPricePerChi: '12950000', sellPricePerChi: '13600000', sourceUpdatedAt: '2026-11-27T09:37:00.000Z', stale: false },
      valueAtSellPrice: '122400000',
      valueAtBuyPrice: '116550000',
      spreadValue: '5850000',
      unrealisedPnlAtSellPrice: '10650000',
      unrealisedPnlAtBuyPrice: '4800000',
      unrealisedPnlPctAtSellPrice: '9.53',
      unrealisedPnlPctAtBuyPrice: '4.30',
    });
  });
});

describe('scenario B (sell everything, then buy again)', () => {
  const txs = [
    tx('BUY', 5, 10_000_000, '2026-02-01'),
    tx('SELL', 5, 11_000_000, '2026-02-10'),
    tx('BUY', 2, 12_000_000, '2026-02-20'),
  ];

  it('resets the average when quantity reaches zero', () => {
    const { steps } = replay(txs);
    expect(steps[1]!.position.quantityChi.toString()).toBe('0');
    expect(steps[1]!.position.avgCostPerChi.toString()).toBe('0');
  });

  it('matches the spreadsheet', () => {
    const v = valuePosition(replay(txs).position, PRICE);
    expect(v).toMatchObject({
      quantity: { chi: '2.0000', cay: '0.2000', gram: '7.5000' },
      averageCostPerChi: '12000000.00', // not blended with the old 10,000,000 lot
      costBasis: '24000000',
      realisedPnl: '5000000',
      valueAtSellPrice: '27200000',
      valueAtBuyPrice: '25900000',
      spreadValue: '1300000',
      unrealisedPnlAtSellPrice: '3200000',
      unrealisedPnlAtBuyPrice: '1900000',
      unrealisedPnlPctAtSellPrice: '13.33',
      unrealisedPnlPctAtBuyPrice: '7.92',
    });
  });
});

describe('scenario C (back-dated entry in grams, entered last)', () => {
  // Entered in this order: BUY 3 chi (Mar 10), SELL 2 chi (Mar 20), then a back-dated BUY of
  // 37.5 g (= 10 chi) at 3,000,000 VND/g (= 11,250,000 VND/chi) on Mar 1.
  const txs = [
    tx('BUY', 3, 12_000_000, '2026-03-10'),
    tx('SELL', 2, 12_600_000, '2026-03-20'),
    tx('BUY', toChi('37.5', 'GRAM').toString(), pricePerChi(3_000_000, 'GRAM').toString(), '2026-03-01'),
  ];

  it('replays in time order and matches the spreadsheet', () => {
    // sorted: BUY 10 @ 11.25M -> BUY 3 @ 12M (avg 148.5M/13) -> SELL 2 @ 12.6M
    const v = valuePosition(replay(txs).position, PRICE);
    expect(v).toMatchObject({
      quantity: { chi: '11.0000', cay: '1.1000', gram: '41.2500' },
      averageCostPerChi: '11423076.92',
      costBasis: '125653846',
      realisedPnl: '2353846',
      valueAtSellPrice: '149600000',
      valueAtBuyPrice: '142450000',
      spreadValue: '7150000',
      unrealisedPnlAtSellPrice: '23946154',
      unrealisedPnlAtBuyPrice: '16796154',
      unrealisedPnlPctAtSellPrice: '19.06',
      unrealisedPnlPctAtBuyPrice: '13.37',
    });
  });

  it('gives a different result than insertion order would (proves the replay)', () => {
    const { steps } = replay(txs);
    expect(steps.map((s) => s.tx.id)).toEqual([txs[2]!.id, txs[0]!.id, txs[1]!.id]);
  });
});

describe('insufficient quantity', () => {
  it('rejects selling more than held', () => {
    const txs = [tx('BUY', 2, 12_000_000, '2026-01-01'), tx('SELL', 3, 13_000_000, '2026-01-02')];
    try {
      replay(txs);
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(InsufficientQuantityError);
      const err = e as InsufficientQuantityError;
      expect(err.transactionId).toBe(txs[1]!.id);
      expect(err.shortByChi.toString()).toBe('1');
    }
  });

  it('rejects a back-dated sell placed before the buys', () => {
    expect(() => replay([tx('BUY', 5, 1, '2026-05-01'), tx('SELL', 1, 1, '2026-04-01')])).toThrow(InsufficientQuantityError);
  });

  it('rejects removing a buy that a later sell depends on', () => {
    const buy = tx('BUY', 5, 1, '2026-05-01');
    const sell = tx('SELL', 4, 1, '2026-05-02');
    expect(() => replay([buy, sell])).not.toThrow();
    expect(() => replay([sell])).toThrow(InsufficientQuantityError);
  });

  it('allows selling exactly everything', () => {
    const { position } = replay([tx('BUY', '1.5', 10, '2026-01-01'), tx('SELL', '1.5', 12, '2026-01-02')]);
    expect(position.quantityChi.isZero()).toBe(true);
    expect(position.realisedPnl.toString()).toBe('3');
  });
});

describe('rounding and empty states', () => {
  it('keeps full precision internally and rounds only for output', () => {
    // three buys whose average has a repeating decimal
    const txs = [tx('BUY', 1, 10, '2026-01-01'), tx('BUY', 1, 10, '2026-01-02'), tx('BUY', 1, 11, '2026-01-03')];
    const { position } = replay(txs);
    expect(position.avgCostPerChi.toFixed(6)).toBe('10.333333');
    expect(position.costBasis.toString()).toBe('31');
    expect(valuePosition(position, null).averageCostPerChi).toBe('10.33');
  });

  it('values an empty portfolio as zero with null percentages', () => {
    const v = valuePosition(replay([]).position, PRICE);
    expect(v.valueAtSellPrice).toBe('0');
    expect(v.unrealisedPnlPctAtSellPrice).toBeNull();
  });

  it('returns null values when no price is known', () => {
    const v = valuePosition(replay([tx('BUY', 1, 10, '2026-01-01')]).position, null);
    expect(v.price).toBeNull();
    expect(v.valueAtSellPrice).toBeNull();
    expect(v.spreadValue).toBeNull();
  });
});

describe('timeline', () => {
  const p = (iso: string, buyLuong: number, sellLuong: number) => ({
    t: new Date(iso),
    buyPrice: dec(buyLuong),
    sellPrice: dec(sellLuong),
  });
  const prices = [
    p('2026-03-01T01:00:00Z', 120_000_000, 125_000_000),
    p('2026-03-04T01:00:00Z', 121_000_000, 126_000_000),
    p('2026-03-08T01:00:00Z', 122_000_000, 128_000_000),
  ];
  const txs = [tx('BUY', 2, 12_500_000, '2026-03-02'), tx('SELL', 1, 12_800_000, '2026-03-09')];

  it('values the held quantity at the latest sell price at each time', () => {
    const { points, markers } = buildTimeline(txs, prices, null, 'raw');
    expect(points.map((x) => [x.t.slice(0, 10), x.quantityChi, x.sellPricePerChi, x.value])).toEqual([
      ['2026-03-01', '0.0000', '12500000', '0'],
      ['2026-03-02', '2.0000', '12500000', '25000000'],
      ['2026-03-04', '2.0000', '12600000', '25200000'],
      ['2026-03-08', '2.0000', '12800000', '25600000'],
      ['2026-03-09', '1.0000', '12800000', '12800000'],
    ]);
    expect(markers.map((m) => [m.type, m.quantityChi])).toEqual([
      ['BUY', '2.0000'],
      ['SELL', '1.0000'],
    ]);
  });

  it('reports the average cost at each transaction time', () => {
    // BUY 2 @ 10, BUY 2 @ 14 (avg 12), SELL 1 @ 15 (avg still 12), SELL 3 @ 16 (sells everything)
    const txs2 = [
      tx('BUY', 2, 10, '2026-03-02'),
      tx('BUY', 2, 14, '2026-03-03'),
      tx('SELL', 1, 15, '2026-03-04'),
      tx('SELL', 3, 16, '2026-03-05'),
    ];
    const { markers } = buildTimeline(txs2, prices, null, 'raw');
    expect(markers.map((m) => [m.type, m.pricePerChi, m.avgCostPerChi, m.holdingChi])).toEqual([
      ['BUY', '10', '10.00', '2.0000'],
      ['BUY', '14', '12.00', '4.0000'],
      ['SELL', '15', '12.00', '3.0000'],
      ['SELL', '16', '12.00', '0.0000'], // the average at the time of sale, not the 0 after selling out
    ]);
  });

  it('uses the price before the range start for in-range points', () => {
    const { points, markers } = buildTimeline(txs, prices, new Date('2026-03-05T00:00:00Z'), 'raw');
    expect(points[0]).toMatchObject({ t: '2026-03-08T01:00:00.000Z', quantityChi: '2.0000' });
    expect(markers).toHaveLength(1);
  });

  it('skips times before the first known price', () => {
    const { points } = buildTimeline([tx('BUY', 1, 1, '2026-02-01')], prices, null, 'raw');
    expect(points[0]!.t).toBe('2026-03-01T01:00:00.000Z');
    expect(points[0]!.quantityChi).toBe('1.0000');
  });
});
