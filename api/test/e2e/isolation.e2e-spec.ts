import { createTestApp, registerUser, seedPrice, type TestApp } from './app.js';

const buy = { type: 'BUY', quantity: '2', unit: 'CHI', price: '12000000', priceUnit: 'CHI', occurredAt: '2026-03-01T03:00:00Z' };

describe('data isolation between users (IDOR)', () => {
  let t: TestApp;
  let a: Awaited<ReturnType<typeof registerUser>>;
  let b: Awaited<ReturnType<typeof registerUser>>;
  let aTxId: string;

  beforeAll(async () => {
    t = await createTestApp();
    await seedPrice(t);
    a = await registerUser(t);
    b = await registerUser(t);
    const res = await t.http().post(`/api/v1/portfolios/${a.portfolioId}/transactions`).set('Authorization', a.auth).send(buy).expect(201);
    aTxId = res.body.id;
  });
  afterAll(() => t.close());

  it("B's portfolio list does not contain A's portfolio", async () => {
    const res = await t.http().get('/api/v1/portfolios').set('Authorization', b.auth).expect(200);
    expect(res.body.map((p: { id: string }) => p.id)).toEqual([b.portfolioId]);
  });

  it.each([
    ['GET', () => `/api/v1/portfolios/${a.portfolioId}`],
    ['GET', () => `/api/v1/portfolios/${a.portfolioId}/transactions`],
    ['GET', () => `/api/v1/portfolios/${a.portfolioId}/summary`],
    ['GET', () => `/api/v1/portfolios/${a.portfolioId}/timeline`],
  ])('B cannot read A via %s %s', async (_m, path) => {
    const res = await t.http().get(path()).set('Authorization', b.auth).expect(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });

  it("B cannot add, change or delete A's transactions", async () => {
    await t.http().post(`/api/v1/portfolios/${a.portfolioId}/transactions`).set('Authorization', b.auth).send(buy).expect(404);
    await t.http().patch(`/api/v1/transactions/${aTxId}`).set('Authorization', b.auth).send({ note: 'hacked' }).expect(404);
    await t.http().delete(`/api/v1/transactions/${aTxId}`).set('Authorization', b.auth).expect(404);
    const tx = await t.prisma.transaction.findUniqueOrThrow({ where: { id: aTxId } });
    expect(tx.note).toBeNull();
  });

  it("B's totals do not include A's holdings", async () => {
    const res = await t.http().get('/api/v1/summary').set('Authorization', b.auth).expect(200);
    expect(res.body.portfolios).toEqual([expect.objectContaining({ id: b.portfolioId, quantity: { chi: '0.0000' }, valueAtBuyPrice: '0' })]);
    const resA = await t.http().get('/api/v1/summary').set('Authorization', a.auth).expect(200);
    expect(resA.body.portfolios).toEqual([expect.objectContaining({ id: a.portfolioId, quantity: { chi: '2.0000' }, valueAtBuyPrice: '25900000' })]);
  });
});
