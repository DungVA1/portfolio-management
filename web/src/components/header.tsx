'use client';

import { LineChartOutlined, WalletOutlined } from '@ant-design/icons';
import { Avatar, Button, Menu, Tag } from 'antd';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useAuth } from '@/lib/auth/auth-context';
import { DESIGN_COLORS } from '@/lib/design-tokens';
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
      <div className="page-shell header-layout">
        <Link href="/" aria-label={t('common.appName')} className="brand-link">
          <span className="brand-mark" aria-hidden="true">
            <LineChartOutlined />
          </span>
          <span className="brand-wordmark">{t('common.appName')}</span>
        </Link>
        <nav aria-label={t('nav.mainMenu')} className="header-nav">
          <Menu
            mode="horizontal"
            disabledOverflow
            selectedKeys={[path.startsWith('/portfolio') ? '/portfolio' : path === '/' ? '/' : '']}
            items={items}
            style={{ borderBottom: 0, background: 'transparent', minWidth: 0 }}
          />
        </nav>
        <div className="header-account">
          {status === 'authenticated' && user ? (
            <Link
              href="/account"
              aria-label={t('nav.openAccount', { name })}
              title={name}
              aria-current={path.startsWith('/account') ? 'page' : undefined}
              className="account-link"
            >
              <Avatar size="small" style={{ background: DESIGN_COLORS.primary }}>
                {name.trim().charAt(0).toUpperCase()}
              </Avatar>
              <span className="account-name">{name}</span>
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
        </div>
        <div className="header-language">
          <LocaleSwitcher />
        </div>
      </div>
    </header>
  );
}
