import { diagnoseBtmc, networkError } from './collector-diagnostics.js';

describe('BTMC runtime diagnostics', () => {
  it('compares both fixed URLs and TLS for each resolved address family', async () => {
    const addresses = [{ address: '192.0.2.1', family: 4 }, { address: '2001:db8::1', family: 6 }];
    const probeTls = vi.fn<(address: LookupAddress) => Promise<Record<string, unknown>>>().mockResolvedValue({ ok: true, stage: 'tls' });
    const fetchImpl = vi.fn().mockImplementation(() => Promise.resolve(new Response('', { status: 200, headers: { 'Content-Type': 'application/json' } })));
    const result = await diagnoseBtmc({ lookup: () => Promise.resolve(addresses), probeTls, fetchImpl });
    expect(result.dns.addresses).toEqual(addresses);
    expect(probeTls.mock.calls.map((call) => call[0])).toEqual(addresses);
    const urls = fetchImpl.mock.calls.map((call) => new URL(String(call[0])));
    expect(urls.map((url) => url.origin)).toEqual(['https://btmc.vn', 'https://btmc.vn']);
    expect(urls.map((url) => url.pathname)).toEqual(['/', '/ProductHome/getGoldDate']);
    expect(urls[1]!.searchParams.get('date')).toMatch(/^\d{2}\/\d{2}\/\d{4}$/);
    expect(result.http.every((probe) => probe.receivedResponse && probe.status === 200)).toBe(true);
  });

  it('distinguishes a received HTTP error from a fetch connection timeout', async () => {
    const cause = Object.assign(new Error('connection details'), { code: 'UND_ERR_CONNECT_TIMEOUT' });
    const fetchImpl = vi.fn()
      .mockRejectedValueOnce(new TypeError('fetch failed', { cause }))
      .mockResolvedValueOnce(new Response('not included in diagnostics', { status: 500 }));
    const result = await diagnoseBtmc({ lookup: () => Promise.resolve([]), fetchImpl });
    expect(result.http[0]).toMatchObject({ receivedResponse: false, error: { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } } });
    expect(result.http[1]).toMatchObject({ receivedResponse: true, status: 500 });
    expect(JSON.stringify(result)).not.toContain('not included in diagnostics');
  });

  it('reports DNS errors without attempting direct-address TLS probes', async () => {
    const probeTls = vi.fn();
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError('fetch failed'));
    const result = await diagnoseBtmc({
      lookup: () => Promise.reject(Object.assign(new Error('lookup failed'), { code: 'ENOTFOUND' })), probeTls, fetchImpl,
    });
    expect(result.dns).toMatchObject({ addresses: [], error: { code: 'ENOTFOUND' } });
    expect(probeTls).not.toHaveBeenCalled();
  });

  it('includes nested network codes without error messages, stacks or arbitrary fields', () => {
    const failure = new TypeError('sensitive message', {
      cause: new AggregateError([Object.assign(new Error('private details'), { code: 'ENETUNREACH', token: 'private-token' })]),
    });
    const result = networkError(failure);
    expect(result).toMatchObject({ cause: { errors: [{ code: 'ENETUNREACH' }] } });
    expect(JSON.stringify(result)).not.toMatch(/sensitive|private|stack|token/);
  });
});
import type { LookupAddress } from 'node:dns';
