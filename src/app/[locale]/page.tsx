import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { notFound } from 'next/navigation';
import { dictionary, isLocale } from '@/lib/i18n';
import { EnsembleArt } from '@/components/ensemble-art';
export const dynamic = 'force-dynamic';
export default async function Home({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!isLocale(locale)) notFound();
  const t = dictionary(locale);
  return (
    <section className="hero">
      <div>
        <h1>{t.headline}</h1>
        <p className="hero-description">{t.subheadline}</p>
        <div className="hero-actions">
          <Link className="button" href={`/${locale}/ensembles`}>
            {t.findSub}
            <ArrowRight />
          </Link>
        </div>
      </div>
      <EnsembleArt />
    </section>
  );
}
