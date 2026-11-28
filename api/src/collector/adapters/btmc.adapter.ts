import * as cheerio from 'cheerio';
import { dec } from '../../common/decimal.js';
import { dayRange, fromVnWallClock } from '../../common/timezone.js';
import { CHI_PER_CAY } from '../../common/units.js';
import { COLLECTOR_USER_AGENT, PriceSourceError, type PricePoint, type PriceSourceAdapter } from './price-source.adapter.js';

export const BTMC_URL = 'https://btmc.vn/';
/** Daily prices used by https://btmc.vn/gia-vang-theo-ngay.html (GET ?date=dd/MM/yyyy, JSON). */
export const BTMC_HISTORY_URL = 'https://btmc.vn/ProductHome/getGoldDate';
/**
 * The daily endpoint has no time of day. History rows are stored at this Vietnam wall-clock time
 * under a separate source so they are never confused with collected prices. APPROXIMATE.
 */
export const BTMC_HISTORY_HOUR = 17;
/** Pause between history requests (low rate, PLAN.md section 7). */
export const BTMC_HISTORY_DELAY_MS = 2000;
const SJC_BAR_LABEL = 'VÀNG MIẾNG SJC';

/**
 * BTMC shows "ĐVT 1 = 1.000 VNĐ" (1 unit = 1,000 VND) and does not state per chi or per luong.
 * Per chi is inferred from the price level (docs/price-source.md). UNVERIFIED: confirm with BTMC.
 */
const VALUE_UNIT_VND = 1000;
const PRICE_IS_PER_CHI = true;

const normalise = (s: string) => s.normalize('NFC').replace(/\s+/g, ' ').trim().toUpperCase();

function parseAmount(raw: string, what: string): ReturnType<typeof dec> {
  const digits = raw.replace(/<[^>]*>/g, '').replace(/[.,\s]/g, '');
  if (!/^\d+$/.test(digits)) throw new PriceSourceError(`BTMC: ${what} is not a number`);
  const perUnit = dec(digits).mul(VALUE_UNIT_VND);
  return PRICE_IS_PER_CHI ? perUnit.mul(CHI_PER_CAY) : perUnit; // -> VND per luong
}

/** Parse the BTMC home page. Exported for tests (fixtures in __fixtures__). */
export function parseBtmcHomepage(html: string): PricePoint[] {
  const $ = cheerio.load(html);
  const nameCell = $('td')
    .filter((_, el) => normalise($(el).text()) === SJC_BAR_LABEL)
    .first();
  if (nameCell.length === 0) throw new PriceSourceError('BTMC: SJC bar row not found (page layout changed?)');

  const following = nameCell.nextAll('td').toArray().map((el) => $(el).text().trim());
  // columns after the name: purity, buy, sell
  if (following.length < 3) throw new PriceSourceError('BTMC: SJC bar row has too few columns');
  const buyPrice = parseAmount(following[1]!, 'buy price');
  const sellPrice = parseAmount(following[2]!, 'sell price');

  // the first "Cập nhật lúc dd/MM/yyyy HH:mm" after the SJC row belongs to the gold table
  const text = html.normalize('NFC');
  const after = text.slice(text.indexOf(SJC_BAR_LABEL));
  const m = /Cập nhật lúc\s+(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2})/.exec(after);
  if (!m) throw new PriceSourceError('BTMC: update time not found');
  const [, dd, mm, yyyy, hh, mi] = m.map(Number) as [number, number, number, number, number, number];
  const sourceUpdatedAt = fromVnWallClock(yyyy, mm, dd, hh, mi); // assumed Vietnam time (UNVERIFIED)
  if (Number.isNaN(sourceUpdatedAt.getTime())) throw new PriceSourceError('BTMC: invalid update time');

  return [{ productCode: 'SJC_1L', buyPrice, sellPrice, sourceUpdatedAt }];
}

type BtmcDayResponse = { Data?: { sjcmua?: string | null; sjcban?: string | null } | null };

/** Parse one day from the daily endpoint. `day` is yyyy-mm-dd (Vietnam calendar day). */
export function parseBtmcDay(body: unknown, day: string): PricePoint {
  const data = (body as BtmcDayResponse | null)?.Data;
  if (!data?.sjcmua || !data.sjcban) throw new PriceSourceError(`BTMC: no SJC bar price for ${day}`);
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  return {
    productCode: 'SJC_1L',
    buyPrice: parseAmount(data.sjcmua, 'buy price'),
    sellPrice: parseAmount(data.sjcban, 'sell price'),
    sourceUpdatedAt: fromVnWallClock(y, m, d, BTMC_HISTORY_HOUR, 0),
  };
}

const toBtmcDate = (day: string) => day.split('-').reverse().join('/'); // yyyy-mm-dd -> dd/MM/yyyy

export class BtmcAdapter implements PriceSourceAdapter {
  readonly source = 'btmc';
  readonly historySource = 'btmc-daily';

  constructor(
    private readonly fetchImpl: typeof fetch = fetch,
    private readonly sleep: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms)),
  ) {}

  async fetchHistory(
    from: string,
    to: string,
    onDay?: (day: string, point: PricePoint | null, error?: string) => void,
    skipDays: ReadonlySet<string> = new Set(),
  ): Promise<PricePoint[]> {
    const points: PricePoint[] = [];
    const days = dayRange(from, to).filter((d) => !skipDays.has(d));
    for (const [i, day] of days.entries()) {
      if (i > 0) await this.sleep(BTMC_HISTORY_DELAY_MS);
      try {
        const point = await this.fetchDay(day);
        points.push(point);
        onDay?.(day, point);
      } catch (e) {
        onDay?.(day, null, e instanceof Error ? e.message : 'unknown error');
      }
    }
    return points;
  }

  private async fetchDay(day: string): Promise<PricePoint> {
    const url = `${BTMC_HISTORY_URL}?${new URLSearchParams({ date: toBtmcDate(day) }).toString()}`;
    const res = await this.request(url, 'application/json');
    if (!res.ok) throw new PriceSourceError(`BTMC: HTTP ${res.status}`);
    return parseBtmcDay(await res.json(), day);
  }

  async fetchLatest(): Promise<PricePoint[]> {
    const res = await this.request(BTMC_URL, 'text/html');
    if (!res.ok) throw new PriceSourceError(`BTMC: HTTP ${res.status}`);
    return parseBtmcHomepage(await res.text());
  }

  private async request(url: string, accept: string): Promise<Response> {
    try {
      return await this.fetchImpl(url, {
        headers: { 'User-Agent': COLLECTOR_USER_AGENT, Accept: accept },
        signal: AbortSignal.timeout(15_000),
        redirect: 'follow',
      });
    } catch (error) {
      // Node fetch reports only "fetch failed"; the useful network code is in its cause.
      // Log only the code/name, never arbitrary upstream messages or connection details.
      const cause = error instanceof Error ? error.cause : undefined;
      const code = cause && typeof cause === 'object' && 'code' in cause ? cause.code : undefined;
      const reason = typeof code === 'string' && /^[A-Z][A-Z0-9_]{0,79}$/.test(code)
        ? code
        : error instanceof Error && error.name === 'TimeoutError' ? 'TimeoutError' : 'network error';
      throw new PriceSourceError(`BTMC: request failed (${reason})`, { cause: error });
    }
  }
}
