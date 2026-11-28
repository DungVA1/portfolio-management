'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/lib/auth/auth-context';
import { LocaleSwitcher } from './locale-switcher';

export function Header() {
  const t = useTranslations();
  const { status, user, logout } = useAuth();
  const router = useRouter();

  return (
    <header className="border-b border-stone-200 bg-white">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
        <Link href="/" className="font-semibold text-amber-700">
          {t('common.appName')}
        </Link>
        <nav className="flex items-center gap-3 text-sm">
          <Link href="/" className="hover:underline">
            {t('nav.home')}
          </Link>
          {status === 'authenticated' && (
            <Link href="/portfolio" className="hover:underline">
              {t('nav.portfolio')}
            </Link>
          )}
        </nav>
        <div className="ml-auto flex items-center gap-3 text-sm">
          {status === 'authenticated' ? (
            <>
              <span className="hidden max-w-40 truncate text-stone-500 sm:inline" title={user?.email}>
                {user?.email}
              </span>
              <button
                type="button"
                className="hover:underline"
                onClick={async () => {
                  await logout();
                  router.push('/');
                }}
              >
                {t('nav.logout')}
              </button>
            </>
          ) : status === 'anonymous' ? (
            <>
              <Link href="/login" className="hover:underline">
                {t('nav.login')}
              </Link>
              <Link href="/register" className="btn-primary py-1!">
                {t('nav.register')}
              </Link>
            </>
          ) : null}
          <LocaleSwitcher />
        </div>
      </div>
    </header>
  );
}
