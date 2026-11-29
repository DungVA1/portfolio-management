'use client';

import { Segmented } from 'antd';
import { useTranslations } from 'next-intl';
import { PRICE_RANGES, type PriceRange } from '@/lib/api/types';

export function RangeFilter({
  value,
  onChange,
}: {
  value: PriceRange;
  onChange: (range: PriceRange) => void;
}) {
  const t = useTranslations('ranges');
  return (
    <Segmented
      aria-label={t('label')}
      value={value}
      onChange={onChange}
      options={PRICE_RANGES.map((range) => ({ value: range, label: t(range) }))}
    />
  );
}
