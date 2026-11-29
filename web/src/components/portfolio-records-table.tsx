'use client';

import { Card, Table } from 'antd';
import type { HTMLAttributes, ReactNode } from 'react';

export type RecordColumn<Row> = {
  key: string;
  label: string;
  align?: 'right' | 'center';
  strong?: boolean;
  render: (row: Row) => ReactNode;
};

/** One Ant Design small table on desktop; the same information in Cards on mobile. */
export function PortfolioRecordsTable<Row extends { id: string }>({
  rows,
  columns,
  mobile,
  actions,
  label,
  onRowFocus,
  onRowBlur,
}: {
  rows: Row[];
  columns: RecordColumn<Row>[];
  mobile: (row: Row) => ReactNode;
  actions?: (row: Row) => ReactNode;
  label: string;
  onRowFocus?: (row: Row) => void;
  onRowBlur?: () => void;
}) {
  const rowEvents = (row: Row): HTMLAttributes<HTMLElement> => ({
    onMouseEnter: () => onRowFocus?.(row),
    onMouseLeave: () => onRowBlur?.(),
    onFocus: () => onRowFocus?.(row),
    onBlur: (event) => {
      if (!event.currentTarget.contains(event.relatedTarget)) onRowBlur?.();
    },
  });
  return (
    <>
      <ul className="space-y-3 md:hidden" aria-label={label}>
        {rows.map((row) => (
          <li key={row.id} {...rowEvents(row)}>
            <Card size="small">
              {mobile(row)}
              {actions && <div className="mt-2">{actions(row)}</div>}
            </Card>
          </li>
        ))}
      </ul>
      <div className="hidden min-w-0 max-w-full md:block">
        <Table<Row>
          size="small"
          aria-label={label}
          rowKey="id"
          onRow={rowEvents}
          dataSource={rows}
          pagination={false}
          scroll={{ x: 'max-content' }}
          columns={columns.map((column) => ({
            key: column.key,
            title: column.label,
            align: column.align,
            onCell: () => ({
              style: {
                verticalAlign: 'middle',
                ...(column.align === 'right'
                  ? { fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap' as const }
                  : {}),
              },
            }),
            render: (_value: unknown, row: Row) =>
              column.strong ? (
                <span className="font-semibold">{column.render(row)}</span>
              ) : (
                column.render(row)
              ),
          }))}
        />
      </div>
    </>
  );
}
