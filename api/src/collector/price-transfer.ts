import { createValidationPipe } from '../common/validation.js';
import { ImportGoldPricesDto, PRICE_IMPORT_BATCH_SIZE, type PriceTransferPoint } from './price-import.dto.js';
import type { PriceImportResult } from './price-import.service.js';
import { validateImportedPrices } from './price-import.validation.js';

/** Messages from this class are safe to print; never include credentials or raw response bodies. */
export class PriceTransferError extends Error {}

export function priceImportTarget(value: string): string {
  let url: URL;
  try { url = new URL(value); } catch { throw new PriceTransferError('--target must be an API origin'); }
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
  if ((url.protocol !== 'https:' && !(local && url.protocol === 'http:')) || url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new PriceTransferError('--target must be an HTTPS origin without credentials, path, query or fragment (HTTP is allowed for localhost)');
  }
  return `${url.origin}/api/v1/internal/prices/import`;
}

async function* batches(rows: AsyncIterable<PriceTransferPoint>, size: number) {
  let batch: PriceTransferPoint[] = [];
  for await (const row of rows) {
    batch.push(row);
    if (batch.length === size) { yield batch; batch = []; }
  }
  if (batch.length) yield batch;
}

async function validateBatch(points: PriceTransferPoint[]): Promise<void> {
  try {
    const body = await createValidationPipe().transform({ points }, { type: 'body', metatype: ImportGoldPricesDto }) as ImportGoldPricesDto;
    validateImportedPrices(body.points);
  } catch {
    throw new PriceTransferError('Local gold-price data failed validation; no invalid prices will be uploaded');
  }
}

type TransferOptions = {
  apply?: boolean;
  target?: string;
  secret?: string;
  batchSize?: number;
  fetchImpl?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
  onProgress?: (message: string) => void;
};

function importResult(value: unknown, expected: number): PriceImportResult {
  if (!value || typeof value !== 'object' || !('received' in value) || !('inserted' in value) || !('skipped' in value)) {
    throw new PriceTransferError('The target returned an invalid import response');
  }
  const { received, inserted, skipped } = value;
  if (received !== expected || typeof inserted !== 'number' || typeof skipped !== 'number' ||
    !Number.isInteger(inserted) || !Number.isInteger(skipped) || inserted < 0 || skipped < 0 || inserted + skipped !== received) {
    throw new PriceTransferError('The target returned inconsistent import counts');
  }
  return { received, inserted, skipped };
}

async function postBatch(url: string, points: PriceTransferPoint[], options: TransferOptions): Promise<PriceImportResult> {
  const sleep = options.sleep ?? ((ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  for (let attempt = 0; attempt < 3; attempt++) {
    let response: Response | undefined;
    try {
      response = await (options.fetchImpl ?? fetch)(url, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(30_000),
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${options.secret!}` },
        body: JSON.stringify({ points }),
      });
    } catch {
      if (attempt === 2) throw new PriceTransferError('Import request failed after 3 attempts; re-running is safe');
    }
    if (response?.ok) {
      let body: unknown;
      try { body = await response.json(); } catch { throw new PriceTransferError('The target did not return JSON'); }
      return importResult(body, points.length);
    }
    if (response) {
      await response.body?.cancel();
      if (![429, 500, 502, 503, 504].includes(response.status) || attempt === 2) {
        throw new PriceTransferError(`The target rejected the batch (HTTP ${response.status}); earlier batches may already be imported, and re-running is safe`);
      }
    }
    const retryAfter = response?.headers.get('retry-after');
    const delay = retryAfter && /^\d+$/.test(retryAfter)
      ? Math.min(60_000, Number(retryAfter) * 1000)
      : response?.status === 429 ? 60_000 : 1000 * 2 ** attempt;
    options.onProgress?.(`Retrying batch (attempt ${attempt + 2}/3) after ${delay}ms`);
    await sleep(delay);
  }
  throw new PriceTransferError('Import request failed');
}

/** Two read-only passes: validate all local rows first, then send bounded, retry-safe batches. */
export async function transferGoldPrices(readRows: () => AsyncIterable<PriceTransferPoint>, options: TransferOptions = {}) {
  const size = options.batchSize ?? PRICE_IMPORT_BATCH_SIZE;
  if (!Number.isInteger(size) || size < 1 || size > PRICE_IMPORT_BATCH_SIZE) throw new PriceTransferError('--batch-size must be from 1 to 100');
  const url = options.target ? priceImportTarget(options.target) : undefined;
  if (options.apply && (!url || !options.secret || options.secret.length < 32 || /\s/.test(options.secret))) {
    throw new PriceTransferError('--apply requires --target and a destination collection secret of at least 32 characters on stdin');
  }
  let checked = 0;
  const sources: Record<string, number> = {};
  for await (const batch of batches(readRows(), size)) {
    await validateBatch(batch);
    checked += batch.length;
    for (const point of batch) sources[point.source] = (sources[point.source] ?? 0) + 1;
  }
  options.onProgress?.(`Validated ${checked} local gold-price rows (${JSON.stringify(sources)})`);
  if (!options.apply) return { dryRun: true, checked, inserted: 0, skipped: 0, sources };

  let processed = 0;
  let inserted = 0;
  let skipped = 0;
  const sleep = options.sleep ?? ((ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
  for await (const batch of batches(readRows(), size)) {
    await validateBatch(batch);
    // Stay below the default 60 requests/minute/IP public throttle.
    if (processed) await sleep(1100);
    const result = await postBatch(url!, batch, options);
    processed += result.received;
    inserted += result.inserted;
    skipped += result.skipped;
    options.onProgress?.(`Transferred ${processed}/${checked}; acknowledged inserted=${inserted}, skipped=${skipped}`);
  }
  if (processed !== checked) throw new PriceTransferError('Local rows changed during transfer; re-run with local writers paused');
  return { dryRun: false, checked, inserted, skipped, sources };
}
