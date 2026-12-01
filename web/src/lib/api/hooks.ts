'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/lib/auth/auth-context';
import { meQueryOptions } from './me-query';
import type {
  AvailablePlan,
  Portfolio,
  PortfolioSummary,
  PriceRange,
  Timeline,
  TotalSummary,
  Transaction,
  TransactionInput,
} from './types';

export const queryKeys = {
  plans: ['plans'] as const,
  me: ['me'] as const,
  summary: ['summary'] as const,
  portfolio: (id: string) => ['portfolio', id] as const,
  portfolioSummary: (id: string) => ['portfolio', id, 'summary'] as const,
  timeline: (id: string, range: PriceRange) => ['portfolio', id, 'timeline', range] as const,
  transactions: (id: string) => ['portfolio', id, 'transactions'] as const,
};

function useAuthedQueryEnabled(): boolean {
  return useAuth().status === 'authenticated';
}

export function useMe() {
  const { client } = useAuth();
  return useQuery({
    ...meQueryOptions(client),
    enabled: useAuthedQueryEnabled(),
  });
}

export function usePlans() {
  const { client } = useAuth();
  return useQuery({
    queryKey: queryKeys.plans,
    queryFn: () => client.request<AvailablePlan[]>('/plans'),
    enabled: useAuthedQueryEnabled(),
  });
}

export function useTotalSummary() {
  const { client } = useAuth();
  return useQuery({
    queryKey: queryKeys.summary,
    queryFn: () => client.request<TotalSummary>('/summary'),
    enabled: useAuthedQueryEnabled(),
  });
}

export function usePortfolio(id: string) {
  const { client } = useAuth();
  return useQuery({
    queryKey: queryKeys.portfolio(id),
    queryFn: () => client.request<Portfolio>(`/portfolios/${encodeURIComponent(id)}`),
    enabled: useAuthedQueryEnabled(),
  });
}

export function usePortfolioSummary(id: string) {
  const { client } = useAuth();
  return useQuery({
    queryKey: queryKeys.portfolioSummary(id),
    queryFn: () => client.request<PortfolioSummary>(`/portfolios/${encodeURIComponent(id)}/summary`),
    enabled: useAuthedQueryEnabled(),
  });
}

export function useTimeline(id: string, range: PriceRange) {
  const { client } = useAuth();
  return useQuery({
    queryKey: queryKeys.timeline(id, range),
    queryFn: () => client.request<Timeline>(`/portfolios/${encodeURIComponent(id)}/timeline?range=${range}`),
    enabled: useAuthedQueryEnabled(),
    placeholderData: (previous) => previous,
  });
}

export function useTransactions(id: string) {
  const { client } = useAuth();
  return useQuery({
    queryKey: queryKeys.transactions(id),
    queryFn: () => client.request<Transaction[]>(`/portfolios/${encodeURIComponent(id)}/transactions`),
    enabled: useAuthedQueryEnabled(),
  });
}

/** Create, update and delete transactions; every change refreshes the portfolio and totals. */
export function useTransactionMutations(portfolioId: string) {
  const { client } = useAuth();
  const queryClient = useQueryClient();
  const invalidate = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['portfolio', portfolioId] }),
      queryClient.invalidateQueries({ queryKey: queryKeys.summary }),
    ]);
  };

  const create = useMutation({
    mutationFn: (input: TransactionInput) =>
      client.request<Transaction>(`/portfolios/${encodeURIComponent(portfolioId)}/transactions`, {
        method: 'POST',
        body: input,
      }),
    onSuccess: invalidate,
  });

  const update = useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<TransactionInput> }) =>
      client.request<Transaction>(`/transactions/${encodeURIComponent(id)}`, {
        method: 'PATCH',
        body: input,
      }),
    onSuccess: invalidate,
  });

  const remove = useMutation({
    mutationFn: (id: string) =>
      client.request<void>(`/transactions/${encodeURIComponent(id)}`, { method: 'DELETE' }),
    onSuccess: invalidate,
  });

  return { create, update, remove };
}

export function useAssetQuery<T>(id: string, resource: string) {
  const { client } = useAuth();
  return useQuery({
    queryKey: ['portfolio', id, resource],
    queryFn: () => client.request<T>(`/portfolios/${encodeURIComponent(id)}/${resource}`),
    enabled: useAuthedQueryEnabled(),
  });
}

export function useBanks(enabled = true) {
  const { client } = useAuth();
  return useQuery({
    queryKey: ['banks'],
    queryFn: () => client.request<import('./types').Bank[]>('/banks'),
    enabled: useAuthedQueryEnabled() && enabled,
  });
}

/** Invalidates every affected read model, including record counts and overview cards. */
export function usePortfolioWrite() {
  const { client } = useAuth();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      path,
      method,
      body,
    }: {
      path: string;
      method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
      body?: unknown;
    }) => client.request<unknown>(path, { method, body }),
    onSuccess: async () => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: ['portfolio'] }),
        qc.invalidateQueries({ queryKey: queryKeys.summary }),
      ]);
    },
  });
}
