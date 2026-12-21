import type { Metadata } from 'next';
import Link from 'next/link';
import PublicHeader from '@/components/seo/PublicHeader';
import PublicFooter from '@/components/seo/PublicFooter';
import {
  MapPinIcon,
  TruckIcon,
  StoreIcon,
  PackageIcon,
  BuildingOfficeIcon,
  LightbulbIcon,
  ArrowRightIcon,
  CheckIcon,
  UsersIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
  CurrencyRupeeIcon,
} from '@/components/seo/Icons';
import { KERALA_DISTRICTS } from '@/lib/seo/kerala-districts';
import styles from '@/components/seo/publicPages.module.css';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.dukaaon.in').replace(/\/$/, '');
const PAGE_URL = `${SITE_URL}/kerala`;

const TITLE = 'Kerala B2B Wholesale & Distributor Hub: All 14 Districts | DukaaOn';
const DESCRIPTION =
  'Connect with retail shops across all 14 Kerala districts. DukaaOn connects wholesalers in Mattancherry, Valiyangadi, Chalai & Kuruppam Road with retailers via www.dukaaon.in with doorstep delivery support and 0% commission.';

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
  other: {
    'geo.region': 'IN-KL',
    'geo.placename': 'Kerala, India',
    'geo.position': '10.8505;76.2711',
    ICBM: '10.8505, 76.2711',
  },
};

