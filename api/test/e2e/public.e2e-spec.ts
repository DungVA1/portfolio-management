import { createTestApp, seedPrice, type TestApp } from './app.js';

describe('public API (health, prices, rate limit)', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
    await t.prisma.goldPrice.deleteMany();
  });
  afterAll(() => t.close());

  it('GET /health reports database and redis', async () => {
    const res = await t.http().get('/api/v1/health').expect(200);
    expect(res.body).toEqual({ status: 'ok', checks: { database: 'ok', redis: 'ok' } });
  });

  it('returns PRICE_NOT_AVAILABLE before any price exists', async () => {
    const res = await t.http().get('/api/v1/prices/latest').expect(503);
    expect(res.body.code).toBe('PRICE_NOT_AVAILABLE');
  });

  it('serves latest and history with cache headers', async () => {
    await seedPrice(t, 120_000_000, 125_000_000, new Date('2026-01-10T03:00:00Z'));
    await seedPrice(t, 129_500_000, 136_000_000, new Date(Date.now() - 60_000));
    const latest = await t.http().get('/api/v1/prices/latest?product=SJC_1L').expect(200);
    expect(latest.headers['cache-control']).toBe('public, max-age=60');
    expect(latest.body).toMatchObject({ buyPrice: '129500000', sellPricePerChi: '13600000', spread: '6500000', stale: true });

    const h30 = await t.http().get('/api/v1/prices/history?range=30d').expect(200);
    expect(h30.headers['cache-control']).toBe('public, max-age=300');
    expect(h30.body.points).toHaveLength(1);
    expect(h30.body.previousPoint).toMatchObject({ t: '2026-01-10T03:00:00.000Z', buyPrice: '120000000' });
    const all = await t.http().get('/api/v1/prices/history?range=all').expect(200);
    expect(Object.keys(all.body).sort()).toEqual(['points', 'previousPoint']);
    expect(all.body.points).toHaveLength(2);
    expect(all.body.previousPoint).toBeNull();
  });

  it('rejects unknown query values', async () => {
    const res = await t.http().get('/api/v1/prices/history?range=2w').expect(400);
    expect(res.body.code).toBe('VALIDATION_ERROR');
    await t.http().get('/api/v1/prices/latest?product=SJC_1L&debug=1').expect(400);
  });

  it('returns 429 with Retry-After once the public limit is exceeded', async () => {
    await t.redis.flushdb();
    for (let i = 0; i < t.env.THROTTLE_PUBLIC_LIMIT; i++) await t.http().get('/api/v1/health').expect(200);
    const res = await t.http().get('/api/v1/health').expect(429);
    expect(res.body.code).toBe('RATE_LIMITED');
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('never leaks stack traces', async () => {
    const res = await t.http().get('/api/v1/does-not-exist');
    expect(res.status).toBe(404);
    expect(JSON.stringify(res.body)).not.toMatch(/at .*\.js/);
  });
});
