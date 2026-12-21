import type { Metadata } from 'next';
import Link from 'next/link';
import PublicHeader from '@/components/seo/PublicHeader';
import PublicFooter from '@/components/seo/PublicFooter';
import {
  GlobeIcon,
  ArrowRightIcon,
  ChevronRightIcon,
  StoreIcon,
  CheckIcon,
} from '@/components/seo/Icons';
import { INDIAN_LANGUAGES_CONTENT } from '@/lib/seo/languages-data';
import styles from '@/components/seo/publicPages.module.css';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.dukaaon.in').replace(/\/$/, '');
const PAGE_URL = `${SITE_URL}/sellers/languages`;

const TITLE = 'DukaaOn for Sellers in Indian Languages | മലയാളം, हिन्दी, தமிழ், ಕನ್ನಡ';
const DESCRIPTION =
  'Explore DukaaOn Seller Console and Cloud ERP in your regional Indian language: Malayalam, Hindi, Tamil, Kannada, Telugu, Bengali, Marathi, and Gujarati. 0% commission wholesale ordering and retailer delivery support.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: PAGE_URL },
  openGraph: {
    title: TITLE,
    description: DESCRIPTION,
    url: PAGE_URL,
    type: 'website',
  },
};

export default function LanguagesIndexPage() {
  const languagesList = Object.values(INDIAN_LANGUAGES_CONTENT);

  const breadcrumbsSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/sellers` },
      { '@type': 'ListItem', position: 2, name: 'Languages', item: PAGE_URL },
    ],
  };

  return (
    <div className={styles.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsSchema) }}
      />

      <PublicHeader currentPath="/sellers/languages" />

      <main id="main">
        {/* Hero */}
        <section className={styles.hero}>
          <div className={styles.shell}>
            <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
              <Link href="/sellers" className={styles.breadcrumbLink}>Home</Link>
              <span className={styles.breadcrumbSep}>/</span>
              <span className={styles.breadcrumbCurrent}>Indian Languages</span>
            </nav>

            <div className={styles.pill}>
              <span className={styles.pillBadgeGreen}>8 Indian Languages</span>
              Multilingual B2B Wholesale Platform
            </div>

            <h1 className={styles.heroTitle}>
              DukaaOn for Sellers in{' '}
              <span className={styles.gradText}>Your Regional Language.</span>
            </h1>

            <p className={styles.heroLede}>
              Wholesale trade in India is deeply rooted in regional commerce. Explore how DukaaOn connects distributors with local retail shops in Malayalam, Hindi, Tamil, Kannada, Telugu, Bengali, Marathi, and Gujarati.
            </p>
          </div>
        </section>

        {/* Language Grid */}
        <section className={styles.shell} style={{ margin: '56px auto' }}>
          <div className={styles.langGrid}>
            {languagesList.map((lang) => (
              <Link key={lang.code} href={`/sellers/${lang.code}`} className={styles.langCard}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '48px', height: '48px', borderRadius: '12px', background: 'rgba(255, 107, 53, 0.1)', color: 'var(--primary)', fontWeight: 800, fontSize: '18px', flexShrink: 0 }}>
                  {lang.code.toUpperCase()}
                </div>
                <div style={{ flex: 1 }}>
                  <div className={styles.langNameNative}>{lang.nativeName}</div>
                  <div className={styles.langNameEnglish}>
                    {lang.nameEnglish} • {lang.script}
                  </div>
                  <div style={{ fontSize: '12px', color: 'var(--primary)', marginTop: '6px', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    {lang.code === 'ml' ? 'കേരളം (Kerala Focus)' : 'Explore Hub'} <ArrowRightIcon size={13} />
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* Benefits banner */}
        <section className={styles.shell}>
          <div className={styles.highlightBanner}>
            <div>
              <div className={styles.pill} style={{ background: 'rgba(255, 255, 255, 0.12)', color: '#fff', borderColor: 'rgba(255, 255, 255, 0.25)', marginBottom: '18px' }}>
                <span className={styles.pillBadge} style={{ background: 'var(--yellow)', color: '#111827' }}>Regional Vernacular</span>
                Native Business Commerce
              </div>
              <h2>Run Your B2B Wholesale in the Language of Your Buyers</h2>
              <p>
                Both our retailer-facing app (<strong>www.dukaaon.in</strong>) and seller console support regional languages, making ordering seamless for local shop owners and warehouse crews.
              </p>
            </div>
            <div style={{ textAlign: 'center' }}>
              <Link href="/signup" className={styles.btnPrimary} style={{ background: '#ffb703', color: '#111827', padding: '14px 28px', fontSize: '16px', fontWeight: 700 }}>
                Register Free Today <ArrowRightIcon size={18} />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}

