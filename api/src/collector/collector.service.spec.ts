import type { Redis } from 'ioredis';
import { dec } from '../common/decimal.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { PricesService } from '../prices/prices.service.js';
import { CollectorService } from './collector.service.js';

const point = () => ({
  productCode: 'SJC_1L', buyPrice: dec('129500000'), sellPrice: dec('136000000'),
  sourceUpdatedAt: new Date(Date.now() - 60_000),
});

function setup() {
  const adapter = { source: 'btmc', fetchLatest: vi.fn().mockRejectedValue(new Error('BTMC is unreachable from API')) };
  const prisma = { goldPrice: { createMany: vi.fn().mockResolvedValue({ count: 1 }) } };
  const prices = {
    lastStored: vi.fn().mockResolvedValue(null), invalidate: vi.fn().mockResolvedValue(undefined),
    recordCollectorSuccess: vi.fn().mockResolvedValue(undefined),
  };
  const redis = { del: vi.fn().mockResolvedValue(1), incr: vi.fn().mockResolvedValue(1) };
  const service = new CollectorService(adapter, prisma as unknown as PrismaService, prices as unknown as PricesService, redis as unknown as Redis);
  return { service, adapter, prisma, prices };
}

describe('runner-fetched price ingestion', () => {
  it('stores the submitted price and clears cached history even when BTMC is unreachable from the API', async () => {
    const { service, adapter, prisma, prices } = setup();
    const p = point();
    await expect(service.ingest([p])).resolves.toEqual({ fetched: 1, inserted: 1, rejected: 0 });
    expect(adapter.fetchLatest).not.toHaveBeenCalled();
    expect(prisma.goldPrice.createMany).toHaveBeenCalledWith({ data: [{
      source: 'btmc', productCode: 'SJC_1L', buyPrice: '129500000', sellPrice: '136000000', sourceUpdatedAt: p.sourceUpdatedAt,
    }], skipDuplicates: true });
    expect(prices.invalidate).toHaveBeenCalledWith('SJC_1L');
    expect(prices.recordCollectorSuccess).toHaveBeenCalledWith('SJC_1L');
  });

  it('keeps repeated submissions idempotent and records a successful check', async () => {
    const { service, prisma, prices } = setup();
    prisma.goldPrice.createMany.mockResolvedValue({ count: 0 });
    await expect(service.ingest([point()])).resolves.toEqual({ fetched: 1, inserted: 0, rejected: 0 });
    expect(prices.invalidate).not.toHaveBeenCalled();
    expect(prices.recordCollectorSuccess).toHaveBeenCalledWith('SJC_1L');
  });

  it.each([
    { sellPrice: dec('120000000') },
    { buyPrice: dec('1'), sellPrice: dec('2') },
    { sourceUpdatedAt: new Date(Date.now() + 3_600_000) },
  ])('rejects invalid market data before writing %j', async (override) => {
    const { service, prisma, prices } = setup();
    await expect(service.ingest([{ ...point(), ...override }])).rejects.toMatchObject({ status: 422 });
    expect(prisma.goldPrice.createMany).not.toHaveBeenCalled();
    expect(prices.recordCollectorSuccess).not.toHaveBeenCalled();
  });

  it('rejects a price jump compared with persisted prices', async () => {
    const { service, prisma, prices } = setup();
    prices.lastStored.mockResolvedValue({ buyPrice: dec('50000000'), sellPrice: dec('60000000') });
    await expect(service.ingest([point()])).rejects.toMatchObject({ status: 422 });
    expect(prisma.goldPrice.createMany).not.toHaveBeenCalled();
  });

  it('retains direct fetching for worker mode', async () => {
    const { service, adapter } = setup();
    await expect(service.collectOnce()).rejects.toThrow('BTMC is unreachable from API');
    expect(adapter.fetchLatest).toHaveBeenCalledOnce();
  });
});
