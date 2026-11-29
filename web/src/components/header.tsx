'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import type { User } from '@/lib/api/types';
import { useAuth } from '@/lib/auth/auth-context';
import { LocaleSwitcher } from './locale-switcher';

type NavItem = { href: string; label: string; icon: ReactNode; isActive: (pathname: string) => boolean };

export function Header() {
  const t = useTranslations();
  const { status, user } = useAuth();
  const pathname = usePathname();

  const items: NavItem[] = [
    { href: '/', label: t('nav.home'), icon: <ChartIcon />, isActive: (p) => p === '/' },
    ...(status === 'authenticated'
      ? [{ href: '/portfolio', label: t('nav.portfolio'), icon: <WalletIcon />, isActive: (p: string) => p.startsWith('/portfolio') }]
      : []),
  ];

  return (
    <header className="border-b border-stone-200 bg-white shadow-sm">
      <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5">
        <Link
          href="/"
          className="flex shrink-0 items-center gap-2 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"
        >
          <LogoMark />
          <span className="text-sm font-semibold tracking-tight text-stone-900 sm:text-base">{t('common.appName')}</span>
        </Link>

        <nav aria-label={t('nav.mainMenu')} className="order-last flex w-full items-center gap-1 sm:order-none sm:w-auto">
          {items.map((item) => {
            const active = item.isActive(pathname);
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 ${
                  active ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200' : 'text-stone-600 hover:bg-stone-100 hover:text-stone-900'
                }`}
              >
                {item.icon}
                {item.label}
              </Link>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          {status === 'authenticated' && user ? (
            <UserButton user={user} active={pathname.startsWith('/account')} />
          ) : status === 'anonymous' ? (
            <>
              <Link href="/login" className="btn-secondary py-1.5!">
                {t('nav.login')}
              </Link>
              <Link href="/register" className="btn-primary py-1.5!">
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

/** Name (or email) of the signed-in user; opens the account page, where the user can log out. */
function UserButton({ user, active }: { user: User; active: boolean }) {
  const t = useTranslations('nav');
  const label = user.name ?? user.email;
  return (
    <Link
      href="/account"
      aria-current={active ? 'page' : undefined}
      aria-label={t('openAccount', { name: label })}
      title={label}
      className={`flex min-w-0 items-center gap-2 rounded-full py-1 pr-1 pl-1 text-sm font-medium transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 sm:pr-3 ${
        active ? 'bg-amber-50 text-amber-800 ring-1 ring-amber-200' : 'text-stone-700 hover:bg-stone-100'
      }`}
    >
      <span aria-hidden="true" className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-600 text-xs font-semibold text-white">
        {label.trim().charAt(0).toUpperCase()}
      </span>
      <span className="hidden max-w-40 truncate sm:inline">{label}</span>
      {user.plan && <span className="max-w-24 truncate rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900" title={user.plan.name}>{user.plan.name}</span>}
    </Link>
  );
}

function LogoMark() {
  return (
    <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-600 text-white">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 3v18h18" />
        <path d="m7 14 4-4 3 3 5-6" />
      </svg>
    </span>
  );
}

function ChartIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="m3 17 6-6 4 4 8-8" />
      <path d="M14 7h7v7" />
    </svg>
  );
}

function WalletIcon() {
  return (
    <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5" />
      <path d="M16 14h.01" />
    </svg>
  );
}
