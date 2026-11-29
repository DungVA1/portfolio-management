'use client';

import { useCallback, useEffect, useState } from 'react';
import { clearChartGroupFocus, focusChartGroup } from './chart-sync';

/** Replay a row's focus after a time-range change has loaded and rendered its chart data. */
export function useChartRowFocus(group: string, chartData: unknown, range: string) {
  const [owner] = useState(() => Symbol('transaction-row'));
  const [time, setTime] = useState<number>();
  useEffect(() => {
    if (time === undefined) return;
    focusChartGroup(group, time, owner);
    return () => clearChartGroupFocus(group, owner);
  }, [group, time, chartData, range, owner]);

  const focus = useCallback((date: string) => setTime(Date.parse(date)), []);
  const clear = useCallback(() => {
    setTime(undefined);
    clearChartGroupFocus(group, owner);
  }, [group, owner]);
  return { focus, clear };
}
