import 'reflect-metadata';
import type { ArgumentMetadata } from '@nestjs/common';
import { CredentialsDto } from '../auth/auth.dto.js';
import { IdParamDto } from './dto.js';
import { createValidationPipe, NonEmptyBodyPipe, parseIsoDateTime } from './validation.js';
import { CreatePortfolioDto } from '../portfolios/portfolio.dto.js';
import { PriceHistoryQueryDto } from '../prices/price.dto.js';
import { CreateTransactionDto, UpdateTransactionDto } from '../transactions/transaction.dto.js';

const pipe = createValidationPipe();
const validate = (metatype: new () => object, value: unknown, type: ArgumentMetadata['type'] = 'body') =>
  pipe.transform(value, { type, metatype } as ArgumentMetadata) as Promise<Record<string, unknown>>;
/** Resolves to the error details, or fails the test if validation passed. */
async function details(metatype: new () => object, value: unknown) {
  try {
    await validate(metatype, value);
  } catch (e) {
    return (e as { getResponse(): { code: string; details: { path: string; message: string }[] } }).getResponse();
  }
  throw new Error('expected validation to fail');
}
const defined = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

const occurredAt = () => new Date(Date.now() - 60_000).toISOString();
const tx = (over: Record<string, unknown> = {}) => ({ type: 'BUY', quantity: '1.5', unit: 'CHI', price: 13_600_000, priceUnit: 'CHI', occurredAt: occurredAt(), ...over });

describe('validation pipe', () => {
  it('rejects unknown fields with the API error shape', async () => {
    expect(await details(CredentialsDto, { email: 'a@b.co', password: 'correct-horse', role: 'admin' })).toMatchObject({
      code: 'VALIDATION_ERROR',
      details: [{ path: 'role', message: 'property role should not exist' }],
    });
  });
  it('reports one message per field, type errors first', async () => {
    expect((await details(CredentialsDto, {})).details).toEqual([
      { path: 'email', message: 'must be a string' },
      { path: 'password', message: 'must be a string' },
    ]);
  });
  it('never echoes submitted values', async () => {
    expect(JSON.stringify(await details(CredentialsDto, { email: 'a@b.co', password: 'secret-but-short'.slice(0, 9) }))).not.toContain('secret');
  });
});

describe('CredentialsDto', () => {
  it('trims and lowercases the email', async () => {
    expect(defined(await validate(CredentialsDto, { email: ' A@B.Co ', password: 'correct-horse' }))).toEqual({ email: 'a@b.co', password: 'correct-horse' });
  });
  it.each(['a@b', '"a b"@x.com', 'ä@x.com', 'a..b@x.com'])('rejects email %s', async (email) => {
    expect((await details(CredentialsDto, { email, password: 'correct-horse' })).details).toEqual([{ path: 'email', message: 'must be a valid email' }]);
  });
  it('enforces password length', async () => {
    expect((await details(CredentialsDto, { email: 'a@b.co', password: 'short' })).details[0]!.message).toBe('must be at least 10 characters');
    expect((await details(CredentialsDto, { email: 'a@b.co', password: 'x'.repeat(129) })).details[0]!.message).toBe('must be at most 128 characters');
  });
});

describe('CreateTransactionDto', () => {
  it('normalises decimals to strings, occurredAt to a Date and a missing note to null', async () => {
    const at = occurredAt();
    const out = await validate(CreateTransactionDto, tx({ quantity: ' 2 ', occurredAt: at }));
    expect(out).toBeInstanceOf(CreateTransactionDto);
    expect(out).toMatchObject({ quantity: '2', price: '13600000', note: null, occurredAt: new Date(at) });
  });
  it.each([
    ['', null],
    ['  hi  ', 'hi'],
    [null, null],
  ])('note %j -> %j', async (note, expected) => {
    expect((await validate(CreateTransactionDto, tx({ note }))).note).toBe(expected);
  });
  it.each([0, '0', '-1', '0.00001', '1e3', 1e21, '123456789012345', null, true])('rejects quantity %j', async (quantity) => {
    expect((await details(CreateTransactionDto, tx({ quantity }))).details).toEqual([
      { path: 'quantity', message: 'must be a positive number with at most 4 decimals' },
    ]);
  });
  it.each(['2024-01-01T06:15:00Z', '2024-01-01T06:15:00.123456Z', '2024-01-01T13:15:00+07:00'])('accepts occurredAt %s', async (s) => {
    expect((await validate(CreateTransactionDto, tx({ occurredAt: s }))).occurredAt).toEqual(new Date(s));
  });
  it.each([
    ['2024-01-01', 'must be an ISO 8601 date-time'],
    ['2024-01-01T06:15Z', 'must be an ISO 8601 date-time'],
    ['2024-01-01T06:15:00', 'must be an ISO 8601 date-time'],
    ['2024-02-30T00:00:00Z', 'must be an ISO 8601 date-time'],
    [1_700_000_000_000, 'must be an ISO 8601 date-time'],
    ['1989-12-31T23:59:59Z', 'is too far in the past'],
    [new Date(Date.now() + 3_600_000).toISOString(), 'must not be in the future'],
  ])('rejects occurredAt %j', async (value, message) => {
    expect((await details(CreateTransactionDto, tx({ occurredAt: value }))).details).toEqual([{ path: 'occurredAt', message }]);
  });
  it('rejects bad enums and missing fields', async () => {
    expect((await details(CreateTransactionDto, tx({ type: 'buy', unit: 'KG' }))).details).toEqual([
      { path: 'type', message: 'must be one of BUY, SELL' },
      { path: 'unit', message: 'must be one of CHI, CAY, GRAM' },
    ]);
    const { price: _, ...noPrice } = tx();
    expect((await details(CreateTransactionDto, noPrice)).details.map((d) => d.path)).toEqual(['price']);
  });
});

