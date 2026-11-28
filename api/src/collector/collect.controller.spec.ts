import 'reflect-metadata';
import type { Request } from 'express';
import { createValidationPipe } from '../common/validation.js';
import type { Env } from '../config/env.js';
import { CollectController, hasCollectSecret } from './collect.controller.js';
import { CollectRequestDto } from './collect.dto.js';
import type { CollectorService } from './collector.service.js';

describe('hasCollectSecret', () => {
  const secret = 'k'.repeat(48);
  it('accepts only the exact bearer secret', () => {
    expect(hasCollectSecret(`Bearer ${secret}`, secret)).toBe(true);
    expect(hasCollectSecret(`Bearer ${secret}x`, secret)).toBe(false);
    expect(hasCollectSecret(`Bearer ${secret.slice(1)}`, secret)).toBe(false);
    expect(hasCollectSecret(secret, secret)).toBe(false); // missing "Bearer "
    expect(hasCollectSecret('Bearer ', secret)).toBe(false);
    expect(hasCollectSecret(undefined, secret)).toBe(false);
  });
});

describe('collector ingestion', () => {
  const secret = 'k'.repeat(48);
  const pipe = createValidationPipe();
  const payload = () => ({ points: [{
    productCode: 'SJC_1L', buyPrice: '129500000', sellPrice: '136000000',
    sourceUpdatedAt: new Date(Date.now() - 60_000).toISOString(),
  }] });
  const validate = (body: unknown) => pipe.transform(body, { type: 'body', metatype: CollectRequestDto }) as Promise<CollectRequestDto>;
  const setup = () => {
    const collector = { ingest: vi.fn().mockResolvedValue({ fetched: 1, inserted: 1, rejected: 0 }), collectOnce: vi.fn() };
    const controller = new CollectController(collector as unknown as CollectorService, { COLLECT_SECRET: secret } as Env);
    const req = { headers: { authorization: `Bearer ${secret}` } } as Request;
    return { collector, controller, req };
  };

  it('submits validated decimals and source time without fetching from the API', async () => {
    const { collector, controller, req } = setup();
    const body = await validate(payload());
    await expect(controller.collect(req, body)).resolves.toEqual({ fetched: 1, inserted: 1, rejected: 0 });
    const [points] = collector.ingest.mock.calls[0]! as [Array<{ buyPrice: { toString(): string }; sourceUpdatedAt: Date }>];
    expect(points[0]!.buyPrice.toString()).toBe('129500000');
    expect(points[0]!.sourceUpdatedAt).toBeInstanceOf(Date);
    expect(collector.collectOnce).not.toHaveBeenCalled();
  });

  it('rejects an invalid secret before collection or storage', async () => {
    const { collector, controller } = setup();
    const body = await validate(payload());
    expect(() => controller.collect({ headers: {} } as Request, body)).toThrow('Invalid collect secret');
    expect(collector.ingest).not.toHaveBeenCalled();
    expect(collector.collectOnce).not.toHaveBeenCalled();
  });

  it('preserves server-side fetching for callers without a payload', async () => {
    const { collector, controller, req } = setup();
    await controller.collect(req, await validate({}));
    expect(collector.collectOnce).toHaveBeenCalledOnce();
    expect(collector.ingest).not.toHaveBeenCalled();
  });

  it.each([[], null, {}, [null], ['invalid']])('rejects invalid points %j', async (points) => {
    await expect(validate({ points })).rejects.toThrow();
  });

  it('rejects unsupported products, invalid decimals/timestamps, source overrides and batches', async () => {
    const point = payload().points[0]!;
    for (const override of [
      { productCode: 'OTHER' }, { buyPrice: '-1' }, { sellPrice: 'NaN' },
      { sourceUpdatedAt: 'invalid' }, { sourceUpdatedAt: new Date(Date.now() + 3_600_000).toISOString() },
      { source: 'other' },
    ]) {
      await expect(validate({ points: [{ ...point, ...override }] })).rejects.toThrow();
    }
    await expect(validate({ points: [point, point] })).rejects.toThrow();
    await expect(validate({ ...payload(), source: 'other' })).rejects.toThrow();
  });
});
