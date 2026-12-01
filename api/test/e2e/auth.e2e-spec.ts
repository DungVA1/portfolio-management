import { JwtService } from '@nestjs/jwt';
import { createTestApp, ORIGIN, registerUser, type TestApp } from './app.js';

const cookieOf = (res: { headers: Record<string, unknown> }) =>
  ((res.headers['set-cookie'] as string[] | undefined) ?? []).find((c) => c.startsWith('refresh_token='));

describe('auth', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.redis.flushdb());
  afterAll(() => t.close());

  it('register creates the default Gold portfolio and a secure refresh cookie', async () => {
    const stamp = Date.now();
    const res = await t.http().post('/api/v1/auth/register').send({ email: ` New.User${stamp}@Example.Test `, password: 'correct-horse-battery' }).expect(201);
    expect(res.body.user.email).toBe(`new.user${stamp}@example.test`);
    expect(Object.keys(res.body).sort()).toEqual(['accessToken', 'user']);
    expect(Object.keys(res.body.user).sort()).toEqual(['createdAt', 'email', 'name', 'plan']);
    const cookie = cookieOf(res)!;
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).toMatch(/Path=\/api\/v1\/auth/);
    const portfolios = await t.http().get('/api/v1/portfolios').set('Authorization', `Bearer ${res.body.accessToken}`).expect(200);
    expect(portfolios.body).toEqual([expect.objectContaining({ name: 'Gold', assetType: 'GOLD', transactionCount: 0 })]);
    const user = await t.prisma.user.findUniqueOrThrow({ where: { email: `new.user${stamp}@example.test` } });
    expect(user.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it('rejects duplicate emails, weak passwords and unknown fields', async () => {
    const u = await registerUser(t);
    expect((await t.http().post('/api/v1/auth/register').send({ email: u.email, password: 'correct-horse-battery' }).expect(409)).body.code).toBe('EMAIL_TAKEN');
    expect((await t.http().post('/api/v1/auth/register').send({ email: `x${Date.now()}@example.test`, password: 'short' }).expect(400)).body.code).toBe('VALIDATION_ERROR');
    await t.http().post('/api/v1/auth/register').send({ email: `y${Date.now()}@example.test`, password: 'correct-horse-battery', role: 'admin' }).expect(400);
  });

  it('login succeeds with the right password and fails uniformly otherwise', async () => {
    const u = await registerUser(t);
    await t.http().post('/api/v1/auth/login').send({ email: u.email, password: 'correct-horse-battery' }).expect(200);
    const wrong = await t.http().post('/api/v1/auth/login').send({ email: u.email, password: 'wrong-password-123' }).expect(401);
    const unknown = await t.http().post('/api/v1/auth/login').send({ email: 'nobody@example.test', password: 'wrong-password-123' }).expect(401);
    expect(wrong.body).toEqual(unknown.body);
    expect(wrong.body.code).toBe('INVALID_CREDENTIALS');
  });

  it('rotates refresh tokens; a concurrent duplicate is rejected without logging out', async () => {
    const u = await registerUser(t);
    const first = await t.http().post('/api/v1/auth/refresh').set('Origin', ORIGIN).set('Cookie', u.cookie).expect(200);
    const rotated = cookieOf(first)!.split(';')[0]!;
    expect(rotated).not.toBe(u.cookie);
    // same old cookie again within the grace window (second tab): rejected, new session survives
    expect((await t.http().post('/api/v1/auth/refresh').set('Cookie', u.cookie).expect(401)).body.code).toBe('INVALID_REFRESH_TOKEN');
    await t.http().post('/api/v1/auth/refresh').set('Cookie', rotated).expect(200);
  });

  it('revokes every session when a rotated token is reused later (theft)', async () => {
    const u = await registerUser(t);
    const first = await t.http().post('/api/v1/auth/refresh').set('Cookie', u.cookie).expect(200);
    const rotated = cookieOf(first)!.split(';')[0]!;
    // pretend the rotation happened a minute ago
    await t.prisma.refreshToken.updateMany({ where: { revokedAt: { not: null }, user: { email: u.email } }, data: { revokedAt: new Date(Date.now() - 60_000) } });
    await t.http().post('/api/v1/auth/refresh').set('Cookie', u.cookie).expect(401);
    await t.http().post('/api/v1/auth/refresh').set('Cookie', rotated).expect(401);
  });

  it('stores refresh tokens only as hashes', async () => {
    const u = await registerUser(t);
    const raw = u.cookie.split('=')[1]!;
    expect(await t.prisma.refreshToken.count({ where: { tokenHash: raw } })).toBe(0);
  });

  it('logout revokes the refresh token and clears the cookie', async () => {
    const u = await registerUser(t);
    const res = await t.http().post('/api/v1/auth/logout').set('Origin', ORIGIN).set('Cookie', u.cookie).expect(204);
    expect(cookieOf(res)).toMatch(/refresh_token=;/);
    await t.http().post('/api/v1/auth/refresh').set('Cookie', u.cookie).expect(401);
  });

  it('rejects cookie endpoints called from another origin', async () => {
    const u = await registerUser(t);
    expect((await t.http().post('/api/v1/auth/refresh').set('Origin', 'https://evil.example').set('Cookie', u.cookie).expect(403)).body.code).toBe('FORBIDDEN');
  });

  it('GET /auth/me returns the user with entitlements (all unlocked while billing is off)', async () => {
    const u = await registerUser(t);
    const me = await t.http().get('/api/v1/auth/me').set('Authorization', u.auth).expect(200);
    expect(me.body).toMatchObject({ email: u.email, plan: { code: 'FREE' }, entitlements: { billingEnabled: false } });
    expect(Object.keys(me.body.entitlements.features).sort()).toEqual(['portfolio.banking', 'portfolio.crypto', 'portfolio.max_count', 'portfolio.max_transactions']);
    expect(me.body.entitlements.features['portfolio.crypto']).toEqual({ enabled: true, limit: null });
    expect(me.body).not.toHaveProperty('passwordHash');
  });

  it('rejects missing, malformed and refresh-secret-signed access tokens', async () => {
    await t.http().get('/api/v1/auth/me').expect(401);
    await t.http().get('/api/v1/auth/me').set('Authorization', 'Bearer not-a-jwt').expect(401);
    const u = await registerUser(t);
    await t.http().get('/api/v1/auth/me').set('Authorization', u.auth).expect(200);
    const forged = t.app.get(JwtService).sign({ sub: t.app.get(JwtService).decode(u.token).sub, typ: 'access' }, { secret: t.env.JWT_REFRESH_SECRET });
    await t.http().get('/api/v1/auth/me').set('Authorization', `Bearer ${forged}`).expect(401);
  });

  it('rate limits login attempts with 429 and Retry-After', async () => {
    const u = await registerUser(t);
    await t.redis.flushdb();
    for (let i = 0; i < t.env.THROTTLE_AUTH_LIMIT; i++) {
      await t.http().post('/api/v1/auth/login').send({ email: u.email, password: 'wrong-password-123' }).expect(401);
    }
    const res = await t.http().post('/api/v1/auth/login').send({ email: u.email, password: 'correct-horse-battery' }).expect(429);
    expect(res.body.code).toBe('RATE_LIMITED');
    expect(Number(res.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('auth limits do not apply to authenticated routes', async () => {
    const u = await registerUser(t);
    for (let i = 0; i < t.env.THROTTLE_AUTH_LIMIT + 3; i++) await t.http().get('/api/v1/portfolios').set('Authorization', u.auth).expect(200);
  });
});
