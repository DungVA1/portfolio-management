import { getDefaultResultOrder, type LookupAddress } from 'node:dns';
import { lookup } from 'node:dns/promises';
import { getDefaultAutoSelectFamily } from 'node:net';
import { connect } from 'node:tls';
import { addDays, vnDayKey } from '../common/timezone.js';
import { COLLECTOR_USER_AGENT } from './adapters/price-source.adapter.js';

const HOST = 'btmc.vn';
const TIMEOUT_MS = 8_000;

/** Only network metadata from fixed public targets is returned; no headers or response bodies. */
export function networkError(error: unknown, depth = 0): Record<string, unknown> {
  if (!error || typeof error !== 'object') return { name: 'UnknownError' };
  const result: Record<string, unknown> = { name: error instanceof Error ? error.name : 'Error' };
  if ('code' in error && typeof error.code === 'string' && /^[A-Z][A-Z0-9_]{0,79}$/.test(error.code)) result.code = error.code;
  if (depth < 3) {
    if ('cause' in error) result.cause = networkError(error.cause, depth + 1);
    if (error instanceof AggregateError) result.errors = error.errors.slice(0, 8).map((e: unknown) => networkError(e, depth + 1));
  }
  return result;
}

async function boundedLookup(): Promise<LookupAddress[]> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      lookup(HOST, { all: true }),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(Object.assign(new Error('DNS lookup timed out'), { code: 'DIAGNOSTIC_TIMEOUT' })), 3_000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

/** Separate TCP and TLS stages, using an explicit address and normal certificate verification. */
async function probeTls(address: LookupAddress) {
  const started = Date.now();
  return new Promise<Record<string, unknown>>((resolve) => {
    let stage = 'tcp';
    const socket = connect({ host: address.address, port: 443, servername: HOST, rejectUnauthorized: true });
    const finish = (result: Record<string, unknown>) => {
      clearTimeout(timer);
      socket.destroy();
      resolve({ address: address.address, family: address.family, durationMs: Date.now() - started, ...result });
    };
    const timer = setTimeout(() => finish({ ok: false, stage, error: { code: 'DIAGNOSTIC_TIMEOUT' } }), TIMEOUT_MS);
    socket.once('connect', () => { stage = 'tls'; });
    socket.once('secureConnect', () => finish({ ok: true, stage: 'tls', protocol: socket.getProtocol() }));
    socket.once('error', (error) => finish({ ok: false, stage, error: networkError(error) }));
  });
}

async function probeHttp(url: string, accept: string, fetchImpl: typeof fetch) {
  const started = Date.now();
  try {
    const response = await fetchImpl(url, {
      headers: { 'User-Agent': COLLECTOR_USER_AGENT, Accept: accept },
      signal: AbortSignal.timeout(15_000),
      redirect: 'follow',
    });
    const result = {
      url, receivedResponse: true as const, status: response.status, durationMs: Date.now() - started,
      redirected: response.redirected, contentType: response.headers.get('content-type'),
      finalOrigin: response.url ? new URL(response.url).origin : null,
    };
    await response.body?.cancel();
    return result;
  } catch (error) {
    return { url, receivedResponse: false as const, durationMs: Date.now() - started, error: networkError(error) };
  }
}

/** Temporary diagnostics. All destinations are fixed; request input cannot select a host. */
export async function diagnoseBtmc(deps: {
  lookup?: () => Promise<LookupAddress[]>;
  fetchImpl?: typeof fetch;
  probeTls?: (address: LookupAddress) => Promise<Record<string, unknown>>;
} = {}) {
  const started = Date.now();
  let addresses: LookupAddress[] = [];
  let dnsError: Record<string, unknown> | undefined;
  const dnsStarted = Date.now();
  try {
    addresses = await (deps.lookup ?? boundedLookup)();
  } catch (error) {
    dnsError = networkError(error);
  }
  const dns = { addresses, durationMs: Date.now() - dnsStarted, ...(dnsError ? { error: dnsError } : {}) };
  const day = addDays(vnDayKey(new Date()), -1).split('-').reverse().join('/');
  const historyUrl = `https://${HOST}/ProductHome/getGoldDate?${new URLSearchParams({ date: day })}`;
  const fetchImpl = deps.fetchImpl ?? fetch;
  // One TLS probe per address family, plus the two real application URLs. All run with bounds.
  const targets = [4, 6].map((family) => addresses.find((address) => address.family === family)).filter((a): a is LookupAddress => a !== undefined);
  const [tls, http] = await Promise.all([
    Promise.all(targets.map((address) => (deps.probeTls ?? probeTls)(address))),
    Promise.all([probeHttp(`https://${HOST}/`, 'text/html', fetchImpl), probeHttp(historyUrl, 'application/json', fetchImpl)]),
  ]);
  return {
    nodeVersion: process.version, dnsOrder: getDefaultResultOrder(), autoSelectFamily: getDefaultAutoSelectFamily(),
    durationMs: Date.now() - started, dns, tls, http,
  };
}
