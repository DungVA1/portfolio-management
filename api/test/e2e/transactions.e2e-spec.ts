import { createTestApp, registerUser, seedPrice, type TestApp } from './app.js';

type U = Awaited<ReturnType<typeof registerUser>>;
const tx = (type: 'BUY' | 'SELL', quantity: string, unit: string, price: string, priceUnit: string, occurredAt: string) => ({
  type,
  quantity,
  unit,
  price,
  priceUnit,
  occurredAt,
});

describe('transactions and portfolio analytics', () => {
  let t: TestApp;
  let u: U;
  const post = (body: object) => t.http().post(`/api/v1/portfolios/${u.portfolioId}/transactions`).set('Authorization', u.auth).send(body);

  beforeAll(async () => {
    t = await createTestApp();
    await t.prisma.goldPrice.deleteMany();
    await seedPrice(t, 129_500_000, 136_000_000); // 12,950,000 / 13,600,000 per chi
  });
  beforeEach(async () => {
    await t.redis.flushdb();
    u = await registerUser(t);
  });
  afterAll(() => t.close());

  it('scenario A through the API matches the spreadsheet', async () => {
    await post(tx('BUY', '2', 'CHI', '12000000', 'CHI', '2026-03-01T03:00:00Z')).expect(201);
    const big = await post(tx('BUY', '1', 'CAY', '125000000', 'CAY', '2026-03-05T03:00:00Z')).expect(201);
    expect(big.body).toMatchObject({ quantityChi: '10.0000', inputQuantity: '1.0000', inputUnit: 'CAY', pricePerChi: '12500000.00', totalAmount: '125000000' });
    await post(tx('SELL', '3', 'CHI', '13000000', 'CHI', '2026-03-10T03:00:00Z')).expect(201);

    const s = await t.http().get(`/api/v1/portfolios/${u.portfolioId}/summary`).set('Authorization', u.auth).expect(200);
    expect(s.body).toMatchObject({
      transactionCount: 3,
      quantity: { chi: '9.0000', cay: '0.9000', gram: '33.7500' },
      averageCostPerChi: '12416666.67',
      costBasis: '111750000',
      realisedPnl: '1750000',
      valueAtSellPrice: '122400000',
      valueAtBuyPrice: '116550000',
      spreadValue: '5850000',
      unrealisedPnlAtSellPrice: '10650000',
      unrealisedPnlAtBuyPrice: '4800000',
    });
  });

  it('rejects selling more than held, including via back-dated sells and deletes', async () => {
    const b = await post(tx('BUY', '5', 'CHI', '12000000', 'CHI', '2026-05-01T03:00:00Z')).expect(201);
    const over = await post(tx('SELL', '6', 'CHI', '13000000', 'CHI', '2026-05-02T03:00:00Z')).expect(422);
    expect(over.body).toMatchObject({ code: 'INSUFFICIENT_QUANTITY', details: { shortByChi: '1.0000' } });
    await post(tx('SELL', '1', 'CHI', '13000000', 'CHI', '2026-04-01T03:00:00Z')).expect(422); // before the buy
    await post(tx('SELL', '4', 'CHI', '13000000', 'CHI', '2026-05-03T03:00:00Z')).expect(201);
    // deleting the buy would leave the later sell uncovered
    expect((await t.http().delete(`/api/v1/transactions/${b.body.id}`).set('Authorization', u.auth).expect(422)).body.code).toBe('INSUFFICIENT_QUANTITY');
    // moving the buy after the sell is rejected too
    await t.http().patch(`/api/v1/transactions/${b.body.id}`).set('Authorization', u.auth).send({ occurredAt: '2026-06-01T03:00:00Z' }).expect(422);
    expect(await t.prisma.transaction.count({ where: { portfolioId: u.portfolioId } })).toBe(2);
  });

  it('edits and deletes replay the history', async () => {
    const b = await post(tx('BUY', '2', 'CHI', '10000000', 'CHI', '2026-02-01T03:00:00Z')).expect(201);
    await t.http().patch(`/api/v1/transactions/${b.body.id}`).set('Authorization', u.auth).send({ price: '11000000', priceUnit: 'CHI', note: 'fixed price' }).expect(200);
    let s = await t.http().get(`/api/v1/portfolios/${u.portfolioId}/summary`).set('Authorization', u.auth).expect(200);
    expect(s.body.averageCostPerChi).toBe('11000000.00');
    await t.http().delete(`/api/v1/transactions/${b.body.id}`).set('Authorization', u.auth).expect(204);
    s = await t.http().get(`/api/v1/portfolios/${u.portfolioId}/summary`).set('Authorization', u.auth).expect(200);
    expect(s.body).toMatchObject({ transactionCount: 0, costBasis: '0' });
  });

  it('validates input', async () => {
    const future = new Date(Date.now() + 86_400_000).toISOString();
    expect((await post(tx('BUY', '1', 'CHI', '1', 'CHI', future)).expect(400)).body.details[0].path).toBe('occurredAt');
    await post(tx('BUY', '0', 'CHI', '1', 'CHI', '2026-01-01T00:00:00Z')).expect(400);
    await post(tx('BUY', '-1', 'CHI', '1', 'CHI', '2026-01-01T00:00:00Z')).expect(400);
    await post(tx('BUY', '1', 'LUONG', '1', 'CHI', '2026-01-01T00:00:00Z')).expect(400);
    await post({ ...tx('BUY', '1', 'CHI', '1', 'CHI', '2026-01-01T00:00:00Z'), portfolioId: 'x' }).expect(400);
    await t.http().patch(`/api/v1/transactions/00000000-0000-4000-8000-000000000000`).set('Authorization', u.auth).send({ quantity: '1' }).expect(400);
    const empty = await t.http().patch(`/api/v1/transactions/00000000-0000-4000-8000-000000000000`).set('Authorization', u.auth).send({}).expect(400);
    expect(empty.body.details).toEqual([{ path: '', message: 'nothing to update' }]);
    const badId = await t.http().get('/api/v1/portfolios/not-a-uuid/transactions').set('Authorization', u.auth).expect(400);
    expect(badId.body).toMatchObject({ code: 'VALIDATION_ERROR', details: [{ path: 'id', message: 'must be a valid UUID' }] });
  });

  it('a PATCH changes only the fields it sends', async () => {
    const b = await post({ ...tx('BUY', '2', 'CHI', '10000000', 'CHI', '2026-02-01T03:00:00Z'), note: 'keep me' }).expect(201);
    const patched = await t.http().patch(`/api/v1/transactions/${b.body.id}`).set('Authorization', u.auth).send({ quantity: 3, unit: 'CHI' }).expect(200);
    expect(patched.body).toMatchObject({ note: 'keep me', quantityChi: '3.0000', pricePerChi: '10000000.00', occurredAt: '2026-02-01T03:00:00.000Z' });
    const cleared = await t.http().patch(`/api/v1/transactions/${b.body.id}`).set('Authorization', u.auth).send({ note: null }).expect(200);
    expect(cleared.body.note).toBeNull();
  });

  it('timeline returns value points and buy/sell markers', async () => {
    const recent = new Date(Date.now() - 2 * 86_400_000).toISOString();
    await post(tx('BUY', '1', 'CHI', '13000000', 'CHI', recent)).expect(201);
    const res = await t.http().get(`/api/v1/portfolios/${u.portfolioId}/timeline?range=7d`).set('Authorization', u.auth).expect(200);
    expect(res.body.markers).toEqual([expect.objectContaining({ type: 'BUY', quantityChi: '1.0000', pricePerChi: '13000000' })]);
    expect(res.body.points.at(-1)).toMatchObject({ quantityChi: '1.0000', value: '13600000' });
    expect(res.body.prices.length).toBeGreaterThan(0);
  });
});

describe('entitlement limits with BILLING_ENABLED=true', () => {
  it('allows three portfolios including the default Gold portfolio', async () => {
    const paid = await createTestApp({ BILLING_ENABLED: 'true' });
    const u1 = await registerUser(paid);
    await paid.http().post('/api/v1/portfolios').set('Authorization', u1.auth).send({ name: 'Gold savings' }).expect(201);
    await paid.http().post('/api/v1/portfolios').set('Authorization', u1.auth).send({ name: 'Gold gifts' }).expect(201);
    const res = await paid.http().post('/api/v1/portfolios').set('Authorization', u1.auth).send({ name: 'Fourth portfolio' }).expect(403);
    expect(res.body).toMatchObject({ code: 'LIMIT_REACHED', feature: 'portfolio.max_count', limit: 3 });
    const me = await paid.http().get('/api/v1/auth/me').set('Authorization', u1.auth).expect(200);
    expect(me.body.entitlements.billingEnabled).toBe(true);
    await paid.close();

    const free = await createTestApp({ BILLING_ENABLED: 'false' });
    const u2 = await registerUser(free);
    await free.http().post('/api/v1/portfolios').set('Authorization', u2.auth).send({ name: 'Coins' }).expect(201);
    await free.close();
  });
});