export default function KeralaHubPage() {
  const schemaLd = {
    '@context': 'https://schema.org',
    '@type': 'WholesaleStore',
    name: 'DukaaOn Kerala Wholesale & B2B Distribution Platform',
    description: DESCRIPTION,
    url: PAGE_URL,
    address: {
      '@type': 'PostalAddress',
      addressRegion: 'Kerala',
      addressCountry: 'IN',
    },
    geo: {
      '@type': 'GeoCoordinates',
      latitude: 10.8505,
      longitude: 76.2711,
    },
    areaServed: KERALA_DISTRICTS.map((d) => ({
      '@type': 'AdministrativeArea',
      name: `${d.name}, Kerala`,
    })),
  };

  const breadcrumbsSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/sellers` },
      { '@type': 'ListItem', position: 2, name: 'Kerala Wholesale Network', item: PAGE_URL },
    ],
  };

  return (
    <div className={styles.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(schemaLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsSchema) }}
      />

      <PublicHeader currentPath="/kerala" />

      <main id="main">
        {/* Hero */}
        <section className={styles.hero}>
          <div className={styles.shell}>
            <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
              <Link href="/sellers" className={styles.breadcrumbLink}>Home</Link>
              <span className={styles.breadcrumbSep}>/</span>
              <span className={styles.breadcrumbCurrent}>Kerala Wholesale Hub</span>
            </nav>

            <div className={styles.pill}>
              <span className={styles.pillBadgeGreen}>കേരളം മുഴുവൻ</span>
              Hyperlocal B2B Wholesale Distribution Network
            </div>

            <h1 className={styles.heroTitle}>
              Kerala B2B Wholesale & Distributor Network:{' '}
              <span className={styles.gradText}>Reach More Retailers Across All 14 Districts.</span>
            </h1>

            <p className={styles.heroLede}>
              From historic wholesale streets like Mattancherry, Valiyangadi, and Chalai to modern highway logistics corridors, DukaaOn connects Kerala stockists directly with retail shops via the DukaaOn app (www.dukaaon.in) with doorstep delivery support and 0% commission.
            </p>

            {/* GEO Quick Answer Box */}
            <div className={styles.geoQuickBox} role="region" aria-label="Summary Answer">
              <div className={styles.geoQuickHeader}>
                <LightbulbIcon size={18} color="var(--secondary)" />
                <span>Kerala Distribution Ecosystem at a Glance</span>
              </div>
              <p className={styles.geoQuickText}>
                <strong>DukaaOn is Kerala’s leading connected wholesale platform and cloud ERP.</strong>{' '}
                Retailers across all 14 districts order 24/7 on the DukaaOn app (www.dukaaon.in), allowing FMCG, spice, food grain, hardware, and bakery distributors to expand retail reach without hiring dozens of extra salesmen. DukaaOn assists with doorstep retailer delivery fulfillment, automated Malayalam/English GST billing, and real-time stock management.
              </p>
            </div>
          </div>
        </section>

        {/* The 4 Iconic Trade Corridors */}
        <section className={styles.shell} style={{ margin: '56px auto' }}>
          <div style={{ textAlign: 'center', maxWidth: '720px', margin: '0 auto 36px' }}>
            <span className={styles.articleCategoryTag} style={{ marginBottom: '12px' }}>
              Regional Commercial Hubs
            </span>
            <h2 style={{ fontSize: '30px', marginBottom: '8px' }}>
              Kerala’s Historic & Modern Commercial Corridors
            </h2>
            <p style={{ color: 'var(--muted)', fontSize: '16px' }}>
              Powering distribution across the state’s key wholesale nerve centers.
            </p>
          </div>

          <div className={styles.cardsGrid}>
            <div className={styles.card}>
              <div className={`${styles.cardIconBox} ${styles.iconBoxOrange}`}>
                <StoreIcon size={26} color="var(--primary)" />
              </div>
              <h3 className={styles.cardTitle}>Mattancherry & Broadway (Kochi)</h3>
              <p className={styles.cardText}>
                The historic cradle of Kerala commerce. Wholesalers in Mattancherry and Broadway supply pulses, edible oils, spices, and textiles to retailers across Central Kerala and high ranges.
              </p>
              <div style={{ marginTop: 'auto', paddingTop: '16px' }}>
                <Link href="/kerala/ernakulam" style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  Explore Ernakulam Wholesale Hub <ArrowRightIcon size={16} />
                </Link>
              </div>
            </div>

            <div className={styles.card}>
              <div className={`${styles.cardIconBox} ${styles.iconBoxBlue}`}>
                <PackageIcon size={26} color="var(--secondary)" />
              </div>
              <h3 className={styles.cardTitle}>Valiyangadi & SM Street (Calicut)</h3>
              <p className={styles.cardText}>
                The 600-year-old trade artery of North Malabar. Stockists in Big Bazaar distribute grains, Malabar spices, bakery ingredients, and confectionery supplies to retailers in 5 northern districts.
              </p>
              <div style={{ marginTop: 'auto', paddingTop: '16px' }}>
                <Link href="/kerala/kozhikode" style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  Explore Kozhikode Wholesale Hub <ArrowRightIcon size={16} />
                </Link>
              </div>
            </div>

            <div className={styles.card}>
              <div className={`${styles.cardIconBox} ${styles.iconBoxGreen}`}>
                <BuildingOfficeIcon size={26} color="var(--emerald)" />
              </div>
              <h3 className={styles.cardTitle}>Chalai Bazaar (Trivandrum)</h3>
              <p className={styles.cardText}>
                Kerala’s premier multi-commodity wholesale street spanning 2 kilometers. Supplying provisions, household goods, utensils, and agro-supplies to retailers across South Kerala and border mandis.
              </p>
              <div style={{ marginTop: 'auto', paddingTop: '16px' }}>
                <Link href="/kerala/thiruvananthapuram" style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  Explore Trivandrum Wholesale Hub <ArrowRightIcon size={16} />
                </Link>
              </div>
            </div>

            <div className={styles.card}>
              <div className={`${styles.cardIconBox} ${styles.iconBoxYellow}`}>
                <TruckIcon size={26} color="#d97706" />
              </div>
              <h3 className={styles.cardTitle}>Kuruppam Road & Kunnamkulam (Thrissur)</h3>
              <p className={styles.cardText}>
                Central Kerala’s packaging, printing, stationery, and umbrella manufacturing hub. Supplying educational, retail, and commercial goods across the state.
              </p>
              <div style={{ marginTop: 'auto', paddingTop: '16px' }}>
                <Link href="/kerala/thrissur" style={{ color: 'var(--primary)', fontWeight: 700, textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                  Explore Thrissur Wholesale Hub <ArrowRightIcon size={16} />
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* Retailer App + Delivery Support for Kerala */}
        <section className={styles.shell}>
          <div className={styles.highlightBanner}>
            <div>
              <div className={styles.pill} style={{ background: 'rgba(255, 255, 255, 0.12)', color: '#fff', borderColor: 'rgba(255, 255, 255, 0.25)', marginBottom: '18px' }}>
                <span className={styles.pillBadge} style={{ background: 'var(--yellow)', color: '#111827' }}>Logistics Support</span>
                Doorstep Delivery Across Kerala
              </div>
              <h2>We Help Deliver Your Goods to Retailers in Every Town</h2>
              <p>
                Kerala’s dense geography requires frequent, reliable town-to-town delivery runs. DukaaOn combines online retailer ordering with delivery fulfillment assistance.
              </p>
              <ul className={styles.highlightFeatures}>
                <li className={styles.highlightFeatureItem}>
                  <div className={styles.highlightFeatureBadge}>
                    <StoreIcon size={16} color="var(--yellow)" />
                  </div>
                  <div>
                    <strong>Retailers Order on www.dukaaon.in:</strong> Store owners browse your catalogue in Malayalam or English and order 24/7.
                  </div>
                </li>
                <li className={styles.highlightFeatureItem}>
                  <div className={styles.highlightFeatureBadge}>
                    <TruckIcon size={16} color="var(--yellow)" />
                  </div>
                  <div>
                    <strong>Delivery Logistics Assistance:</strong> DukaaOn helps transport orders from your godown to the retailer’s shop in Mattancherry, Chalai, Valiyangadi, or rural towns.
                  </div>
                </li>
                <li className={styles.highlightFeatureItem}>
                  <div className={styles.highlightFeatureBadge}>
                    <CurrencyRupeeIcon size={16} color="var(--yellow)" />
                  </div>
                  <div>
                    <strong>0% Commission:</strong> No middlemen margins. You maintain your full wholesale margin.
                  </div>
                </li>
              </ul>
            </div>

            <div className={styles.retailerAppCard} style={{ textAlign: 'center' }}>
              <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: '56px', height: '56px', borderRadius: '16px', background: 'rgba(255, 183, 3, 0.2)', color: '#ffb703', marginBottom: '16px' }}>
                <MapPinIcon size={28} color="var(--yellow)" />
              </div>
              <h3 style={{ color: '#fff', fontSize: '22px', marginBottom: '8px' }}>
                All 14 Kerala Districts
              </h3>
              <p style={{ color: '#cbd5e1', fontSize: '14px', marginBottom: '20px', lineHeight: '1.6' }}>
                Select your district below to see wholesale hubs, PIN codes, route corridors, and local retailer ordering options.
              </p>
              <a href="#districts" className={styles.btnPrimary} style={{ width: '100%', background: '#ffb703', color: '#111827', fontWeight: 700 }}>
                Browse All 14 Districts ↓
              </a>
            </div>
          </div>
        </section>

        {/* All 14 Districts Directory */}
        <section id="districts" className={styles.shell} style={{ margin: '72px auto' }}>
          <div style={{ textAlign: 'center', maxWidth: '640px', margin: '0 auto 40px' }}>
            <h2 style={{ fontSize: '30px', marginBottom: '8px' }}>
              Browse Kerala Wholesale Hubs by District
            </h2>
            <p style={{ color: 'var(--muted)', fontSize: '16px' }}>
              Explore wholesale trading hubs, towns, coordinates, and local retailer ordering options across Kerala.
            </p>
          </div>

          <div className={styles.districtGrid}>
            {KERALA_DISTRICTS.map((d) => (
              <Link key={d.slug} href={`/kerala/${d.slug}`} className={styles.districtCard}>
                <div className={styles.districtHeader}>
                  <div>
                    <span className={styles.districtName}>{d.name}</span>
                    <div className={styles.districtMalayalam}>{d.malayalamName}</div>
                  </div>
                  <span className={styles.townChip} style={{ background: 'rgba(0, 78, 137, 0.08)', color: 'var(--secondary)', fontWeight: 700 }}>
                    {d.region}
                  </span>
                </div>

                <div className={styles.deliveryRouteBadge}>
                  <span className={styles.routeDot}></span>
                  <span>{d.majorTradeHubs[0]} Hub</span>
                </div>

                <p style={{ fontSize: '13px', color: 'var(--muted)', margin: '4px 0 10px', lineHeight: '1.5' }}>
                  <strong>HQ:</strong> {d.headquarters} • <strong>Trade Corridor:</strong> {d.majorTradeHubs[0]}
                </p>

                <div className={styles.townChipRow}>
                  {d.towns.map((t, idx) => (
                    <span key={idx} className={styles.townChip}>
                      {t.name}
                    </span>
                  ))}
                </div>

                <div className={styles.districtMeta}>
                  <strong>Commodities:</strong> {d.primaryCommodities.slice(0, 3).join(', ')}
                </div>
              </Link>
            ))}
          </div>
        </section>

        {/* CTA */}
        <section className={styles.shell}>
          <div className={styles.ctaBanner}>
            <h2>Expand Your Wholesale Sales in Kerala</h2>
            <p>
              Join Kerala’s fastest-growing B2B wholesale network. Connect with retailers on www.dukaaon.in, get delivery assistance, and run your business on a free Cloud ERP.
            </p>
            <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <Link href="/signup" className={styles.btnPrimary}>
                Register Your Business Free <ArrowRightIcon size={18} />
              </Link>
              <Link href="/sellers" className={styles.btnOutline} style={{ color: '#fff', borderColor: 'rgba(255, 255, 255, 0.4)', background: 'transparent' }}>
                Learn More About DukaaOn
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}

