import type { ComponentPropsWithRef } from 'react';

/**
 * Native <select> styled like `.input` (same border, height, focus ring) with our own chevron, so it
 * looks the same in every browser. Native keeps keyboard and mobile pickers working.
 */
export function Select({ className, children, ...props }: ComponentPropsWithRef<'select'>) {
  return (
    <div className="relative">
      <select className={`input cursor-pointer appearance-none pr-9 ${className ?? ''}`} {...props}>
        {children}
      </select>
      <svg
        aria-hidden="true"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-500"
      >
        <path d="m5 7.5 5 5 5-5" />
      </svg>
    </div>
  );
}
