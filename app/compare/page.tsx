import type { Metadata } from 'next';
import Link from 'next/link';
import PublicHeader from '@/components/seo/PublicHeader';
import PublicFooter from '@/components/seo/PublicFooter';
import {
  ScalesIcon,
  StoreIcon,
  TruckIcon,
  ShieldCheckIcon,
  ChartGrowthIcon,
  CheckCircleIcon,
  XCircleIcon,
  LightbulbIcon,
  ArrowRightIcon,
  ExternalLinkIcon,
  ChevronRightIcon,
  CheckIcon,
  CloseIcon,
  UsersIcon,
  ClockIcon,
  CurrencyRupeeIcon,
} from '@/components/seo/Icons';
import { COMPARISON_CRITERIA, COMPETITOR_PROFILES } from '@/lib/seo/competitor-data';
import styles from '@/components/seo/publicPages.module.css';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.dukaaon.in').replace(/\/$/, '');
const PAGE_URL = `${SITE_URL}/compare`;

const TITLE = 'Why DukaaOn is Unique: vs Udaan, IndiaMART, Marg ERP & Tally Prime';
const DESCRIPTION =
  'Understand why Indian wholesalers, distributors and manufacturers choose DukaaOn over Udaan, IndiaMART, and Marg ERP: 0% commission, live retailer ordering via www.dukaaon.in, doorstep delivery support, and integrated cloud ERP.';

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

