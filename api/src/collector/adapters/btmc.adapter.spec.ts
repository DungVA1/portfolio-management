import { readFileSync } from 'node:fs';
import { BtmcAdapter, parseBtmcHomepage } from './btmc.adapter.js';
import { PriceSourceError } from './price-source.adapter.js';

const fixture = readFileSync(new URL('./__fixtures__/btmc-home.html', import.meta.url), 'utf8');

describe('BTMC adapter', () => {
  it('parses the SJC bar row into VND per luong with the Vietnam update time', () => {
    const [p] = parseBtmcHomepage(fixture);
    expect(p!.productCode).toBe('SJC_1L');
    // 12950 x 1,000 VND per chi x 10 chi
    expect(p!.buyPrice.toString()).toBe('129500000');
    expect(p!.sellPrice.toString()).toBe('136000000');
    // 27/11/2026 16:37 in Asia/Ho_Chi_Minh = 09:37 UTC
    expect(p!.sourceUpdatedAt.toISOString()).toBe('2026-11-27T09:37:00.000Z');
  });

  it('fails clearly when the layout changes', () => {
    expect(() => parseBtmcHomepage('<html><body>maintenance</body></html>')).toThrow(PriceSourceError);
    expect(() => parseBtmcHomepage(fixture.replace(/Cập nhật lúc/g, 'Updated'))).toThrow(/update time/);
    expect(() => parseBtmcHomepage(fixture.replace('13600', 'Liên hệ'))).toThrow(/sell price/);
  });

  it('sends an honest User-Agent and surfaces HTTP errors', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('blocked', { status: 403 }));
    await expect(new BtmcAdapter(fetchMock).fetchLatest()).rejects.toThrow('BTMC: HTTP 403');
    const init = fetchMock.mock.calls[0]![1] as RequestInit;
    expect((init.headers as Record<string, string>)['User-Agent']).toMatch(/price-collector/);
  });

  it.each(['UND_ERR_CONNECT_TIMEOUT', 'ENOTFOUND', 'ECONNRESET', 'CERT_HAS_EXPIRED'])(
    'reports the underlying %s network code',
    async (code) => {
      const cause = Object.assign(new Error('upstream details'), { code });
      const fetchMock = vi.fn().mockRejectedValue(new TypeError('fetch failed', { cause }));
      await expect(new BtmcAdapter(fetchMock).fetchLatest()).rejects.toThrow(`BTMC: request failed (${code})`);
    },
  );

  it('identifies the request timeout', async () => {
    const fetchMock = vi.fn().mockRejectedValue(new DOMException('request expired', 'TimeoutError'));
    await expect(new BtmcAdapter(fetchMock).fetchLatest()).rejects.toThrow('BTMC: request failed (TimeoutError)');
  });

  it('does not copy arbitrary upstream messages or invalid codes into the error message', async () => {
    const cause = Object.assign(new Error('sensitive upstream details'), { code: 'invalid code with sensitive details' });
    const fetchMock = vi.fn().mockRejectedValue(new TypeError('fetch failed', { cause }));
    await expect(new BtmcAdapter(fetchMock).fetchLatest()).rejects.toThrow('BTMC: request failed (network error)');
  });
});
