'use client';

import { LineChartOutlined, WalletOutlined } from '@ant-design/icons';
import { Avatar, Button, Menu, Tag } from 'antd';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/lib/auth/auth-context';
import { LocaleSwitcher } from './locale-switcher';

export function Header() {
  const t = useTranslations();
  const { status, user } = useAuth();
  const path = usePathname();
  const items = [
    {
      key: '/',
      icon: <LineChartOutlined />,
      label: (
        <Link href="/" aria-current={path === '/' ? 'page' : undefined}>
          {t('nav.home')}
        </Link>
      ),
    },
    ...(status === 'authenticated'
      ? [
          {
            key: '/portfolio',
            icon: <WalletOutlined />,
            label: (
              <Link href="/portfolio" aria-current={path.startsWith('/portfolio') ? 'page' : undefined}>
                {t('nav.portfolio')}
              </Link>
            ),
          },
        ]
      : []),
  ];
  const name = user?.name ?? user?.email ?? '';
  return (
    <header className="site-header">
      <div className="page-shell flex flex-wrap items-center gap-x-5 gap-y-2 py-2">
        <Link href="/" aria-label={t('common.appName')} className="inline-flex shrink-0 items-center gap-2 font-semibold">
          <Avatar shape="square" style={{ background: '#d97706' }} icon={<LineChartOutlined />} />
          <span>{t('common.appName')}</span>
        </Link>
        <nav
          aria-label={t('nav.mainMenu')}
          className="order-last w-full min-w-0 sm:order-none sm:w-auto sm:flex-1"
        >
          <Menu
            mode="horizontal"
            selectedKeys={[path.startsWith('/portfolio') ? '/portfolio' : path === '/' ? '/' : '']}
            items={items}
            style={{ borderBottom: 0, background: 'transparent', minWidth: 0 }}
          />
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {status === 'authenticated' && user ? (
            <Link
              href="/account"
              aria-label={t('nav.openAccount', { name })}
              title={name}
              aria-current={path.startsWith('/account') ? 'page' : undefined}
              className="inline-flex min-w-0 items-center gap-2"
            >
              <Avatar size="small" style={{ background: '#d97706' }}>
                {name.trim().charAt(0).toUpperCase()}
              </Avatar>
              <span className="hidden max-w-32 truncate text-sm sm:inline">{name}</span>
              {user.plan && <Tag color="gold">{user.plan.name}</Tag>}
            </Link>
          ) : status === 'anonymous' ? (
            <>
              <Button href="/login" size="small">
                {t('nav.login')}
              </Button>
              <Button href="/register" type="primary" size="small">
                {t('nav.register')}
              </Button>
            </>
          ) : null}
          <LocaleSwitcher />
        </div>
      </div>
    </header>
  );
}
