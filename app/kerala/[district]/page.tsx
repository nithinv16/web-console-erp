import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import PublicHeader from '@/components/seo/PublicHeader';
import PublicFooter from '@/components/seo/PublicFooter';
import {
  MapPinIcon,
  TruckIcon,
  StoreIcon,
  BuildingOfficeIcon,
  LightbulbIcon,
  ArrowRightIcon,
  CheckIcon,
  UsersIcon,
  CurrencyRupeeIcon,
  ExternalLinkIcon,
  ChevronRightIcon,
} from '@/components/seo/Icons';
import { KERALA_DISTRICTS, getDistrictBySlug } from '@/lib/seo/kerala-districts';
import styles from '@/components/seo/publicPages.module.css';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.dukaaon.in').replace(/\/$/, '');

export async function generateMetadata({
  params,
}: {
  params: Promise<{ district: string }>;
}): Promise<Metadata> {
  const { district } = await params;
  const d = getDistrictBySlug(district);
  if (!d) return {};

  const pageUrl = `${SITE_URL}/kerala/${d.slug}`;
  const title = `B2B Wholesale & Distributor ERP in ${d.name} | DukaaOn Kerala`;

  return {
    title,
    description: d.metaDescription,
    alternates: { canonical: pageUrl },
    openGraph: {
      title,
      description: d.metaDescription,
      url: pageUrl,
      type: 'website',
    },
    other: {
      'geo.region': 'IN-KL',
      'geo.placename': `${d.name}, Kerala, India`,
      'geo.position': `${d.latitude};${d.longitude}`,
      ICBM: `${d.latitude}, ${d.longitude}`,
    },
  };
}

