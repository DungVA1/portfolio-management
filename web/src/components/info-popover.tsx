'use client';

import { Button, Popover } from 'antd';
import { InfoCircleOutlined } from '@ant-design/icons';
import type { ReactNode } from 'react';

/** Match the standard Create portfolio popover, including focus and touch support. */
export function InfoPopover({
  label,
  children,
  fitContent = false,
}: {
  label: string;
  children: ReactNode;
  fitContent?: boolean;
}) {
  return (
    <Popover
      content={<div className={fitContent ? undefined : 'max-w-64'}>{children}</div>}
      trigger={['hover', 'focus', 'click']}
      styles={{ root: { maxWidth: 'calc(100vw - 16px)', ...(fitContent ? { width: 'max-content' } : {}) } }}
    >
      <Button
        type="text"
        size="small"
        shape="circle"
        className="!h-5 !w-5 !text-stone-400"
        aria-label={label}
        icon={<InfoCircleOutlined aria-hidden="true" />}
      />
    </Popover>
  );
}
