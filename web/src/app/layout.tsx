import { AntdRegistry } from '@ant-design/nextjs-registry';
import type { Metadata, Viewport } from 'next';
import { NextIntlClientProvider } from 'next-intl';
import { getLocale, getTranslations } from 'next-intl/server';
import type { CSSProperties, ReactNode } from 'react';
import { designVariables } from '@/lib/design-tokens';
import { Header } from '@/components/header';
import { Providers } from './providers';
import './globals.css';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('common');
  return { title: t('appName'), description: 'SJC gold price tracker and portfolio manager' };
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const locale = await getLocale();
  const nav = await getTranslations('nav');
  return (
    <html lang={locale} style={designVariables as CSSProperties}>
      <body>
        <NextIntlClientProvider>
          <AntdRegistry>
            <Providers>
              <a className="skip-link" href="#main-content">
                {nav('skipToContent')}
              </a>
              <Header />
              <main id="main-content" tabIndex={-1} className="page-shell app-main">
                {children}
              </main>
            </Providers>
          </AntdRegistry>
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
