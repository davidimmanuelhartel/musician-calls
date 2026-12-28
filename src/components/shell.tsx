import Link from 'next/link';
import { Suspense } from 'react';
import { dictionary, type Locale } from '@/lib/i18n';
import { LanguageToggle } from './language-toggle';
export function Header({ locale }: { locale: Locale }) {
  const t = dictionary(locale);
  return (
    <header className="header">
      <Link className="nav-link" href={`/${locale}/ensembles`}>
        {t.myEnsembles}
      </Link>
      <Link className="brand" href={`/${locale}`} aria-label="Tutti">
        tutti<span className="wordmark-dot">.</span>
      </Link>
      <Suspense>
        <LanguageToggle locale={locale} />
      </Suspense>
    </header>
  );
}