describe('UpdateTransactionDto', () => {
  const update = async (body: unknown) => new NonEmptyBodyPipe().transform(await validate(UpdateTransactionDto, body)) as UpdateTransactionDto;
  async function updateDetails(body: unknown) {
    try {
      await update(body);
    } catch (e) {
      return (e as { getResponse(): { details: unknown } }).getResponse().details;
    }
    throw new Error('expected validation to fail');
  }

  it('passes only the fields that were sent (no note default)', async () => {
    expect(defined(await update({ type: 'SELL' }))).toEqual({ type: 'SELL' });
    expect(defined(await update({ quantity: 2, unit: 'CAY' }))).toEqual({ quantity: '2', unit: 'CAY' });
  });
  it('null or "" clears the note', async () => {
    expect((await update({ note: null })).note).toBeNull();
    expect((await update({ note: '  ' })).note).toBeNull();
  });
  it('rejects an empty body', async () => {
    expect(await updateDetails({})).toEqual([{ path: '', message: 'nothing to update' }]);
  });
  it.each([
    [{ quantity: '2' }, 'unit', 'quantity and unit must be sent together'],
    [{ unit: 'CAY' }, 'unit', 'quantity and unit must be sent together'],
    [{ price: '1' }, 'priceUnit', 'price and priceUnit must be sent together'],
    [{ priceUnit: 'CHI' }, 'priceUnit', 'price and priceUnit must be sent together'],
  ])('requires pairs: %j', async (body, path, message) => {
    expect(await updateDetails(body)).toEqual([{ path, message }]);
  });
  it.each([{ quantity: null, unit: 'CHI' }, { type: null }, { occurredAt: null }, { unit: null }])('rejects null in %j', async (body) => {
    expect(await updateDetails(body)).toHaveLength(1);
  });
});

describe('other DTOs', () => {
  it('portfolio: trims name and defaults assetType', async () => {
    expect(defined(await validate(CreatePortfolioDto, { name: '  Savings ' }))).toEqual({ name: 'Savings', assetType: 'GOLD' });
    expect((await details(CreatePortfolioDto, { name: '   ' })).details).toEqual([{ path: 'name', message: 'must be 1 to 60 characters' }]);
    expect((await details(CreatePortfolioDto, { name: 'x', assetType: null })).details[0]!.path).toBe('assetType');
  });
  it('price history query: defaults, rejects arrays and unknown params', async () => {
    expect(defined(await validate(PriceHistoryQueryDto, {}, 'query'))).toEqual({ product: 'SJC_1L', range: '30d' });
    expect((await details(PriceHistoryQueryDto, { range: ['7d', '30d'] })).details[0]!.path).toBe('range');
    expect((await details(PriceHistoryQueryDto, { x: '1' })).details[0]!.path).toBe('x');
  });
  it('id param must be a UUID', async () => {
    expect((await details(IdParamDto, { id: 'nope' })).details).toEqual([{ path: 'id', message: 'must be a valid UUID' }]);
    await expect(validate(IdParamDto, { id: '6f1c1b2e-3c4d-4e5f-8a9b-0c1d2e3f4a5b' }, 'param')).resolves.toBeInstanceOf(IdParamDto);
  });
});

describe('parseIsoDateTime', () => {
  it('rejects impossible calendar dates instead of rolling over', () => {
    expect(parseIsoDateTime('2023-02-29T00:00:00Z')).toBeNull();
    expect(parseIsoDateTime('2024-02-29T00:00:00Z')).toEqual(new Date('2024-02-29T00:00:00Z'));
  });
});
