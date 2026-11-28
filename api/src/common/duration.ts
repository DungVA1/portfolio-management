const UNIT_MS = { ms: 1, s: 1000, m: 60_000, h: 3_600_000, d: 86_400_000 } as const;

/** Parse durations like "15m", "1h", "30d" (validated by the env schema) into milliseconds. */
export function durationToMs(value: string): number {
  const match = /^(\d+)(ms|s|m|h|d)$/.exec(value);
  if (!match) throw new Error('Invalid duration');
  return Number(match[1]) * UNIT_MS[match[2] as keyof typeof UNIT_MS];
}
