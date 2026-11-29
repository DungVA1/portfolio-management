'use client';

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { DesignProvider } from '@/components/design-provider';
import { EntitlementErrorDialog } from '@/components/entitlement-error-dialog';
import { isApiError, isEntitlementError } from '@/lib/api/errors';
import { AuthProvider } from '@/lib/auth/auth-context';
import { entitlementErrorStore } from '@/lib/entitlement-errors';

function onApiError(error: unknown) {
  // FEATURE_LOCKED / LIMIT_REACHED open the upgrade dialog instead of a raw error (PLAN.md 16.4)
  if (isEntitlementError(error)) entitlementErrorStore.show(error);
}

export function makeQueryClient(): QueryClient {
  return new QueryClient({
    queryCache: new QueryCache({ onError: onApiError }),
    mutationCache: new MutationCache({ onError: onApiError }),
    defaultOptions: {
      queries: {
        staleTime: 60_000,
        refetchOnWindowFocus: false,
        retry: (failureCount, error) => {
          if (isApiError(error) && error.status >= 400 && error.status < 500) return false;
          return failureCount < 2;
        },
      },
    },
  });
}

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(makeQueryClient);
  return (
    <DesignProvider>
      <QueryClientProvider client={queryClient}>
        <AuthProvider>
          {children}
          <EntitlementErrorDialog />
        </AuthProvider>
      </QueryClientProvider>
    </DesignProvider>
  );
}
