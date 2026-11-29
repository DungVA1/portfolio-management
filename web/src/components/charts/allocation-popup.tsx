'use client';

import { Card } from 'antd';
import { useLayoutEffect, useRef, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'next-intl';
import { MoneyText } from '../money-amount';
import type { AllocationSlice } from './allocation-chart';

type Point = { x: number; y: number };
type Placement = Point & { key: string };
const GAP = 10;
const MARGIN = 8;
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, Math.max(min, max)));

/** Follow the cursor without covering the visible pie; the popup may cover neighboring sections. */
export function AllocationPopup({
  slice,
  share,
  chartRef,
  anchorAngle,
}: {
  slice?: AllocationSlice;
  share: string;
  chartRef: RefObject<HTMLDivElement | null>;
  /** External row focus anchors beside the matching slice instead of following the row's cursor. */
  anchorAngle?: number;
}) {
  const t = useTranslations('assets');
  const popupRef = useRef<HTMLDivElement>(null);
  const pointer = useRef<Point | null>(null);
  const placement = useRef<string | null>(null);

  useLayoutEffect(() => {
    let frame: number | undefined;
    let immediate = false;
    if (!slice) placement.current = null;
    const place = () => {
      frame = undefined;
      const popup = popupRef.current;
      const chart = chartRef.current;
      if (!popup || !chart || !slice) return;
      const vw = document.documentElement.clientWidth;
      const vh = window.innerHeight;
      const width = Math.min(300, vw - MARGIN * 2);
      popup.style.width = `${width}px`;
      const naturalHeight = popup.scrollHeight;
      const bounds = chart.getBoundingClientRect();
      const topLimit = anchorAngle === undefined ? MARGIN : Math.max(MARGIN, bounds.top);
      const bottomLimit = anchorAngle === undefined ? vh - MARGIN : Math.min(vh - MARGIN, bounds.bottom);
      if (bottomLimit - topLimit < 80) {
        popup.style.visibility = 'hidden';
        return;
      }
      // Match the visible pie, including the 12px emphasis expansion, rather than the whole canvas.
      const circle = {
        x: bounds.x + bounds.width / 2,
        y: bounds.y + bounds.height * 0.43,
        radius: Math.min(bounds.width, bounds.height) * 0.3 + 12 + GAP,
      };
      if (anchorAngle !== undefined && (circle.y + circle.radius < 0 || circle.y - circle.radius > vh)) {
        popup.style.visibility = 'hidden';
        return;
      }
      const point =
        anchorAngle === undefined
          ? (pointer.current ?? { x: circle.x, y: circle.y })
          : {
              x: circle.x + Math.cos(anchorAngle) * (circle.radius - GAP),
              y: circle.y + Math.sin(anchorAngle) * (circle.radius - GAP),
            };
      const distance = (position: Point, height: number) =>
        Math.hypot(
          Math.max(position.x - point.x, 0, point.x - position.x - width),
          Math.max(position.y - point.y, 0, point.y - position.y - height),
        );
      const candidatesFor = (height: number) => {
        const xs = [point.x + GAP, point.x - width - GAP, point.x - width / 2].map((x) =>
          clamp(x, MARGIN, vw - width - MARGIN),
        );
        const ys = [point.y + GAP, point.y - height - GAP, point.y - height / 2].map((y) =>
          clamp(y, topLimit, bottomLimit - height),
        );
        const candidates: Placement[] = [
          { key: 'cursor-bottom-right', x: xs[0]!, y: ys[0]! },
          { key: 'cursor-top-right', x: xs[0]!, y: ys[1]! },
          { key: 'cursor-bottom-left', x: xs[1]!, y: ys[0]! },
          { key: 'cursor-top-left', x: xs[1]!, y: ys[1]! },
        ];
        // Slide the popup to a tangent of the protected circle, allowing close diagonal placement.
        for (const [index, y] of ys.entries()) {
          const dy = Math.max(y - circle.y, 0, circle.y - y - height);
          const dx = Math.sqrt(Math.max(0, circle.radius ** 2 - dy ** 2));
          candidates.push(
            { key: `right-${index}`, x: circle.x + dx, y },
            { key: `left-${index}`, x: circle.x - dx - width, y },
          );
        }
        for (const [index, x] of xs.entries()) {
          const dx = Math.max(x - circle.x, 0, circle.x - x - width);
          const dy = Math.sqrt(Math.max(0, circle.radius ** 2 - dx ** 2));
          candidates.push(
            { key: `bottom-${index}`, x, y: circle.y + dy },
            { key: `top-${index}`, x, y: circle.y - dy - height },
          );
        }
        return candidates
          .filter((position) => {
            if (
              position.x < MARGIN ||
              position.y < topLimit ||
              position.x + width > vw - MARGIN ||
              position.y + height > bottomLimit
            )
              return false;
            const dx = Math.max(position.x - circle.x, 0, circle.x - position.x - width);
            const dy = Math.max(position.y - circle.y, 0, circle.y - position.y - height);
            return Math.hypot(dx, dy) >= circle.radius - 0.01 && distance(position, height) >= GAP;
          })
          .sort((a, b) => distance(a, height) - distance(b, height));
      };
      let height = Math.min(naturalHeight, bottomLimit - topLimit);
      let candidates = candidatesFor(height);
      let best = candidates[0];
      if (!best) {
        // Short screens may need a shorter popup above or below the pie.
        height = Math.min(
          height,
          Math.max(circle.y - circle.radius - MARGIN, vh - circle.y - circle.radius - MARGIN),
        );
        if (height > 0) {
          candidates = candidatesFor(height);
          best = candidates[0];
        }
      }
      if (!best) {
        popup.style.visibility = 'hidden';
        return;
      }
      const previous = candidates.find((candidate) => candidate.key === placement.current);
      // Keep a good side until another is meaningfully closer, rather than flipping at a tie.
      if (previous && distance(previous, height) <= distance(best, height) + 20) best = previous;
      let smooth = !immediate && !!popup.style.transform;
      if (smooth) {
        const matrix = new DOMMatrixReadOnly(getComputedStyle(popup).transform);
        for (let step = 0; step <= 24; step++) {
          const x = matrix.m41 + ((best.x - matrix.m41) * step) / 24;
          const y = matrix.m42 + ((best.y - matrix.m42) * step) / 24;
          const dx = Math.max(x - circle.x, 0, circle.x - x - width);
          const dy = Math.max(y - circle.y, 0, circle.y - y - height);
          if (Math.hypot(dx, dy) < circle.radius - GAP + 2) {
            smooth = false;
            break;
          }
        }
      }
      popup.style.transition = smooth ? 'transform 100ms cubic-bezier(0.2, 0, 0, 1)' : 'none';
      popup.style.maxHeight = `${height}px`;
      popup.style.transform = `translate3d(${best.x.toFixed(2)}px, ${best.y.toFixed(2)}px, 0)`;
      popup.style.visibility = 'visible';
      placement.current = best.key;
      immediate = false;
    };
    const schedule = () => {
      if (frame === undefined) frame = requestAnimationFrame(place);
    };
    const move = (event: PointerEvent) => {
      pointer.current = { x: event.clientX, y: event.clientY };
      if (anchorAngle === undefined) schedule();
    };
    const relocate = () => {
      immediate = true;
      schedule();
    };
    const focus = (event: FocusEvent) => {
      if (!(event.target instanceof HTMLElement)) return;
      const rect = event.target.getBoundingClientRect();
      pointer.current = { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
      schedule();
    };
    document.addEventListener('pointermove', move, { passive: true, capture: true });
    document.addEventListener('focusin', focus);
    window.addEventListener('resize', relocate);
    window.addEventListener('scroll', relocate, true);
    place();
    return () => {
      if (frame !== undefined) cancelAnimationFrame(frame);
      document.removeEventListener('pointermove', move, true);
      document.removeEventListener('focusin', focus);
      window.removeEventListener('resize', relocate);
      window.removeEventListener('scroll', relocate, true);
    };
  }, [slice, chartRef, anchorAngle]);

  if (!slice || typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={popupRef}
      role="tooltip"
      aria-label={t('allocationDetails')}
      style={{
        position: 'fixed',
        left: 0,
        top: 0,
        zIndex: 1070,
        visibility: 'hidden',
        pointerEvents: 'none',
        overflow: 'auto',
      }}
    >
      <Card size="small" style={{ boxShadow: '0 6px 24px rgb(28 25 23 / 16%)' }}>
        <div className="space-y-1 break-words text-xs leading-5">
          <p className="font-semibold">{slice.name}</p>
          {slice.details.map((detail, index) => (
            <p key={index}>
              <MoneyText>{detail}</MoneyText>
            </p>
          ))}
          <p className="font-semibold">
            {t('share')}: {share}%
          </p>
        </div>
      </Card>
    </div>,
    document.body,
  );
}
