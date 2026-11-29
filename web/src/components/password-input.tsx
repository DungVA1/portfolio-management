'use client';

import { Input } from 'antd';
import type { ComponentPropsWithRef } from 'react';

type Props = Omit<ComponentPropsWithRef<'input'>, 'type' | 'size' | 'prefix' | 'color'> & { id: string };

/** Use Ant's accessible reveal control and expose the real input to react-hook-form. */
export function PasswordInput({ id, className, ref, ...props }: Props) {
  return (
    <Input.Password
      {...props}
      id={id}
      className={className?.replace(/\binput\b/g, '').trim()}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      ref={(node) => {
        const input = node?.input ?? null;
        if (typeof ref === 'function') ref(input);
        else if (ref) ref.current = input;
      }}
    />
  );
}
