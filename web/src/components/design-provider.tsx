'use client';

import { StyleProvider } from '@ant-design/cssinjs';
import { App, ConfigProvider, type ThemeConfig } from 'antd';
import enUS from 'antd/locale/en_US';
import viVN from 'antd/locale/vi_VN';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

const theme: ThemeConfig = {
  token: {
    colorPrimary: '#d97706',
    colorInfo: '#d97706',
    colorBgLayout: '#fafaf9',
    colorText: '#1c1917',
    borderRadius: 8,
    fontFamily: 'system-ui, -apple-system, "Segoe UI", sans-serif',
  },
  components: {
    Table: { cellPaddingBlockSM: 10, cellPaddingInlineSM: 12, headerBg: '#fafaf9' },
    Card: { bodyPadding: 20 },
    Segmented: { trackPadding: 3, itemSelectedBg: '#ffffff', itemSelectedColor: '#92400e' },
  },
};

/** One theme and locale for every page, popup and form control. */
export function DesignProvider({ children, motion = true }: { children: ReactNode; motion?: boolean }) {
  const locale = useLocale();
  const auth = useTranslations('auth');
  const componentLocale = locale === 'vi' ? viVN : enUS;
  return (
    <StyleProvider layer>
      <ConfigProvider
        theme={motion ? theme : { ...theme, token: { ...theme.token, motion: false } }}
        locale={{
          ...componentLocale,
          global: { ...componentLocale.global, show: auth('showPassword'), hide: auth('hidePassword') },
        }}
      >
        <App>{children}</App>
      </ConfigProvider>
    </StyleProvider>
  );
}
