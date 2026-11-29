import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api/errors';
import { AuthClient } from './auth-client';

const BASE = 'http://api.test.local';
const user = { id: 'u1', email: 'a@example.com', name: null, createdAt: '2026-01-01T00:00:00.000Z' };

function json(status: number, body?: unknown): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('AuthClient', () => {
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('restores through the first-party auth endpoint on init (credentials included)', async () => {
    fetchMock.mockResolvedValueOnce(json(200, { accessToken: 'tok1', expiresIn: 900, user }));
    const client = new AuthClient(BASE, '');
    await expect(client.init()).resolves.toBe(true);
    expect(client.getSnapshot()).toEqual({ status: 'authenticated', user });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe('/api/v1/auth/refresh');
    expect(init?.credentials).toBe('include');
    expect(init?.method).toBe('POST');
  });

  it('becomes anonymous when refresh fails', async () => {
    fetchMock.mockResolvedValueOnce(json(401, { code: 'INVALID_REFRESH_TOKEN', message: 'x' }));
    const client = new AuthClient(BASE);
    await expect(client.init()).resolves.toBe(false);
    expect(client.getSnapshot().status).toBe('anonymous');
  });

  it('sends the Bearer token without cookies, and retries once after refreshing on 401', async () => {
    fetchMock
      .mockResolvedValueOnce(json(200, { accessToken: 'old', expiresIn: 900, user })) // init
      .mockResolvedValueOnce(json(401, { code: 'UNAUTHORIZED', message: 'expired' })) // first try
      .mockResolvedValueOnce(json(200, { accessToken: 'new', expiresIn: 900, user })) // refresh
      .mockResolvedValueOnce(json(200, [{ id: 'p1' }])); // retry
    const client = new AuthClient(BASE);
    await client.init();
    await expect(client.request('/portfolios')).resolves.toEqual([{ id: 'p1' }]);

    const first = fetchMock.mock.calls[1]![1]!;
    expect((first.headers as Record<string, string>).Authorization).toBe('Bearer old');
    expect(first.credentials).toBe('omit');
    const retry = fetchMock.mock.calls[3]![1]!;
    expect((retry.headers as Record<string, string>).Authorization).toBe('Bearer new');
  });

  it('maps error bodies to ApiError with the stable code', async () => {
    fetchMock
      .mockResolvedValueOnce(json(200, { accessToken: 't', expiresIn: 900, user }))
      .mockResolvedValueOnce(
        json(422, {
          statusCode: 422,
          code: 'INSUFFICIENT_QUANTITY',
          message: 'no',
          details: { shortByChi: '1.0000' },
        }),
      );
    const client = new AuthClient(BASE);
    await client.init();
    const error = await client
      .request('/portfolios/p1/transactions', { method: 'POST', body: {} })
      .catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 422,
      code: 'INSUFFICIENT_QUANTITY',
      details: { shortByChi: '1.0000' },
    });
  });

  it('never writes tokens to web storage', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem');
    fetchMock.mockResolvedValueOnce(json(200, { accessToken: 'tok', expiresIn: 900, user }));
    const client = new AuthClient(BASE);
    await client.init();
    expect(setItem).not.toHaveBeenCalled();
    setItem.mockRestore();
  });

  it('clears the session on logout even if the request fails', async () => {
    fetchMock
      .mockResolvedValueOnce(json(200, { accessToken: 'tok', expiresIn: 900, user }))
      .mockRejectedValueOnce(new TypeError('network down'));
    const client = new AuthClient(BASE);
    await client.init();
    await client.logout();
    expect(client.getSnapshot()).toEqual({ status: 'anonymous', user: null });
    await expect(client.request('/auth/me')).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });

  it('updates the display name in the session snapshot', async () => {
    fetchMock
      .mockResolvedValueOnce(json(200, { accessToken: 'tok', expiresIn: 900, user }))
      .mockResolvedValueOnce(json(200, { ...user, name: 'Dung' }));
    const client = new AuthClient(BASE);
    await client.init();
    await client.updateProfile('Dung');
    const [url, init] = fetchMock.mock.calls[1]!;
    expect(url).toBe(`${BASE}/api/v1/auth/me`);
    expect(init).toMatchObject({
      method: 'PATCH',
      credentials: 'omit',
      body: JSON.stringify({ name: 'Dung' }),
    });
    expect(client.getSnapshot().user?.name).toBe('Dung');
  });

  it('changes the password with Bearer + cookie and switches to the new session', async () => {
    fetchMock
      .mockResolvedValueOnce(json(200, { accessToken: 'old', expiresIn: 900, user }))
      .mockResolvedValueOnce(json(200, { accessToken: 'new', expiresIn: 900, user }))
      .mockResolvedValueOnce(json(200, []));
    const client = new AuthClient(BASE);
    await client.init();
    await client.changePassword('current-password', 'brand-new-password');
    const [url, init] = fetchMock.mock.calls[1]!;
    expect(url).toBe(`${BASE}/api/v1/auth/change-password`);
    expect(init?.credentials).toBe('include');
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer old');
    await client.request('/portfolios');
    expect((fetchMock.mock.calls[2]![1]?.headers as Record<string, string>).Authorization).toBe('Bearer new');
  });

  it('keeps the session when the current password is wrong', async () => {
    fetchMock
      .mockResolvedValueOnce(json(200, { accessToken: 'tok', expiresIn: 900, user }))
      .mockResolvedValueOnce(json(400, { statusCode: 400, code: 'INVALID_CURRENT_PASSWORD', message: 'no' }));
    const client = new AuthClient(BASE);
    await client.init();
    await expect(client.changePassword('wrong-password', 'brand-new-password')).rejects.toMatchObject({
      code: 'INVALID_CURRENT_PASSWORD',
    });
    expect(client.getSnapshot()).toEqual({ status: 'authenticated', user });
  });
});
