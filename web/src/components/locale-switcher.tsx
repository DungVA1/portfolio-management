'use client';

import { Segmented } from 'antd';
import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { LOCALE_COOKIE, type Locale } from '@/i18n/config';

/** Flat vector flags render consistently without the platform's waving emoji artwork. */
function LanguageFlag({ locale }: { locale: Locale }) {
  return (
    <svg
      viewBox="0 0 30 20"
      width="18"
      height="12"
      aria-hidden="true"
      focusable="false"
      className="shrink-0 overflow-hidden"
    >
      {locale === 'vi' ? (
        <>
          <path fill="#da251d" d="M0 0h30v20H0z" />
          <path
            fill="#ffdf00"
            d="m15 3 1.57 4.84h5.09l-4.12 2.99 1.57 4.83L15 12.67l-4.11 2.99 1.57-4.83-4.12-2.99h5.09z"
          />
        </>
      ) : (
        <>
          <path fill="#012169" d="M0 0h30v20H0z" />
          <path stroke="#fff" strokeWidth="4" d="m0 0 30 20M30 0 0 20" />
          <path stroke="#c8102e" strokeWidth="1.5" d="m0 0 30 20M30 0 0 20" />
          <path stroke="#fff" strokeWidth="7" d="M15 0v20M0 10h30" />
          <path stroke="#c8102e" strokeWidth="4" d="M15 0v20M0 10h30" />
        </>
      )}
    </svg>
  );
}

export function LocaleSwitcher() {
  const t = useTranslations('nav');
  const current = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  return (
    <Segmented<Locale>
      aria-label={t('language')}
      value={current as Locale}
      disabled={pending}
      options={[
        {
          value: 'vi',
          title: 'Tiếng Việt',
          label: (
            <span aria-label="Tiếng Việt" className="inline-flex items-center gap-1.5">
              <LanguageFlag locale="vi" />
              VI
            </span>
          ),
        },
        {
          value: 'en',
          title: 'English',
          label: (
            <span aria-label="English" className="inline-flex items-center gap-1.5">
              <LanguageFlag locale="en" />
              EN
            </span>
          ),
        },
      ]}
      onChange={(next) => {
        if (next !== current) {
          document.cookie = `${LOCALE_COOKIE}=${next}; path=/; max-age=31536000; samesite=lax`;
          startTransition(() => router.refresh());
        }
      }}
    />
  );
}
