'use client';

import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { clientEnv } from '@/env';
import { meQueryOptions } from '@/lib/api/me-query';
import type { User } from '@/lib/api/types';
import { AuthClient, type AuthStatus } from './auth-client';

type AuthContextValue = {
  status: AuthStatus;
  user: User | null;
  client: AuthClient;
  login: (email: string, password: string) => Promise<User>;
  register: (email: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
  updateProfile: (name: string | null) => Promise<User>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<User>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const SERVER_SNAPSHOT = { status: 'loading', user: null } as const;

export function AuthProvider({ children, client: injected }: { children: ReactNode; client?: AuthClient }) {
  // Keep refresh cookies first-party even when public API requests go to another site.
  const [client] = useState(() => injected ?? new AuthClient(clientEnv.NEXT_PUBLIC_API_URL, ''));
  const queryClient = useQueryClient();
  const snapshot = useSyncExternalStore(client.subscribe, client.getSnapshot, () => SERVER_SNAPSHOT);

  useEffect(() => {
    void client.init();
  }, [client]);

  useEffect(() => {
    if (snapshot.status === 'authenticated') {
      void queryClient.prefetchQuery(meQueryOptions(client));
    } else if (snapshot.status === 'anonymous') {
      queryClient.clear();
    }
  }, [client, queryClient, snapshot.status]);

  const value = useMemo<AuthContextValue>(
    () => ({
      status: snapshot.status,
      user: snapshot.user,
      client,
      login: (email, password) => client.login(email, password),
      register: (email, password) => client.register(email, password),
      logout: async () => {
        await client.logout();
        queryClient.clear();
      },
      updateProfile: async (name) => {
        const user = await client.updateProfile(name);
        await queryClient.invalidateQueries({ queryKey: ['me'], refetchType: 'all' });
        return user;
      },
      changePassword: async (currentPassword, newPassword) => {
        const user = await client.changePassword(currentPassword, newPassword);
        await queryClient.invalidateQueries({ queryKey: ['me'], refetchType: 'all' });
        return user;
      },
    }),
    [client, queryClient, snapshot],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** Authenticated API calls (`client.request`) for queries and mutations. */
export function useApi() {
  return useAuth().client;
}
