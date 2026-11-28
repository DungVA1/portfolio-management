import 'reflect-metadata';
import type { Request } from 'express';
import { createValidationPipe } from '../common/validation.js';
import type { Env } from '../config/env.js';
import type { PrismaService } from '../prisma/prisma.service.js';
import type { PricesService } from '../prices/prices.service.js';
import { PriceImportController } from './price-import.controller.js';
import { ImportGoldPricesDto } from './price-import.dto.js';
import { PriceImportService } from './price-import.service.js';

const row = (source = 'btmc-daily') => ({
  source, productCode: 'SJC_1L', buyPrice: '40000000.25', sellPrice: '41000000.50',
  sourceUpdatedAt: '2020-01-01T10:00:00.000Z', fetchedAt: '2026-11-01T01:02:03.000Z',
});
const validate = (body: unknown) => createValidationPipe().transform(body, { type: 'body', metatype: ImportGoldPricesDto }) as Promise<ImportGoldPricesDto>;
function setup() {
  const prisma = { goldPrice: { createMany: vi.fn().mockResolvedValue({ count: 1 }) } };
  const prices = { invalidate: vi.fn().mockResolvedValue(undefined), recordCollectorSuccess: vi.fn(), lastStored: vi.fn() };
  const service = new PriceImportService(prisma as unknown as PrismaService, prices as unknown as PricesService);
  return { prisma, prices, service };
}

describe('historical gold-price import', () => {
  it('preserves source, decimal precision and both timestamps without applying a jump against the latest quote', async () => {
    const { service, prisma, prices } = setup();
    const body = await validate({ points: [row()] });
    await expect(service.importPrices(body)).resolves.toEqual({ received: 1, inserted: 1, skipped: 0 });
    expect(prisma.goldPrice.createMany).toHaveBeenCalledWith({ data: [{
      ...row(), sourceUpdatedAt: new Date(row().sourceUpdatedAt), fetchedAt: new Date(row().fetchedAt),
    }], skipDuplicates: true });
    expect(prices.invalidate).toHaveBeenCalledWith('SJC_1L');
    expect(prices.lastStored).not.toHaveBeenCalled();
    expect(prices.recordCollectorSuccess).not.toHaveBeenCalled();
  });

  it('never overwrites duplicates and invalidates caches on an idempotent retry', async () => {
    const { service, prisma, prices } = setup();
    prisma.goldPrice.createMany.mockResolvedValue({ count: 0 });
    await expect(service.importPrices(await validate({ points: [row()] }))).resolves.toEqual({ received: 1, inserted: 0, skipped: 1 });
    expect(prices.invalidate).toHaveBeenCalledWith('SJC_1L');
    expect(prices.recordCollectorSuccess).not.toHaveBeenCalled();
  });

  it('rejects an entire batch before writing if one row has invalid market values', async () => {
    const { service, prisma } = setup();
    const body = await validate({ points: [row('btmc'), { ...row(), sellPrice: '1' }] });
    await expect(service.importPrices(body)).rejects.toMatchObject({ status: 422 });
    expect(prisma.goldPrice.createMany).not.toHaveBeenCalled();
  });

  it.each([
    {}, { points: [] }, { points: null }, { points: [null] },
    { points: [row(), ...Array.from({ length: 100 }, () => row())] },
    { points: [{ ...row(), source: 'other' }] },
    { points: [{ ...row(), productCode: 'OTHER' }] },
    { points: [{ ...row(), buyPrice: 'NaN' }] },
    { points: [{ ...row(), fetchedAt: 'invalid' }] },
    { points: [{ ...row(), fetchedAt: new Date(Date.now() + 3_600_000).toISOString() }] },
    { points: [{ ...row(), id: 'caller-selected-id' }] },
    { points: [row()], users: [] },
  ])('rejects malformed or unsupported input %j', async (body) => {
    await expect(validate(body)).rejects.toThrow();
  });

  it('accepts the maximum bounded batch', async () => {
    await expect(validate({ points: Array.from({ length: 100 }, () => row()) })).resolves.toBeInstanceOf(ImportGoldPricesDto);
  });

  it('requires the configured collection secret before storage', async () => {
    const { service, prisma } = setup();
    const secret = 'local-import-test-'.repeat(3);
    const controller = new PriceImportController(service, { COLLECT_SECRET: secret } as Env);
    const body = await validate({ points: [row()] });
    expect(() => controller.importPrices({ headers: {} } as Request, body)).toThrow('Invalid collect secret');
    expect(prisma.goldPrice.createMany).not.toHaveBeenCalled();
    await expect(controller.importPrices({ headers: { authorization: `Bearer ${secret}` } } as Request, body)).resolves.toMatchObject({ inserted: 1 });
    expect(() => new PriceImportController(service, {} as Env).importPrices({ headers: {} } as Request, body)).toThrow('Invalid collect secret');
  });
});
