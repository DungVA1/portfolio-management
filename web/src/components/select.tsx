'use client';

import { Select as AntSelect } from 'antd';
import { Children, isValidElement, useState, type FocusEventHandler, type ReactNode } from 'react';

type Props = {
  id?: string;
  name?: string;
  children: ReactNode;
  className?: string;
  value?: string;
  defaultValue?: string;
  disabled?: boolean;
  required?: boolean;
  onChange?: (value: string) => void;
  onBlur?: FocusEventHandler<HTMLElement>;
};
/** Ant Design selection, with a hidden canonical value for the existing FormData forms. */
export function Select({
  children,
  value,
  defaultValue,
  onChange,
  name,
  className,
  required,
  ...props
}: Props) {
  const options = Children.toArray(children).flatMap((child) =>
    isValidElement<{ value?: string | number; disabled?: boolean; children: ReactNode }>(child)
      ? [
          {
            value: String(child.props.value ?? child.props.children),
            label: child.props.children,
            disabled: child.props.disabled,
          },
        ]
      : [],
  );
  const [internal, setInternal] = useState(defaultValue ?? options[0]?.value ?? '');
  const selected = value ?? internal;
  return (
    <>
      <AntSelect
        {...props}
        value={selected}
        options={options}
        onChange={(next) => {
          setInternal(next);
          onChange?.(next);
        }}
        aria-required={required}
        className={className?.replace(/\binput\b/g, '').trim()}
        style={{ width: '100%' }}
      />
      {name && <input type="hidden" name={name} value={selected} disabled={props.disabled} />}
    </>
  );
}
