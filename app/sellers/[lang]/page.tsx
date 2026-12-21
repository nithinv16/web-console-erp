import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import PublicHeader from '@/components/seo/PublicHeader';
import PublicFooter from '@/components/seo/PublicFooter';
import {
  StoreIcon,
  PackageIcon,
  DocumentTextIcon,
  TruckIcon,
  ArrowRightIcon,
  CheckIcon,
  UsersIcon,
  CurrencyRupeeIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
} from '@/components/seo/Icons';
import { INDIAN_LANGUAGES_CONTENT, getLanguageContent } from '@/lib/seo/languages-data';
import styles from '@/components/seo/publicPages.module.css';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.dukaaon.in').replace(/\/$/, '');

export async function generateMetadata({
  params,
}: {
  params: Promise<{ lang: string }>;
}): Promise<Metadata> {
  const { lang } = await params;
  const content = getLanguageContent(lang);
  if (!content) return {};

  const pageUrl = `${SITE_URL}/sellers/${content.code}`;
  const title = `${content.heroTitle} ${content.heroTitleHighlight} | DukaaOn`;

  const languageAlternates: Record<string, string> = {
    'x-default': `${SITE_URL}/sellers`,
    'en-IN': `${SITE_URL}/sellers`,
  };

  Object.values(INDIAN_LANGUAGES_CONTENT).forEach((l) => {
    languageAlternates[l.hreflang] = `${SITE_URL}/sellers/${l.code}`;
  });

  return {
    title,
    description: content.heroLede,
    alternates: {
      canonical: pageUrl,
      languages: languageAlternates,
    },
    openGraph: {
      title,
      description: content.heroLede,
      url: pageUrl,
      type: 'website',
      locale: content.hreflang,
    },
  };
}

