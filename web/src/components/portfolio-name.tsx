'use client';

import { Button, Input, Tag, Tooltip } from 'antd';
import { CheckOutlined, CloseOutlined, EditOutlined } from '@ant-design/icons';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { usePortfolioWrite } from '@/lib/api/hooks';
import type { Portfolio } from '@/lib/api/types';
import { useErrorMessage } from '@/lib/use-error-message';
import { ErrorState } from './states';

/** The same name, type tag and inline rename form on list and detail pages. */
export function PortfolioName({
  portfolio,
  heading = 'h2',
  onEditingChange,
}: {
  portfolio: Portfolio;
  heading?: 'h1' | 'h2';
  onEditingChange?: (editing: boolean) => void;
}) {
  const t = useTranslations();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(portfolio.name);
  const write = usePortfolioWrite();
  const errorMessage = useErrorMessage();
  const Heading = heading;
  const textSize = heading === 'h1' ? 'text-xl' : 'text-lg';
  const changeEditing = (value: boolean) => {
    setEditing(value);
    onEditingChange?.(value);
  };
  const cancel = () => {
    if (write.isPending) return;
    changeEditing(false);
    write.reset();
  };
  return (
    <div className="portfolio-name min-w-0 flex-1 space-y-2">
      <div className="relative flex min-w-0 max-w-full items-center gap-2">
        <Heading
          id={`portfolio-name-${portfolio.id}`}
          className={`min-w-0 truncate font-semibold leading-7 ${textSize}`}
          title={portfolio.name}
          aria-hidden={editing || undefined}
          style={{ visibility: editing ? 'hidden' : undefined }}
        >
          {portfolio.name}
        </Heading>
        <div
          className="flex shrink-0 items-center gap-2"
          style={{ visibility: editing ? 'hidden' : undefined }}
        >
          <Tag>{t(`assets.${portfolio.assetType}`)}</Tag>
          <Tooltip title={t('assets.renamePortfolio')}>
            <Button
              className="relative z-20"
              type="text"
              size="small"
              icon={<EditOutlined />}
              aria-label={t('assets.renamePortfolio')}
              disabled={write.isPending || editing}
              onClick={() => {
                setDraft(portfolio.name);
                changeEditing(true);
                write.reset();
              }}
            />
          </Tooltip>
        </div>
        {editing && (
          <form
            className="absolute inset-y-0 left-0 z-20 flex w-[268px] max-w-full items-center gap-2"
            onSubmit={async (event) => {
              event.preventDefault();
              if (!draft.trim() || write.isPending) return;
              if (draft.trim() === portfolio.name) {
                cancel();
                return;
              }
              try {
                await write.mutateAsync({
                  path: `/portfolios/${portfolio.id}`,
                  method: 'PATCH',
                  body: { name: draft.trim() },
                });
                changeEditing(false);
              } catch {
                /* Keep the draft and show the localized error. */
              }
            }}
          >
            <Input
              aria-label={t('assets.portfolioName')}
              name="name"
              value={draft}
              variant="outlined"
              required
              maxLength={60}
              autoFocus
              disabled={write.isPending}
              className={`!h-7 !w-0 !min-w-0 !flex-1 !py-0 !font-semibold ${heading === 'h1' ? '!text-xl' : '!text-lg'}`}
              style={{ lineHeight: '26px' }}
              onFocus={(event) => {
                const input = event.currentTarget;
                input.setSelectionRange(input.value.length, input.value.length);
                input.scrollLeft = input.scrollWidth;
              }}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') {
                  event.preventDefault();
                  cancel();
                }
              }}
            />
            <div className="flex shrink-0 items-center gap-1">
              <Tooltip title={t('common.save')}>
                <Button
                  htmlType="submit"
                  type="primary"
                  size="small"
                  className="!h-7 !w-7 !shrink-0 !rounded-md"
                  icon={<CheckOutlined />}
                  aria-label={t('common.save')}
                  loading={write.isPending}
                  disabled={!draft.trim()}
                />
              </Tooltip>
              <Tooltip title={t('common.cancel')}>
                <Button
                  htmlType="button"
                  type="default"
                  size="small"
                  className="!h-7 !w-7 !shrink-0 !rounded-md"
                  icon={<CloseOutlined />}
                  aria-label={t('common.cancel')}
                  disabled={write.isPending}
                  onClick={cancel}
                />
              </Tooltip>
            </div>
          </form>
        )}
      </div>
      {write.error && <ErrorState message={errorMessage(write.error)} />}
    </div>
  );
}
