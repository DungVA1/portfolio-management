import type { CryptoHistoryPoint } from '@/lib/api/types';
import { formatVnd } from '@/lib/format';

/** Both linked crypto charts describe the same holding and quote at the selected time. */
export function cryptoHoldingRows(
  coin: { symbol: string; coinKey: string },
  position: CryptoHistoryPoint | undefined,
  currentPrice: string | null | undefined,
  locale: string,
  labels: { totalValue: string; currentPrice: string; averageBuyPrice: string; missingPrice: string },
): string[] {
  const amount = (value: string | null | undefined) =>
    value == null ? labels.missingPrice : formatVnd(value, locale);
  return [
    `${coin.symbol} · ${coin.coinKey}`,
    `${labels.totalValue}: ${amount(position?.value)}`,
    `${labels.currentPrice}: ${amount(currentPrice)}`,
    `${labels.averageBuyPrice}: ${amount(position?.averageCost)}`,
  ];
}
