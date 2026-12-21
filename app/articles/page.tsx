import type { Metadata } from 'next';
import Link from 'next/link';
import PublicHeader from '@/components/seo/PublicHeader';
import PublicFooter from '@/components/seo/PublicFooter';
import {
  ClockIcon,
  ArrowRightIcon,
  ChevronRightIcon,
  BookOpenIcon,
  StoreIcon,
  TruckIcon,
  UsersIcon,
} from '@/components/seo/Icons';
import { PILLAR_ARTICLES } from '@/lib/seo/articles-data';
import styles from '@/components/seo/publicPages.module.css';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.dukaaon.in').replace(/\/$/, '');
const PAGE_URL = `${SITE_URL}/articles`;

const TITLE = 'B2B Wholesale, Distribution & ERP Guides | DukaaOn';
const DESCRIPTION =
  'Practical guides for Indian wholesalers, distributors, and manufacturers: software comparisons (Udaan vs Marg vs DukaaOn), Kerala distribution, GST automation, and Direct-to-Retail strategies.';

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

export default function ArticlesHubPage() {
  const itemListSchema = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'DukaaOn Wholesale & Distribution Knowledge Hub',
    description: DESCRIPTION,
    itemListElement: PILLAR_ARTICLES.map((article, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      url: `${SITE_URL}/articles/${article.slug}`,
      name: article.title,
    })),
  };

  const breadcrumbsSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/sellers` },
      { '@type': 'ListItem', position: 2, name: 'Articles & Guides', item: PAGE_URL },
    ],
  };

  return (
    <div className={styles.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListSchema) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsSchema) }}
      />

      <PublicHeader currentPath="/articles" />

      <main id="main">
        {/* Hero */}
        <section className={styles.hero}>
          <div className={styles.shell}>
            <nav className={styles.breadcrumbs} aria-label="Breadcrumb">
              <Link href="/sellers" className={styles.breadcrumbLink}>Home</Link>
              <span className={styles.breadcrumbSep}>/</span>
              <span className={styles.breadcrumbCurrent}>Articles & Guides</span>
            </nav>

            <div className={styles.pill}>
              <span className={styles.pillBadgeNavy}>Research & Strategy</span>
              B2B Wholesale & Supply Chain Operations
            </div>

            <h1 className={styles.heroTitle}>
              B2B Wholesale & Distribution Guides:{' '}
              <span className={styles.gradText}>Scale Your Business Smarter.</span>
            </h1>

            <p className={styles.heroLede}>
              Actionable, in-depth articles written for Indian wholesalers, distributors, super stockists, and manufacturers. Learn how modern supply chains run on connected cloud ERP and direct retailer networks.
            </p>
          </div>
        </section>

        {/* Articles List */}
        <section className={styles.shell} style={{ margin: '56px auto' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
            {PILLAR_ARTICLES.map((article) => (
              <article key={article.slug} className={styles.articleCard}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '14px', marginBottom: '14px', flexWrap: 'wrap' }}>
                  <span className={styles.articleCategoryTag}>
                    {article.category}
                  </span>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '13px', color: 'var(--muted)' }}>
                    <ClockIcon size={14} color="var(--muted)" />
                    <span>{article.readingTimeMinutes} min read</span>
                  </div>
                  <span style={{ fontSize: '13px', color: 'var(--muted)' }}>
                    • Updated {new Date(article.dateModified).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </span>
                </div>

                <h2 style={{ fontSize: '24px', marginBottom: '12px' }}>
                  <Link
                    href={`/articles/${article.slug}`}
                    style={{ color: 'var(--ink)', textDecoration: 'none', transition: 'color 0.15s' }}
                  >
                    {article.title}
                  </Link>
                </h2>

                <p style={{ color: 'var(--muted)', fontSize: '15px', lineHeight: '1.65', marginBottom: '20px' }}>
                  {article.excerpt}
                </p>

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '16px', marginTop: 'auto', paddingTop: '16px', borderTop: '1px solid var(--line)' }}>
                  <Link
                    href={`/articles/${article.slug}`}
                    className={styles.btnOutline}
                    style={{ fontSize: '13px', padding: '8px 18px', fontWeight: 700, color: 'var(--secondary)' }}
                  >
                    Read Full Guide <ArrowRightIcon size={15} />
                  </Link>

                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    {article.tags.map((tag, tIdx) => (
                      <span key={tIdx} className={styles.townChip}>
                        #{tag}
                      </span>
                    ))}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Retailer App + Delivery CTA */}
        <section className={styles.shell}>
          <div className={styles.highlightBanner}>
            <div>
              <div className={styles.pill} style={{ background: 'rgba(255, 255, 255, 0.12)', color: '#fff', borderColor: 'rgba(255, 255, 255, 0.25)', marginBottom: '18px' }}>
                <span className={styles.pillBadge} style={{ background: 'var(--yellow)', color: '#111827' }}>Growth Network</span>
                Partner with DukaaOn
              </div>
              <h2>Ready to Put These Strategies to Work?</h2>
              <p>
                Get access to verified retailers ordering on <strong>www.dukaaon.in</strong>, streamline your warehouse with our Cloud ERP, and let us help deliver your products directly to retailer doorsteps.
              </p>
            </div>
            <div style={{ textAlign: 'center' }}>
              <Link href="/signup" className={styles.btnPrimary} style={{ background: '#ffb703', color: '#111827', padding: '14px 28px', fontSize: '16px', fontWeight: 700 }}>
                Claim Free Wholesaler Account <ArrowRightIcon size={18} />
              </Link>
            </div>
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}