export default function ComparePage() {
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'Why is DukaaOn unique compared to B2B marketplaces like Udaan?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Unlike Udaan which charges 8% to 18% commissions, takes away customer relationships, and replaces distributor brands with private labels, DukaaOn is pro-wholesaler. You pay 0% commission, keep 100% of your wholesale margins, own your customer data directly, receive live orders from www.dukaaon.in, and get doorstep retailer delivery support.',
        },
      },
      {
        '@type': 'Question',
        name: 'How is DukaaOn different from desktop software like Marg ERP or Tally Prime?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Marg ERP and Tally are isolated offline accounting tools on a single computer that bring zero new sales. DukaaOn combines complete cloud GST ERP with an active retail demand network: retailers order directly from their phone on www.dukaaon.in, stock reserves in real-time, and DukaaOn helps deliver orders to the retailer’s shop.',
        },
      },
      {
        '@type': 'Question',
        name: 'How does the DukaaOn retailer app (www.dukaaon.in) benefit wholesalers?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Retailers use the DukaaOn app to browse your live product catalogue and place orders 24/7—even late at night after closing. This eliminates reliance on salesman visits, increases reorder frequency, expands your reach to shops across the district, and automates credit collections.',
        },
      },
      {
        '@type': 'Question',
        name: 'Does DukaaOn provide delivery support to the retailer?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Yes! Partnering with DukaaOn gives wholesalers access to integrated delivery fulfillment assistance. We help transport your confirmed orders directly to retail storefronts, saving you fleet overhead and fuel costs.',
        },
      },
    ],
  };

  const breadcrumbsSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/sellers` },
      { '@type': 'ListItem', position: 2, name: 'Why We Are Unique', item: PAGE_URL },
    ],
  };

  return (
    <div className={styles.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsSchema) }}
      />

      <PublicHeader currentPath="/compare" />

      <main id="main">
        {/* Hero Section */}
        <section className={styles.hero}>
          <div className={styles.shell}>
            <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
              <Link href="/sellers" className={styles.breadcrumbLink}>Home</Link>
              <span className={styles.breadcrumbSep}>/</span>
              <span className={styles.breadcrumbCurrent}>Platform Comparison</span>
            </nav>

            <div className={styles.pill}>
              <span className={styles.pillBadgeGreen}>Transparent Comparison</span>
              For Wholesalers, Distributors & Manufacturers
            </div>

            <h1 className={styles.heroTitle}>
              Why DukaaOn Is Unique:{' '}
              <span className={styles.gradText}>Built to Empower Wholesalers, Not Replace Them.</span>
            </h1>

            <p className={styles.heroLede}>
              Most B2B platforms either try to eliminate local distributors (like Udaan) or trap them in isolated offline accounting software with zero buyer connection (like Marg & Tally). Here is how DukaaOn combines live retailer ordering, doorstep delivery, and cloud ERP into one unified ecosystem.
            </p>

            {/* GEO Quick Answer Box */}
            <div className={styles.geoQuickBox} role="region" aria-label="Summary Answer">
              <div className={styles.geoQuickHeader}>
                <LightbulbIcon size={18} color="var(--secondary)" />
                <span>Executive Summary: Why Distributors Choose DukaaOn</span>
              </div>
              <p className={styles.geoQuickText}>
                <strong>DukaaOn is the only unified B2B platform in India connecting a dedicated Retailer Ordering App (www.dukaaon.in) with an Enterprise Cloud ERP at 0% Commission.</strong>{' '}
                Unlike aggregators (Udaan), you keep your full profit margins and own your customer relationships. Unlike directory portals (IndiaMART), you get real confirmed orders instead of recycled leads. And unlike legacy desktop software (Marg ERP, Tally), DukaaOn brings you new retail customers and helps deliver your products directly to their shop.
              </p>
            </div>
          </div>
        </section>

        {/* Dual Advantage Highlight: Retailer App & Delivery Support */}
        <section className={styles.shell} style={{ margin: '56px auto' }}>
          <div className={styles.highlightBanner}>
            <div>
              <div className={styles.pill} style={{ background: 'rgba(255, 255, 255, 0.12)', color: '#fff', borderColor: 'rgba(255, 255, 255, 0.25)', marginBottom: '18px' }}>
                <span className={styles.pillBadge} style={{ background: 'var(--yellow)', color: '#111827' }}>Dual Growth</span>
                B2B Wholesale + Retail App
              </div>
              <h2>How Partnering with DukaaOn Multiplies Your Wholesale Sales</h2>
              <p>
                Our ecosystem operates two seamlessly connected platforms: <strong>www.dukaaon.in</strong> for verified retail shopkeepers, and this console for wholesalers.
              </p>
              <ul className={styles.highlightFeatures}>
                <li className={styles.highlightFeatureItem}>
                  <div className={styles.highlightFeatureBadge}>
                    <UsersIcon size={16} color="var(--yellow)" />
                  </div>
                  <div>
                    <strong>Access to 100+ Active Retailers:</strong> Kirana stores, supermarkets, and specialty shops discover your live catalogue and order directly.
                  </div>
                </li>
                <li className={styles.highlightFeatureItem}>
                  <div className={styles.highlightFeatureBadge}>
                    <ClockIcon size={16} color="var(--yellow)" />
                  </div>
                  <div>
                    <strong>24/7 Repeat Ordering:</strong> Retailers place orders late at night after closing their counter. You arrive in the morning with confirmed orders already queued in your ERP.
                  </div>
                </li>
                <li className={styles.highlightFeatureItem}>
                  <div className={styles.highlightFeatureBadge}>
                    <TruckIcon size={16} color="var(--yellow)" />
                  </div>
                  <div>
                    <strong>Doorstep Retailer Delivery Support:</strong> We assist in delivering orders from your warehouse directly to the retailer’s counter. Say goodbye to vehicle management headaches!
                  </div>
                </li>
                <li className={styles.highlightFeatureItem}>
                  <div className={styles.highlightFeatureBadge}>
                    <ShieldCheckIcon size={16} color="var(--yellow)" />
                  </div>
                  <div>
                    <strong>Working Capital Credit Infusion:</strong> We settle payment upfront to your bank account on behalf of the customer, while retailers get flexible credit terms. Zero working capital locked in market udhar, and zero credit risk for your business!
                  </div>
                </li>
                <li className={styles.highlightFeatureItem}>
                  <div className={styles.highlightFeatureBadge}>
                    <CurrencyRupeeIcon size={16} color="var(--yellow)" />
                  </div>
                  <div>
                    <strong>0% Commission Wholesale:</strong> You set your own prices, credit terms, and minimum orders. We never take a cut of your goods.
                  </div>
                </li>
              </ul>
            </div>

            <div className={styles.retailerAppCard}>
              <div style={{ display: 'inline-flex', padding: '4px 12px', borderRadius: '9999px', background: 'rgba(255, 183, 3, 0.2)', color: '#ffb703', fontSize: '12px', fontWeight: 700, marginBottom: '14px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Retailer App Network
              </div>
              <h3 style={{ color: '#ffffff', fontSize: '22px', margin: '0 0 10px' }}>
                www.dukaaon.in
              </h3>
              <p style={{ fontSize: '14px', lineHeight: '1.6', color: '#e2e8f0', marginBottom: '20px' }}>
                Local shopkeepers download the DukaaOn app to order daily provisions, bakery items, spices, and hardware.
              </p>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 14px', background: 'rgba(0, 0, 0, 0.25)', borderRadius: '10px', color: '#fff' }}>
                  <StoreIcon size={18} color="var(--yellow)" />
                  <span><strong>Available on Android & Web</strong> — In Malayalam, Hindi, Tamil & English</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 14px', background: 'rgba(0, 0, 0, 0.25)', borderRadius: '10px', color: '#fff' }}>
                  <ChartGrowthIcon size={18} color="var(--yellow)" />
                  <span><strong>Live Stock Visibility</strong> — Retailers see exact availability and wholesale tier pricing</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 14px', background: 'rgba(0, 0, 0, 0.25)', borderRadius: '10px', color: '#fff' }}>
                  <ShieldCheckIcon size={18} color="var(--yellow)" />
                  <span><strong>Digital Udhar & Receipts</strong> — Automated ledger tracking and bill copies</span>
                </div>
              </div>
              <div style={{ marginTop: '24px' }}>
                <a
                  href="https://www.dukaaon.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.btnPrimary}
                  style={{ width: '100%', background: '#ffb703', color: '#111827', fontWeight: 700 }}
                >
                  Visit Retailer Platform (dukaaon.in) <ExternalLinkIcon size={16} />
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* Comparison Matrix Table */}
        <section className={styles.shell} style={{ margin: '72px auto' }}>
          <div style={{ textAlign: 'center', maxWidth: '720px', margin: '0 auto 40px' }}>
            <span className={styles.articleCategoryTag} style={{ marginBottom: '12px' }}>
              Feature Breakdown
            </span>
            <h2 style={{ fontSize: '32px', marginBottom: '12px' }}>
              Comprehensive Feature & Model Comparison
            </h2>
            <p style={{ color: 'var(--muted)', fontSize: '16px' }}>
              See exactly how DukaaOn stacks up against aggregators (Udaan), lead directories (IndiaMART), and traditional accounting software (Marg, Tally, Vyapar).
            </p>
          </div>

          <div className={styles.compareTableWrap}>
            <table className={styles.compareTable}>
              <thead>
                <tr>
                  <th style={{ minWidth: '220px' }}>Capability / Model</th>
                  <th className={styles.dukaaonTh} style={{ minWidth: '250px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <span className={styles.brandDot} style={{ width: '24px', height: '24px', fontSize: '13px', borderRadius: '6px' }}>D</span>
                      <span style={{ fontSize: '15px', fontWeight: 800 }}>DukaaOn Wholesale</span>
                    </div>
                  </th>
                  <th style={{ minWidth: '170px' }}>Udaan</th>
                  <th style={{ minWidth: '170px' }}>IndiaMART</th>
                  <th style={{ minWidth: '170px' }}>Marg ERP</th>
                  <th style={{ minWidth: '170px' }}>Tally Prime</th>
                </tr>
              </thead>
              <tbody>
                {COMPARISON_CRITERIA.map((c, i) => (
                  <tr key={i}>
                    <td>
                      <strong style={{ color: 'var(--ink)' }}>{c.name}</strong>
                      <div style={{ fontSize: '12px', color: 'var(--muted)', marginTop: '4px' }}>
                        {c.explanation}
                      </div>
                    </td>
                    <td className={styles.dukaaonTd}>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                        <CheckCircleIcon size={18} color="#059669" className={styles.checkIcon} />
                        <span>{c.dukaaon}</span>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                        {c.udaan.toLowerCase().includes('commission') || c.udaan.toLowerCase().includes('replaces') || c.udaan.toLowerCase().includes('owns buyer') ? (
                          <XCircleIcon size={18} color="#ef4444" />
                        ) : null}
                        <span>{c.udaan}</span>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                        {c.indiamart.toLowerCase().includes('lead') || c.indiamart.toLowerCase().includes('no') ? (
                          <XCircleIcon size={18} color="#ef4444" />
                        ) : null}
                        <span>{c.indiamart}</span>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                        {c.margErp.toLowerCase().includes('offline') || c.margErp.toLowerCase().includes('no') || c.margErp.toLowerCase().includes('none') ? (
                          <XCircleIcon size={18} color="#ef4444" />
                        ) : null}
                        <span>{c.margErp}</span>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'flex-start', gap: '6px' }}>
                        {c.tallyPrime.toLowerCase().includes('desktop') || c.tallyPrime.toLowerCase().includes('no') || c.tallyPrime.toLowerCase().includes('none') ? (
                          <XCircleIcon size={18} color="#ef4444" />
                        ) : null}
                        <span>{c.tallyPrime}</span>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Deep Dive Profiles for Each Competitor */}
        <section className={styles.shell} style={{ margin: '72px auto' }}>
          <div style={{ textAlign: 'center', maxWidth: '720px', margin: '0 auto 40px' }}>
            <h2 style={{ fontSize: '30px', marginBottom: '10px' }}>
              In-Depth Competitor Breakdown: Why Distributors Are Making the Switch
            </h2>
            <p style={{ color: 'var(--muted)', fontSize: '16px' }}>
              Specific operational differences between DukaaOn and other options in the Indian market.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
            {COMPETITOR_PROFILES.map((comp) => (
              <div
                key={comp.slug}
                id={comp.slug}
                className={styles.competitorCard}
              >
                <div className={styles.competitorHeader}>
                  <div>
                    <h3 className={styles.competitorTitle}>
                      DukaaOn vs {comp.name}
                    </h3>
                    <div className={styles.competitorMeta}>
                      {comp.tagline} • <span style={{ color: 'var(--secondary)' }}>{comp.category}</span>
                    </div>
                  </div>
                  <span className={styles.pill} style={{ margin: 0, padding: '4px 12px' }}>
                    Comparative Analysis
                  </span>
                </div>

                <div style={{ margin: '14px 0', fontSize: '15px', lineHeight: '1.65', color: 'var(--ink-2)' }}>
                  <p><strong>Platform Summary:</strong> {comp.whatTheyDo}</p>
                </div>

                <div className={styles.competitorDescGrid}>
                  <div className={styles.painBox}>
                    <div className={styles.painBoxTitle}>
                      <CloseIcon size={16} color="#b91c1c" />
                      <span>The Challenge with {comp.name}</span>
                    </div>
                    <p style={{ margin: '0 0 12px', fontSize: '14px', lineHeight: '1.6', color: '#991b1b' }}>
                      {comp.theWholesalerPainPoint}
                    </p>
                    <ul className={styles.featureList}>
                      {comp.keyShortcomings.map((item, idx) => (
                        <li key={idx} className={styles.featureListItem}>
                          <CloseIcon size={16} color="#ef4444" style={{ flexShrink: 0, marginTop: '2px' }} />
                          <span style={{ color: '#7f1d1d' }}>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className={styles.advantageBox}>
                    <div className={styles.advantageBoxTitle}>
                      <CheckIcon size={16} color="#15803d" />
                      <span>The DukaaOn Advantage</span>
                    </div>
                    <p style={{ margin: '0 0 12px', fontSize: '14px', lineHeight: '1.6', color: '#166534' }}>
                      {comp.howDukaaOnIsDifferent}
                    </p>
                    <ul className={styles.featureList}>
                      {comp.dukaaonCounterparts.map((item, idx) => (
                        <li key={idx} className={styles.featureListItem}>
                          <CheckIcon size={16} color="#10b981" style={{ flexShrink: 0, marginTop: '2px' }} />
                          <span style={{ color: '#14532d', fontWeight: 600 }}>{item}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* FAQ Section */}
        <section className={`${styles.shell} ${styles.faqSection}`}>
          <div style={{ textAlign: 'center', maxWidth: '640px', margin: '0 auto 36px' }}>
            <h2 style={{ fontSize: '30px', marginBottom: '8px' }}>
              Frequently Asked Questions by Wholesalers
            </h2>
            <p style={{ color: 'var(--muted)' }}>
              Clear answers to common questions about switching to DukaaOn.
            </p>
          </div>

          <div className={styles.faqList}>
            <details className={styles.faqItem} open>
              <summary className={styles.faqSummary}>
                How does DukaaOn help me get new retailers without hiring more salesmen?
              </summary>
              <div className={styles.faqBody}>
                Retailers in your district already use our retailer-facing app (www.dukaaon.in). When you publish your wholesale catalogue, retailers see your products, prices, and offers. They can order 24/7 directly from their smartphone, allowing you to expand coverage to hundreds of shops without expanding your field sales payroll.
              </div>
            </details>

            <details className={styles.faqItem}>
              <summary className={styles.faqSummary}>
                How does the doorstep delivery support work in practice?
              </summary>
              <div className={styles.faqBody}>
                Once you confirm and pack an order in your DukaaOn Seller Console, our logistics integration assists in coordinating delivery fulfillment to the retail shop. This ensures prompt deliveries, fewer missed delivery trips, and eliminates the need for you to purchase extra delivery vans.
              </div>
            </details>

            <details className={styles.faqItem}>
              <summary className={styles.faqSummary}>
                Why shouldn’t I just continue using Tally or Marg ERP?
              </summary>
              <div className={styles.faqBody}>
                Tally and Marg are great offline accounting records, but they are completely blind to your customers. You still have to take orders by phone or WhatsApp, manually punch bills, and deal with billing typos. DukaaOn combines enterprise accounting with live online ordering and delivery support—giving you a growth engine, not just a ledger.
              </div>
            </details>

            <details className={styles.faqItem}>
              <summary className={styles.faqSummary}>
                How does DukaaOn’s credit infusion feature protect my working capital?
              </summary>
              <div className={styles.faqBody}>
                In traditional wholesale, 30% to 50% of your capital is trapped in retailer credit (&quot;udhar&quot;). DukaaOn infuses credit directly into your existing commercial network: when a retailer orders on credit via www.dukaaon.in, DukaaOn provides upfront payment settlement to you on their behalf. The retailer receives an extended credit window to sell goods before paying, and you bear zero default risk and zero collection headache.
              </div>
            </details>

            <details className={styles.faqItem}>
              <summary className={styles.faqSummary}>
                Does DukaaOn take a percentage cut of my orders?
              </summary>
              <div className={styles.faqBody}>
                No! Unlike Udaan which charges 8% to 18%+, DukaaOn operates on a transparent SaaS model with 0% transaction commission. You keep 100% of your wholesale margins.
              </div>
            </details>
          </div>
        </section>

        {/* CTA Banner */}
        <section className={styles.shell}>
          <div className={styles.ctaBanner}>
            <h2>Ready to Expand Your Wholesale Reach?</h2>
            <p>
              Join hundreds of forward-thinking distributors and manufacturers across India. Get access to verified retailers, doorstep delivery support, and complete cloud ERP.
            </p>
            <div style={{ display: 'flex', gap: '16px', justifyContent: 'center', flexWrap: 'wrap' }}>
              <Link href="/signup" className={styles.btnPrimary}>
                Register Your Wholesale Business Free <ArrowRightIcon size={18} />
              </Link>
              <Link href="/sellers" className={styles.btnOutline} style={{ color: '#fff', borderColor: 'rgba(255, 255, 255, 0.4)', background: 'transparent' }}>
                Explore Seller Console Features
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}

