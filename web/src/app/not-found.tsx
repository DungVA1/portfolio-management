import { Section } from '@/components/ui';
import Link from 'next/link';
import { getTranslations } from 'next-intl/server';

export default async function NotFound() {
  const t = await getTranslations();
  return (
    <Section className="card space-y-2">
      <p>{t('errors.NOT_FOUND')}</p>
      <Link href="/" className="text-amber-700 underline">
        {t('nav.home')}
      </Link>
    </Section>
  );
}
