'use client';

import { useLocale, useTranslations } from 'next-intl';
import { useRouter } from 'next/navigation';
import { useTransition, type ComponentType } from 'react';
import { LOCALE_COOKIE, locales, type Locale } from '@/i18n/config';
import { FlagUS, FlagVN } from './flags';

const OPTIONS: Record<Locale, { short: string; name: string; Flag: ComponentType<{ className?: string }> }> = {
  vi: { short: 'Vie', name: 'Tiếng Việt', Flag: FlagVN },
  en: { short: 'Eng', name: 'English', Flag: FlagUS },
};
const ORDER: readonly Locale[] = ['vi', 'en'];

function saveLocale(locale: Locale): void {
  document.cookie = `${LOCALE_COOKIE}=${locale}; path=/; max-age=31536000; samesite=lax`;
}

/** Two flag buttons (Vie / Eng). The choice is kept in the NEXT_LOCALE cookie (no locale routing). */
export function LocaleSwitcher() {
  const t = useTranslations('nav');
  const current = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  const choose = (next: Locale) => {
    if (next === current) return;
    saveLocale(next);
    startTransition(() => router.refresh());
  };

  return (
    <div role="group" aria-label={t('language')} className="inline-flex shrink-0 rounded-lg border border-stone-200 bg-stone-100 p-0.5">
      {ORDER.filter((l) => locales.includes(l)).map((l) => {
        const { short, name, Flag } = OPTIONS[l];
        const active = l === current;
        return (
          <button
            key={l}
            type="button"
            lang={l}
            onClick={() => choose(l)}
            disabled={pending}
            aria-pressed={active}
            aria-label={active ? name : t('switchLanguage', { language: name })}
            title={name}
            className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:cursor-wait ${
              active ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-500 hover:text-stone-900'
            }`}
          >
            <Flag className={`h-3.5 w-5 rounded-[2px] ring-1 ring-black/10 ${active ? '' : 'opacity-70'}`} />
            {short}
          </button>
        );
      })}
    </div>
  );
}
