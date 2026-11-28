import type { ApiError } from '@/lib/api/errors';

/** Tiny store for the FEATURE_LOCKED / LIMIT_REACHED dialog, fed by the QueryClient error handlers. */
type Listener = () => void;
let current: ApiError | null = null;
const listeners = new Set<Listener>();

export const entitlementErrorStore = {
  subscribe(listener: Listener) {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },
  get(): ApiError | null {
    return current;
  },
  show(error: ApiError) {
    current = error;
    listeners.forEach((l) => l());
  },
  clear() {
    current = null;
    listeners.forEach((l) => l());
  },
};
