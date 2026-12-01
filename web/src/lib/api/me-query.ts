import { queryOptions } from '@tanstack/react-query';
import type { AuthClient } from '@/lib/auth/auth-client';
import type { Me } from './types';

/** One shared profile fetch per session; explicit invalidation refreshes account changes. */
export function meQueryOptions(client: AuthClient) {
  return queryOptions({
    queryKey: ['me'] as const,
    queryFn: async ({ signal }) => {
      const me = await client.request<Me>('/auth/me', { signal });
      client.syncUser(me);
      return me;
    },
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}
