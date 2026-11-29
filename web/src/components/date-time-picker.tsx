'use client';

import { Button, DatePicker } from 'antd';
import dayjs from 'dayjs';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import utc from 'dayjs/plugin/utc';
import { useState } from 'react';
import 'dayjs/locale/vi';
import { useLocale, useTranslations } from 'next-intl';
import { utcIsoToVnLocal } from '@/lib/format';

dayjs.extend(customParseFormat);
dayjs.extend(utc);
type Props = {
  id: string;
  /** Vietnam wall-clock value, date-only YYYY-MM-DD or YYYY-MM-DDTHH:mm. */
  value: string;
  onChange: (value: string) => void;
  onBlur?: () => void;
  now?: () => Date;
  invalid?: boolean;
  mode?: 'datetime' | 'date';
  allowFuture?: boolean;
  readOnly?: boolean;
  minDate?: string;
  maxDate?: string;
};

/** Ant Design picker; wall-clock values are converted to UTC only when the form is submitted. */
export function DateTimePicker({
  id,
  value,
  onChange,
  onBlur,
  now = () => new Date(),
  invalid,
  mode = 'datetime',
  allowFuture = false,
  readOnly = false,
  minDate = '1990-01-01',
  maxDate = '2200-12-31',
}: Props) {
  const t = useTranslations('tx');
  const locale = useLocale();
  const [open, setOpen] = useState(false);
  const dateOnly = mode === 'date';
  const canonical = dateOnly ? 'YYYY-MM-DD' : 'YYYY-MM-DDTHH:mm';
  const current = dayjs.utc(utcIsoToVnLocal(now()), 'YYYY-MM-DDTHH:mm', true);
  const minimum = dayjs.utc(minDate).startOf('day');
  const maximum = allowFuture ? dayjs.utc(maxDate).endOf('day') : current;
  const selected = dayjs.utc(value, canonical, true);
  return (
    <DatePicker
      id={id}
      open={open}
      onOpenChange={setOpen}
      minDate={minimum}
      maxDate={maximum}
      showNow={false}
      renderExtraFooter={() => (
        <Button
          size="small"
          type="link"
          onClick={() => {
            onChange(current.format(canonical));
            setOpen(false);
          }}
        >
          {t(dateOnly ? 'today' : 'now')}
        </Button>
      )}
      value={selected.isValid() ? selected.locale(locale) : null}
      format={
        locale === 'vi' ? `DD/MM/YYYY${dateOnly ? '' : ' HH:mm'}` : `MMM D, YYYY${dateOnly ? '' : ' h:mm A'}`
      }
      showTime={dateOnly ? false : { format: 'HH:mm' }}
      allowClear={false}
      inputReadOnly
      disabled={readOnly}
      status={invalid ? 'error' : undefined}
      placeholder={t(dateOnly ? 'pickDateOnly' : 'pickDate')}
      style={{ width: '100%' }}
      disabledDate={(day) => day.isBefore(minimum, 'day') || day.isAfter(maximum, 'day')}
      disabledTime={(day) =>
        !allowFuture && day?.isSame(current, 'day')
          ? {
              disabledHours: () =>
                Array.from({ length: 24 }, (_, i) => i).filter((hour) => hour > current.hour()),
              disabledMinutes: (hour) =>
                hour === current.hour()
                  ? Array.from({ length: 60 }, (_, i) => i).filter((minute) => minute > current.minute())
                  : [],
            }
          : {}
      }
      onBlur={onBlur}
      onChange={(next) => {
        if (next)
          onChange(
            (next.isBefore(minimum) ? minimum : next.isAfter(maximum) ? maximum : next).format(canonical),
          );
      }}
    />
  );
}
