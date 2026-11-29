'use client';
import { Tag } from 'antd';
import { useTranslations } from 'next-intl';
import type { TxType } from '@/lib/api/types';
export function TransactionTypeBadge({ type }: { type: TxType }) {
  const t = useTranslations('tx');
  return <Tag color={type === 'BUY' ? 'green' : 'red'}>{t(type)}</Tag>;
}