export default async function LocalizedSellerPage({
  params,
}: {
  params: Promise<{ lang: string }>;
}) {
  const { lang } = await params;
  const content = getLanguageContent(lang);

  if (!content) {
    notFound();
  }

  const pageUrl = `${SITE_URL}/sellers/${content.code}`;

  const webpageLd = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: `${content.heroTitle} ${content.heroTitleHighlight}`,
    description: content.heroLede,
    url: pageUrl,
    inLanguage: content.hreflang,
    publisher: {
      '@type': 'Organization',
      name: 'DukaaOn',
      url: SITE_URL,
    },
  };

  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: content.faq.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  };

  const breadcrumbsLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/sellers` },
      { '@type': 'ListItem', position: 2, name: 'Languages', item: `${SITE_URL}/sellers/languages` },
      { '@type': 'ListItem', position: 3, name: content.nativeName, item: pageUrl },
    ],
  };

  const getFeatureIcon = (idx: number) => {
    switch (idx) {
      case 0:
        return (
          <div className={`${styles.cardIconBox} ${styles.iconBoxOrange}`}>
            <StoreIcon size={24} color="var(--primary)" />
          </div>
        );
      case 1:
        return (
          <div className={`${styles.cardIconBox} ${styles.iconBoxBlue}`}>
            <PackageIcon size={24} color="var(--secondary)" />
          </div>
        );
      case 2:
        return (
          <div className={`${styles.cardIconBox} ${styles.iconBoxGreen}`}>
            <DocumentTextIcon size={24} color="var(--teal)" />
          </div>
        );
      default:
        return (
          <div className={`${styles.cardIconBox} ${styles.iconBoxYellow}`}>
            <TruckIcon size={24} color="#d97706" />
          </div>
        );
    }
  };

  return (
    <div className={styles.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(webpageLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsLd) }}
      />

      <PublicHeader currentPath={`/sellers/${content.code}`} />

      <main id="main">
        {/* Localized Hero */}
        <section className={styles.hero}>
          <div className={styles.shell}>
            <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
              <Link href="/sellers" className={styles.breadcrumbLink}>Home</Link>
              <span className={styles.breadcrumbSep}>/</span>
              <Link href="/sellers/languages" className={styles.breadcrumbLink}>Languages</Link>
              <span className={styles.breadcrumbSep}>/</span>
              <span className={styles.breadcrumbCurrent}>{content.nativeName}</span>
            </nav>

            <div className={styles.pill}>
              <span className={styles.pillBadgeGreen}>{content.nameEnglish}</span>
              {content.heroBadge}
            </div>

            <h1 className={styles.heroTitle}>
              {content.heroTitle}
              <span className={styles.gradText}>{content.heroTitleHighlight}</span>
            </h1>

            <p className={styles.heroLede}>
              {content.heroLede}
            </p>

            <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', marginBottom: '32px' }}>
              <Link href="/signup" className={styles.btnPrimary}>
                {content.ctaText} <ArrowRightIcon size={16} />
              </Link>
              <Link href="#features" className={styles.btnOutline}>
                {content.seeHowItWorks}
              </Link>
            </div>

            {/* Stats Row */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: '20px', marginTop: '36px', paddingTop: '28px', borderTop: '1px solid var(--line)' }}>
              {content.stats.map((s, idx) => (
                <div key={idx}>
                  <div style={{ fontSize: '28px', fontWeight: 800, color: 'var(--primary)', letterSpacing: '-0.02em' }}>{s.value}</div>
                  <div style={{ fontSize: '13px', color: 'var(--muted)', fontWeight: 600, marginTop: '4px' }}>{s.label}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Retailer App (www.dukaaon.in) & Delivery Benefit Banner in Regional Language */}
        <section className={styles.shell} style={{ margin: '56px auto' }}>
          <div className={styles.highlightBanner}>
            <div>
              <div className={styles.pill} style={{ background: 'rgba(255, 255, 255, 0.12)', color: '#fff', borderColor: 'rgba(255, 255, 255, 0.25)', marginBottom: '18px' }}>
                <span className={styles.pillBadge} style={{ background: 'var(--yellow)', color: '#111827' }}>Retailer Network</span>
                {content.retailerBenefitBadge}
              </div>
              <h2>{content.retailerBenefitTitle}</h2>
              <p>{content.retailerBenefitDesc}</p>

              <div style={{ marginTop: '24px', paddingTop: '20px', borderTop: '1px solid rgba(255, 255, 255, 0.2)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
                  <TruckIcon size={20} color="#ffb703" />
                  <h3 style={{ fontSize: '20px', color: '#ffb703', margin: 0 }}>
                    {content.deliveryBenefitTitle}
                  </h3>
                </div>
                <p style={{ margin: 0, color: '#e2e8f0' }}>
                  {content.deliveryBenefitDesc}
                </p>
              </div>
            </div>

            <div className={styles.retailerAppCard} style={{ textAlign: 'center' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '56px', height: '56px', borderRadius: '16px', background: 'rgba(255, 183, 3, 0.2)', color: '#ffb703', marginBottom: '16px' }}>
                <StoreIcon size={28} color="var(--yellow)" />
              </div>
              <h3 style={{ color: '#fff', fontSize: '22px', marginBottom: '8px' }}>
                www.dukaaon.in
              </h3>
              <p style={{ color: '#cbd5e1', fontSize: '14px', marginBottom: '20px', lineHeight: '1.6' }}>
                Retailer App for Kiranas, Supermarkets & Department Stores
              </p>
              <a
                href="https://www.dukaaon.in"
                target="_blank"
                rel="noopener noreferrer"
                className={styles.btnPrimary}
                style={{ width: '100%', background: '#ffb703', color: '#111827', fontWeight: 700 }}
              >
                dukaaon.in Retailer Platform <ExternalLinkIcon size={16} />
              </a>
            </div>
          </div>
        </section>

        {/* Key Features in Regional Language */}
        <section id="features" className={styles.shell} style={{ margin: '72px auto' }}>
          <div className={styles.cardsGrid}>
            {content.keyFeatures.map((f, idx) => (
              <div key={idx} className={styles.card}>
                {getFeatureIcon(idx)}
                <h3 className={styles.cardTitle}>{f.title}</h3>
                <p className={styles.cardText}>{f.desc}</p>
              </div>
            ))}
          </div>
        </section>

        {/* FAQs */}
        <section className={`${styles.shell} ${styles.faqSection}`}>
          <div style={{ textAlign: 'center', maxWidth: '640px', margin: '0 auto 36px' }}>
            <h2 style={{ fontSize: '30px', marginBottom: '8px' }}>
              FAQ ({content.nativeName})
            </h2>
            <p style={{ color: 'var(--muted)' }}>
              Frequently Asked Questions for regional wholesalers and distributors.
            </p>
          </div>
          <div className={styles.faqList}>
            {content.faq.map((item, idx) => (
              <details key={idx} className={styles.faqItem} open={idx === 0}>
                <summary className={styles.faqSummary}>{item.q}</summary>
                <div className={styles.faqBody}>{item.a}</div>
              </details>
            ))}
          </div>
        </section>

        {/* Switch Language Bar */}
        <section className={styles.shell} style={{ margin: '56px auto' }}>
          <h3 style={{ fontSize: '20px', marginBottom: '16px' }}>Other Indian Languages:</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {Object.values(INDIAN_LANGUAGES_CONTENT).filter((l) => l.code !== content.code).map((other) => (
              <Link
                key={other.code}
                href={`/sellers/${other.code}`}
                className={styles.btnOutline}
                style={{ fontSize: '13px', padding: '8px 16px', borderRadius: '10px' }}
              >
                {other.nativeName} ({other.nameEnglish})
              </Link>
            ))}
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}

