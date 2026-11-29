'use client';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useLocale, useTranslations } from 'next-intl';
import { intlLocale } from '@/lib/format';
import { ASSET_LINE_COLORS } from './chart-theme';
import { EChart, type EChartsCoreOption } from './echart';
import { EmptyState } from '../states';
import { AllocationPopup } from './allocation-popup';

export type AllocationSlice = { id: string; name: string; value: string; details: string[]; color?: string };
/** Row focus anchors details beside its slice; direct hover follows the pointer outside the pie. */
export function AllocationChart({
  slices,
  title,
  activeSliceId,
  onChartEnter,
}: {
  slices: AllocationSlice[];
  title: string;
  activeSliceId?: string | null;
  onChartEnter?: () => void;
}) {
  const t = useTranslations('assets');
  const locale = useLocale();
  const chartRef = useRef<HTMLDivElement>(null);
  const [hoveredSliceId, setHoveredSliceId] = useState<string | null>(null);
  const positive = useMemo(() => slices.filter((s) => Number(s.value) > 0), [slices]);
  const activeIndex = positive.findIndex((slice) => slice.id === activeSliceId);
  const itemFocus = useMemo(
    () => (activeIndex < 0 ? null : { seriesIndex: 0, dataIndex: activeIndex }),
    [activeIndex],
  );
  const onItemHover = useCallback(
    (index: number | null) => {
      setHoveredSliceId(index === null ? null : (positive[index]?.id ?? null));
    },
    [positive],
  );
  const detailId = hoveredSliceId ?? activeSliceId;
  const total = positive.reduce((sum, slice) => sum + Number(slice.value), 0);
  const anchorAngle =
    hoveredSliceId === null && activeIndex >= 0
      ? -Math.PI / 2 +
        (2 *
          Math.PI *
          (positive.slice(0, activeIndex).reduce((sum, slice) => sum + Number(slice.value), 0) +
            Number(positive[activeIndex]!.value) / 2)) /
          total
      : undefined;
  const detail = positive.find((slice) => slice.id === detailId);
  const share = detail
    ? new Intl.NumberFormat(intlLocale(locale), { maximumFractionDigits: 2 }).format(
        (Number(detail.value) / total) * 100,
      )
    : '';
  const option = useMemo<EChartsCoreOption>(
    () => ({
      color: ASSET_LINE_COLORS,
      animation: true,
      animationDuration: 0,
      animationDurationUpdate: 280,
      stateAnimation: { duration: 240, easing: 'linear' },
      tooltip: { show: false },
      legend: { type: 'scroll', bottom: 0, padding: [5, 10] },
      series: [
        {
          type: 'pie',
          radius: ['30%', '60%'],
          center: ['50%', '43%'],
          avoidLabelOverlap: true,
          label: { show: false },
          blur: { itemStyle: { opacity: 0.5 } },
          emphasis: {
            scale: true,
            scaleSize: 12,
            focus: 'self',
            label: { show: false },
            itemStyle: { opacity: 1, shadowBlur: 10, shadowColor: 'rgba(28, 25, 23, 0.18)' },
          },
          data: positive.map((s, index) => {
            const color = s.color ?? ASSET_LINE_COLORS[index % ASSET_LINE_COLORS.length];
            return {
              id: s.id,
              name: s.name,
              value: Number(s.value),
              itemStyle: { color, opacity: 1 },
              blur: { itemStyle: { color, opacity: 0.5 } },
              emphasis: { itemStyle: { color, opacity: 1 } },
            };
          }),
        },
      ],
    }),
    [positive],
  );
  return positive.length ? (
    <div ref={chartRef} className="min-w-0">
      <EChart
        option={option}
        height={340}
        ariaLabel={title}
        itemFocus={itemFocus}
        onPointerEnter={onChartEnter}
        onItemHover={onItemHover}
      />
      <AllocationPopup slice={detail} share={share} chartRef={chartRef} anchorAngle={anchorAngle} />
    </div>
  ) : (
    <EmptyState>{t('noAllocation')}</EmptyState>
  );
}
