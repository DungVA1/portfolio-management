/** Minimal in-memory stand-in for the ioredis calls used by services under unit test. */
export class FakeRedis {
  store = new Map<string, string>();
  get(k: string) {
    return Promise.resolve(this.store.get(k) ?? null);
  }
  set(k: string, v: string) {
    this.store.set(k, v);
    return Promise.resolve('OK');
  }
  del(...keys: string[]) {
    let n = 0;
    for (const k of keys) if (this.store.delete(k)) n++;
    return Promise.resolve(n);
  }
  expire() {
    return Promise.resolve(1);
  }
  ttl() {
    return Promise.resolve(42);
  }
  incr(k: string) {
    const v = Number(this.store.get(k) ?? 0) + 1;
    this.store.set(k, String(v));
    return Promise.resolve(v);
  }
}