export default async function DistrictPage({
  params,
}: {
  params: Promise<{ district: string }>;
}) {
  const { district } = await params;
  const d = getDistrictBySlug(district);

  if (!d) {
    notFound();
  }

  const pageUrl = `${SITE_URL}/kerala/${d.slug}`;

  const localBusinessLd = {
    '@context': 'https://schema.org',
    '@type': 'WholesaleStore',
    name: `DukaaOn Wholesale Platform & ERP - ${d.name}`,
    description: d.metaDescription,
    url: pageUrl,
    address: {
      '@type': 'PostalAddress',
      addressLocality: d.headquarters,
      addressRegion: 'Kerala',
      addressCountry: 'IN',
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: d.latitude,
      longitude: d.longitude,
    },
    areaServed: d.towns.map((t) => ({
      '@type': 'Place',
      name: `${t.name}, ${d.name}`,
      postalCode: t.pincode,
      geo: {
        '@type': 'GeoCoordinates',
        latitude: t.latitude,
        longitude: t.longitude,
      },
    })),
  };

  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: d.faq.map((item) => ({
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
      { '@type': 'ListItem', position: 2, name: 'Kerala Hub', item: `${SITE_URL}/kerala` },
      { '@type': 'ListItem', position: 3, name: d.name, item: pageUrl },
    ],
  };

  return (
    <div className={styles.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(localBusinessLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsLd) }}
      />

      <PublicHeader currentPath="/kerala" />

      <main id="main">
        {/* District Hero */}
        <section className={styles.hero}>
          <div className={styles.shell}>
            <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
              <Link href="/sellers" className={styles.breadcrumbLink}>Home</Link>
              <span className={styles.breadcrumbSep}>/</span>
              <Link href="/kerala" className={styles.breadcrumbLink}>Kerala Hub</Link>
              <span className={styles.breadcrumbSep}>/</span>
              <span className={styles.breadcrumbCurrent}>{d.name}</span>
            </nav>

            <div className={styles.pill}>
              <span className={styles.pillBadgeGreen}>{d.region}</span>
              GPS: {d.latitude.toFixed(4)}° N, {d.longitude.toFixed(4)}° E
            </div>

            <h1 className={styles.heroTitle}>
              B2B Wholesale & Distributor ERP in{' '}
              <span className={styles.gradText}>{d.name}</span>
              <span style={{ display: 'block', fontSize: '24px', color: 'var(--muted)', fontWeight: 600, marginTop: '8px' }}>
                {d.malayalamName}
              </span>
            </h1>

            <p className={styles.heroLede}>
              Connect with retail shops across {d.name}. Wholesalers and distributors in {d.towns.map((t) => t.name).join(', ')} use DukaaOn to capture live orders from retailers via www.dukaaon.in, get doorstep delivery support, and automate GST billing at 0% commission.
            </p>

            {/* GEO Direct-Answer Box */}
            <div className={styles.geoQuickBox} role="region" aria-label="District Summary">
              <div className={styles.geoQuickHeader}>
                <LightbulbIcon size={18} color="var(--secondary)" />
                <span>Wholesale Distribution in {d.name}</span>
              </div>
              <p className={styles.geoQuickText}>
                <strong>How DukaaOn works in {d.name}:</strong> Retailers across {d.name} (HQ: {d.headquarters}) browse wholesale catalogues 24/7 on the DukaaOn retailer app (www.dukaaon.in). When orders are confirmed, DukaaOn’s integrated delivery support assists in transporting products directly to retail shops while our Cloud ERP handles GST e-invoicing and inventory reservation.
              </p>
            </div>
          </div>
        </section>

        {/* Major Wholesale Towns & Geotags in this District */}
        <section className={styles.shell} style={{ margin: '56px auto' }}>
          <div style={{ textAlign: 'center', maxWidth: '720px', margin: '0 auto 36px' }}>
            <span className={styles.articleCategoryTag} style={{ marginBottom: '12px' }}>
              Market Directory
            </span>
            <h2 style={{ fontSize: '30px', marginBottom: '8px' }}>
              Major Wholesale Markets & Towns in {d.name}
            </h2>
            <p style={{ color: 'var(--muted)', fontSize: '16px' }}>
              Key commercial zones, PIN codes, and trade specializations.
            </p>
          </div>

          <div className={styles.cardsGrid}>
            {d.towns.map((t, idx) => (
              <div key={idx} className={styles.card}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                  <h3 className={styles.cardTitle} style={{ margin: 0 }}>{t.name}</h3>
                  <span className={styles.townChip} style={{ background: 'var(--soft-2)', fontWeight: 700, fontSize: '11px' }}>
                    PIN {t.pincode}
                  </span>
                </div>
                <div style={{ fontSize: '14px', color: 'var(--secondary)', fontWeight: 700, marginBottom: '8px' }}>
                  {t.malayalamName} • {t.marketName}
                </div>
                <p className={styles.cardText} style={{ marginBottom: '14px' }}>
                  {t.description}
                </p>
                <div style={{ fontSize: '12px', color: 'var(--muted)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <MapPinIcon size={14} color="var(--primary)" />
                  <span>{t.latitude}° N, {t.longitude}° E</span>
                </div>
                <div style={{ marginTop: '12px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {t.specialties.map((s, sIdx) => (
                    <span key={sIdx} className={styles.townChip}>
                      {s}
                    </span>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Retailer-Facing App Benefits for this District */}
        <section className={styles.shell}>
          <div className={styles.highlightBanner}>
            <div>
              <div className={styles.pill} style={{ background: 'rgba(255, 255, 255, 0.12)', color: '#fff', borderColor: 'rgba(255, 255, 255, 0.25)', marginBottom: '18px' }}>
                <span className={styles.pillBadge} style={{ background: 'var(--yellow)', color: '#111827' }}>Retailer Reach</span>
                {d.name} Commerce Network
              </div>
              <h2>Reach Kirana Stores & Supermarkets in {d.name}</h2>
              <p>
                Retailers across {d.name} are already using <strong>www.dukaaon.in</strong> to order stock directly. Partnering with DukaaOn lets you capture these orders instantly.
              </p>
              <ul className={styles.highlightFeatures}>
                <li className={styles.highlightFeatureItem}>
                  <div className={styles.highlightFeatureBadge}>
                    <UsersIcon size={16} color="var(--yellow)" />
                  </div>
                  <div>
                    <strong>{d.retailerDensity}</strong> discover your product catalogue by location and order 24/7.
                  </div>
                </li>
                <li className={styles.highlightFeatureItem}>
                  <div className={styles.highlightFeatureBadge}>
                    <TruckIcon size={16} color="var(--yellow)" />
                  </div>
                  <div>
                    <strong>Doorstep Retailer Delivery:</strong> {d.deliveryLogisticsSummary}
                  </div>
                </li>
                <li className={styles.highlightFeatureItem}>
                  <div className={styles.highlightFeatureBadge}>
                    <CurrencyRupeeIcon size={16} color="var(--yellow)" />
                  </div>
                  <div>
                    <strong>0% Commission:</strong> Direct B2B transactions with your own wholesale pricing and credit limits.
                  </div>
                </li>
              </ul>
            </div>

            <div className={styles.retailerAppCard}>
              <h3 style={{ color: '#ffb703', fontSize: '20px', margin: '0 0 14px' }}>
                Key Commodities in {d.name}
              </h3>
              <ul style={{ listStyle: 'none', padding: 0, margin: '0 0 20px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {d.primaryCommodities.map((c, cIdx) => (
                  <li key={cIdx} style={{ fontSize: '14px', color: '#fff', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#ffb703' }}></span>
                    <span>{c}</span>
                  </li>
                ))}
              </ul>
              <div>
                <Link
                  href="/signup"
                  className={styles.btnPrimary}
                  style={{ width: '100%', background: '#ffb703', color: '#111827', fontWeight: 700 }}
                >
                  Start Selling in {d.name} <ArrowRightIcon size={16} />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* FAQs */}
        <section className={`${styles.shell} ${styles.faqSection}`}>
          <div style={{ textAlign: 'center', maxWidth: '640px', margin: '0 auto 36px' }}>
            <h2 style={{ fontSize: '30px', marginBottom: '8px' }}>
              Frequently Asked Questions for {d.name} Wholesalers
            </h2>
            <p style={{ color: 'var(--muted)' }}>
              Operational guidance for distributors and stockists in {d.name}.
            </p>
          </div>
          <div className={styles.faqList}>
            {d.faq.map((item, idx) => (
              <details key={idx} className={styles.faqItem} open={idx === 0}>
                <summary className={styles.faqSummary}>{item.q}</summary>
                <div className={styles.faqBody}>{item.a}</div>
              </details>
            ))}
          </div>
        </section>

        {/* Other Kerala Districts */}
        <section className={styles.shell} style={{ margin: '56px auto' }}>
          <h3 style={{ fontSize: '20px', marginBottom: '16px' }}>Explore Neighboring Kerala Districts</h3>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
            {KERALA_DISTRICTS.filter((other) => other.slug !== d.slug).map((other) => (
              <Link
                key={other.slug}
                href={`/kerala/${other.slug}`}
                className={styles.btnOutline}
                style={{ fontSize: '13px', padding: '8px 16px', borderRadius: '10px' }}
              >
                {other.name} ({other.malayalamName})
              </Link>
            ))}
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}

