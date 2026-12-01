'use client';

import { StyleProvider } from '@ant-design/cssinjs';
import { App, ConfigProvider, type ThemeConfig } from 'antd';
import enUS from 'antd/locale/en_US';
import viVN from 'antd/locale/vi_VN';
import { useLocale, useTranslations } from 'next-intl';
import type { ReactNode } from 'react';
import { DESIGN_COLORS as colors, DESIGN_FONT } from '@/lib/design-tokens';

const theme: ThemeConfig = {
  token: {
    colorPrimary: colors.primary,
    colorInfo: colors.primary,
    colorInfoBg: colors.primarySoft,
    colorInfoBorder: '#d3dfe7',
    colorInfoText: colors.primary,
    colorSuccess: colors.success,
    colorError: colors.danger,
    colorBgLayout: colors.background,
    colorBgContainer: colors.surface,
    colorText: colors.text,
    colorTextSecondary: colors.secondary,
    colorBorder: colors.border,
    colorBorderSecondary: '#e9eded',
    borderRadius: 10,
    borderRadiusLG: 16,
    controlHeight: 36,
    controlHeightSM: 28,
    controlHeightLG: 44,
    fontFamily: DESIGN_FONT,
    fontSize: 14,
    lineHeight: 1.6,
  },
  components: {
    Button: { fontWeight: 500, primaryShadow: 'none', defaultShadow: 'none' },
    Input: { paddingBlock: 7, activeShadow: '0 0 0 3px rgba(36, 61, 83, 0.08)' },
    Select: { optionSelectedBg: colors.primarySoft },
    Table: {
      cellPaddingBlockSM: 13,
      cellPaddingInlineSM: 14,
      headerBg: colors.subtle,
      headerColor: colors.secondary,
      headerSplitColor: 'transparent',
      rowHoverBg: '#f2f6f8',
    },
    Card: { bodyPadding: 24, bodyPaddingSM: 20, headerFontSize: 17, headerBg: 'transparent' },
    Menu: {
      itemBg: 'transparent',
      horizontalItemSelectedBg: colors.primarySoft,
      horizontalItemSelectedColor: colors.primary,
      itemBorderRadius: 8,
      horizontalLineHeight: '38px',
      activeBarHeight: 0,
    },
    Segmented: {
      trackPadding: 3,
      trackBg: '#eef1f1',
      itemSelectedBg: colors.surface,
      itemSelectedColor: colors.primary,
      itemColor: colors.secondary,
    },
    Modal: { borderRadiusLG: 16 },
    Tooltip: { borderRadius: 8 },
    Tag: { defaultBg: '#f1f4f3', defaultColor: colors.secondary },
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
