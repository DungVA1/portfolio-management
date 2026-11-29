import { render } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';
import { DesignProvider } from '@/components/design-provider';
import en from '../../messages/en.json';
import vi from '../../messages/vi.json';

export function renderWithIntl(ui: ReactElement, locale: 'en' | 'vi' = 'en') {
  return render(
    <NextIntlClientProvider locale={locale} messages={locale === 'en' ? en : vi} timeZone="Asia/Ho_Chi_Minh">
      <DesignProvider motion={false}>{ui}</DesignProvider>
    </NextIntlClientProvider>,
  );
}
