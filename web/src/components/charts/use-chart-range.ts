'use client';

import { useCallback, useState } from 'react';
import type { PriceRange } from '@/lib/api/types';

/** Keep the clock stable during hover; anchor a fresh full window whenever a range is selected. */
export function useChartRange(initial: PriceRange = '30d') {
  const [selection, setSelection] = useState(() => ({ range: initial, now: Date.now() }));
  const setRange = useCallback((range: PriceRange) => setSelection({ range, now: Date.now() }), []);
  return { ...selection, setRange };
}
