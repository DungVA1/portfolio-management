import type { ReactNode } from 'react';

export function Stat({
  label,
  value,
  hint,
  tone = 'neutral',
  size = 'md',
  className = '',
}: {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  tone?: 'neutral' | 'positive' | 'negative';
  size?: 'md' | 'lg';
  className?: string;
}) {
  const toneClass =
    tone === 'positive' ? 'text-emerald-700' : tone === 'negative' ? 'text-red-700' : 'text-stone-900';
  return (
    <div className={`stat-block stat-${size} min-w-0 ${className}`}>
      <dt className="text-xs font-medium uppercase tracking-wide text-stone-500">{label}</dt>
      <dd
        className={`mt-1 break-words font-semibold tabular-nums ${toneClass} ${size === 'lg' ? 'text-2xl' : 'text-base'}`}
      >
        {value}
      </dd>
      {hint && <dd className="mt-0.5 text-xs text-stone-500">{hint}</dd>}
    </div>
  );
}

export function toneOf(value: string | null | undefined): 'neutral' | 'positive' | 'negative' {
  if (value == null) return 'neutral';
  const n = Number(value);
  return n > 0 ? 'positive' : n < 0 ? 'negative' : 'neutral';
}
