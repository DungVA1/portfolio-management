'use client';

import { useRouter } from 'next/navigation';
import { Button as AntButton, Card, Input, type ButtonProps } from 'antd';
import type { ComponentPropsWithRef, ComponentPropsWithoutRef, ReactNode, Ref } from 'react';

function setRef<T>(ref: Ref<T> | undefined, value: T | null) {
  if (typeof ref === 'function') ref(value);
  else if (ref) ref.current = value;
}
const without = (classes: string | undefined, names: string[]) =>
  classes
    ?.split(/\s+/)
    .filter((c) => !names.includes(c))
    .join(' ');
type Props = Omit<ComponentPropsWithoutRef<'button'>, 'color'> & {
  variant?: ButtonProps['type'];
  size?: ButtonProps['size'];
  loading?: boolean;
  danger?: boolean;
};
/** Ant Design button with native HTML form type semantics. */
export function Button({ type = 'submit', variant = 'default', size, loading, danger, ...props }: Props) {
  return (
    <AntButton {...props} htmlType={type} type={variant} danger={danger} size={size} loading={loading} />
  );
}

type InputProps = Omit<ComponentPropsWithRef<'input'>, 'size' | 'prefix' | 'color'>;
/** Expose the real input element to react-hook-form and the decimal caret formatter. */
export function TextInput({ ref, className, ...props }: InputProps) {
  return (
    <Input
      {...props}
      className={without(className, ['input'])}
      ref={(node) => setRef(ref, node?.input ?? null)}
    />
  );
}
export function TextArea({ ref, className, ...props }: ComponentPropsWithRef<'textarea'>) {
  return (
    <Input.TextArea
      {...props}
      className={without(className, ['input'])}
      ref={(node) => setRef(ref, node?.resizableTextArea?.textArea ?? null)}
    />
  );
}

/** Cards preserve the semantic section/form and existing layout without duplicating visual styles. */
export function Section({ className, ...props }: ComponentPropsWithoutRef<'section'>) {
  const content = <section {...props} className={without(className, ['card'])} />;
  return className?.split(/\s+/).includes('card') ? <Card className="app-card">{content}</Card> : content;
}
export function Form({ className, ...props }: ComponentPropsWithoutRef<'form'>) {
  const content = <form {...props} className={without(className, ['card'])} />;
  return className?.split(/\s+/).includes('card') ? <Card className="app-card">{content}</Card> : content;
}

/** Ant Design anchors for prominent navigation actions. */
export function ActionLink({
  href,
  children,
  primary = false,
}: {
  href: string;
  children: ReactNode;
  primary?: boolean;
}) {
  const router = useRouter();
  return (
    <AntButton
      onClick={(event) => {
        if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey && event.button === 0) {
          event.preventDefault();
          router.push(href);
        }
      }}
      href={href}
      type={primary ? 'primary' : 'default'}
    >
      {children}
    </AntButton>
  );
}
