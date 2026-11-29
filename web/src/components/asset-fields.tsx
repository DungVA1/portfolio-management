'use client';

import { Children, cloneElement, isValidElement, useId, useState, type ReactNode } from 'react';
import { Button as AntButton, Checkbox, Tooltip } from 'antd';
import { EditOutlined, DeleteOutlined } from '@ant-design/icons';
import { useTranslations } from 'next-intl';
import { ConfirmDeleteDialog } from './confirm-delete-dialog';
import { DecimalInput } from './decimal-input';

/** Associate labels with the underlying input, Select or DateTimePicker. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  const generatedId = useId();
  const items = Children.toArray(children);
  const control = items.find(
    (child) => isValidElement<{ id?: string; type?: string }>(child) && child.props.type !== 'hidden',
  );
  const id = isValidElement<{ id?: string }>(control) ? (control.props.id ?? generatedId) : generatedId;
  return (
    <div className="min-w-0">
      <label className="label" htmlFor={id}>
        {label}
      </label>
      {items.map((child) =>
        child === control && isValidElement<{ id?: string }>(child) ? cloneElement(child, { id }) : child,
      )}
    </div>
  );
}

export function AmountField({
  label,
  name,
  initial = '',
  required = true,
  maxDecimals = 4,
  allowZero = false,
  max,
}: {
  label: string;
  name: string;
  initial?: string;
  required?: boolean;
  maxDecimals?: number;
  allowZero?: boolean;
  max?: number;
}) {
  const t = useTranslations('validation');
  const [value, setValue] = useState(initial);
  const [touched, setTouched] = useState(false);
  const id = useId();
  const validationMessage = () => {
    if (!value) return required ? t('required') : '';
    if (!/^-?\d+(\.\d+)?$/.test(value)) return t('decimal');
    if (value.split('.')[0]!.replace(/^-/, '').length > 14) return t('maxIntegerDigits', { max: 14 });
    if ((value.split('.')[1]?.length ?? 0) > maxDecimals) return t('maxDecimals', { max: maxDecimals });
    if (allowZero ? Number(value) < 0 : Number(value) <= 0) return t(allowZero ? 'nonNegative' : 'positive');
    if (max !== undefined && Number(value) > max) return t('maxNumber', { max });
    return '';
  };
  const error = validationMessage();
  return (
    <Field label={label}>
      <DecimalInput
        id={id}
        name={`${name}Display`}
        value={value}
        onChange={setValue}
        required={required}
        aria-invalid={touched && !!error}
        aria-describedby={touched && error ? `${id}-error` : undefined}
        onBlur={() => setTouched(true)}
        onInvalid={() => setTouched(true)}
        ref={(input) => input?.setCustomValidity(error)}
      />
      <input type="hidden" name={name} value={value} />
      {touched && error && (
        <p id={`${id}-error`} className="field-error" role="alert">
          {error}
        </p>
      )}
    </Field>
  );
}
export function RecordActions({
  onEdit,
  onDelete,
  disabled,
  confirmDescription,
  outlined = false,
}: {
  onEdit?: () => void;
  onDelete: () => unknown | Promise<unknown>;
  disabled: boolean;
  confirmDescription?: string;
  outlined?: boolean;
}) {
  const t = useTranslations('common');
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <div className="inline-flex items-center justify-center gap-1 whitespace-nowrap">
        {onEdit && (
          <Tooltip title={t('edit')}>
            <AntButton
              type={outlined ? 'default' : 'text'}
              size="small"
              aria-label={t('edit')}
              icon={<EditOutlined />}
              disabled={disabled}
              onClick={onEdit}
            />
          </Tooltip>
        )}
        <Tooltip title={t('delete')}>
          <AntButton
            type={outlined ? 'default' : 'text'}
            danger
            size="small"
            aria-label={t('delete')}
            icon={<DeleteOutlined />}
            disabled={disabled}
            onClick={() => setConfirm(true)}
          />
        </Tooltip>
      </div>
      <ConfirmDeleteDialog
        open={confirm}
        description={confirmDescription ?? t('deleteRecordWarning')}
        busy={disabled}
        onClose={() => setConfirm(false)}
        onConfirm={onDelete}
      />
    </>
  );
}

/** Standard Ant Design checkbox: compact, borderless and fully labelled. */
export function CheckboxOption({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <div className="mt-2">
      <Checkbox checked={checked} onChange={(event) => onChange(event.target.checked)}>
        {children}
      </Checkbox>
    </div>
  );
}
