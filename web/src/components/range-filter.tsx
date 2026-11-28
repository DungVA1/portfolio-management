'use client';

import { useTranslations } from 'next-intl';
import { PRICE_RANGES, type PriceRange } from '@/lib/api/types';

export function RangeFilter({ value, onChange }: { value: PriceRange; onChange: (range: PriceRange) => void }) {
  const t = useTranslations('ranges');
  return (
    <div role="group" aria-label={t('label')} className="inline-flex rounded-lg border border-stone-300 bg-white p-0.5">
      {PRICE_RANGES.map((range) => (
        <button
          key={range}
          type="button"
          aria-pressed={value === range}
          onClick={() => onChange(range)}
          className={`rounded-md px-2.5 py-1 text-sm ${
            value === range ? 'bg-amber-600 text-white' : 'text-stone-700 hover:bg-stone-100'
          }`}
        >
          {t(range)}
        </button>
      ))}
    </div>
  );
}
