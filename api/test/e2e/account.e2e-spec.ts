import { createTestApp, ORIGIN, registerUser, type TestApp } from './app.js';

const cookieOf = (res: { headers: Record<string, unknown> }) =>
  ((res.headers['set-cookie'] as string[] | undefined) ?? []).find((c) => c.startsWith('refresh_token='));

describe('account', () => {
  let t: TestApp;
  beforeAll(async () => {
    t = await createTestApp();
  });
  beforeEach(() => t.redis.flushdb());
  afterAll(() => t.close());

  it('updates the display name, never the email', async () => {
    const u = await registerUser(t);
    const me = await t.http().get('/api/v1/auth/me').set('Authorization', u.auth).expect(200);
    expect(me.body.name).toBeNull();

    const updated = await t.http().patch('/api/v1/auth/me').set('Authorization', u.auth).send({ name: '  Dung  ' }).expect(200);
    expect(updated.body).toMatchObject({ email: u.email, name: 'Dung' });
    expect((await t.http().get('/api/v1/auth/me').set('Authorization', u.auth).expect(200)).body.name).toBe('Dung');

    await t.http().patch('/api/v1/auth/me').set('Authorization', u.auth).send({ name: 'x', email: 'other@example.test' }).expect(400);
    await t.http().patch('/api/v1/auth/me').set('Authorization', u.auth).send({}).expect(400);
    await t.http().patch('/api/v1/auth/me').set('Authorization', u.auth).send({ name: 'x'.repeat(61) }).expect(400);
    expect((await t.http().patch('/api/v1/auth/me').set('Authorization', u.auth).send({ name: null }).expect(200)).body.name).toBeNull();
    await t.http().patch('/api/v1/auth/me').send({ name: 'x' }).expect(401);
  });

  it('changes the password: needs the current one, signs out other sessions, keeps this one', async () => {
    const u = await registerUser(t);
    const other = await t.http().post('/api/v1/auth/login').send({ email: u.email, password: 'correct-horse-battery' }).expect(200);
    const otherCookie = cookieOf(other)!.split(';')[0]!;
    const change = (body: object) => t.http().post('/api/v1/auth/change-password').set('Origin', ORIGIN).set('Authorization', u.auth).set('Cookie', u.cookie).send(body);

    expect((await change({ currentPassword: 'wrong-password-123', newPassword: 'brand-new-password' }).expect(400)).body.code).toBe('INVALID_CURRENT_PASSWORD');
    expect((await change({ currentPassword: 'correct-horse-battery', newPassword: 'short' }).expect(400)).body.details[0].path).toBe('newPassword');
    expect((await change({ currentPassword: 'correct-horse-battery', newPassword: 'correct-horse-battery' }).expect(400)).body.details).toEqual([
      { path: 'newPassword', message: 'must be different from the current password' },
    ]);

    const ok = await change({ currentPassword: 'correct-horse-battery', newPassword: 'brand-new-password' }).expect(200);
    expect(ok.body).toMatchObject({ user: { email: u.email }, accessToken: expect.any(String) });
    expect(ok.headers['cache-control']).toBe('no-store');
    const newCookie = cookieOf(ok)!.split(';')[0]!;

    // old refresh tokens (this device's previous one and the other device) no longer work; the new one does
    await t.http().post('/api/v1/auth/refresh').set('Cookie', otherCookie).expect(401);
    await t.http().post('/api/v1/auth/refresh').set('Cookie', newCookie).expect(200);

    await t.redis.flushdb(); // the attempts above count towards the per-email limit
    await t.http().post('/api/v1/auth/login').send({ email: u.email, password: 'correct-horse-battery' }).expect(401);
    await t.http().post('/api/v1/auth/login').send({ email: u.email, password: 'brand-new-password' }).expect(200);
  });

  it('rejects change-password from another origin or without a token', async () => {
    const u = await registerUser(t);
    const body = { currentPassword: 'correct-horse-battery', newPassword: 'brand-new-password' };
    await t.http().post('/api/v1/auth/change-password').set('Origin', 'https://evil.example').set('Authorization', u.auth).send(body).expect(403);
    await t.http().post('/api/v1/auth/change-password').set('Origin', ORIGIN).send(body).expect(401);
  });

  it('limits current-password guesses per account', async () => {
    const u = await registerUser(t);
    const limit = t.env.THROTTLE_AUTH_LIMIT;
    for (let i = 0; i < limit; i++) {
      await t.http().post('/api/v1/auth/change-password').set('Origin', ORIGIN).set('Authorization', u.auth).send({ currentPassword: `wrong-password-${i}`, newPassword: 'brand-new-password' });
    }
    const res = await t.http().post('/api/v1/auth/change-password').set('Origin', ORIGIN).set('Authorization', u.auth).send({ currentPassword: 'correct-horse-battery', newPassword: 'brand-new-password' });
    expect(res.status).toBe(429);
  });
});
