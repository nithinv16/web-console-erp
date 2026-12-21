import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import Link from 'next/link';
import PublicHeader from '@/components/seo/PublicHeader';
import PublicFooter from '@/components/seo/PublicFooter';
import {
  LightbulbIcon,
  ClockIcon,
  ArrowRightIcon,
  CheckIcon,
  StoreIcon,
  TruckIcon,
  DocumentTextIcon,
  UsersIcon,
  ChevronRightIcon,
} from '@/components/seo/Icons';
import { PILLAR_ARTICLES, getArticleBySlug } from '@/lib/seo/articles-data';
import styles from '@/components/seo/publicPages.module.css';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.dukaaon.in').replace(/\/$/, '');

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const article = getArticleBySlug(slug);
  if (!article) return {};

  const pageUrl = `${SITE_URL}/articles/${article.slug}`;

  return {
    title: article.metaTitle,
    description: article.metaDescription,
    alternates: { canonical: pageUrl },
    openGraph: {
      title: article.metaTitle,
      description: article.metaDescription,
      url: pageUrl,
      type: 'article',
      publishedTime: article.datePublished,
      modifiedTime: article.dateModified,
      authors: [article.author],
    },
  };
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = getArticleBySlug(slug);

  if (!article) {
    notFound();
  }

  const pageUrl = `${SITE_URL}/articles/${article.slug}`;

  const articleLd = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: article.title,
    description: article.metaDescription,
    url: pageUrl,
    datePublished: article.datePublished,
    dateModified: article.dateModified,
    author: {
      '@type': 'Organization',
      name: article.author,
      url: `${SITE_URL}/sellers`,
    },
    publisher: {
      '@type': 'Organization',
      name: 'DukaaOn',
      url: SITE_URL,
      logo: {
        '@type': 'ImageObject',
        url: `${SITE_URL}/icons/icon.svg`,
      },
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': pageUrl,
    },
  };

  const faqLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: article.faq.map((item) => ({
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
      { '@type': 'ListItem', position: 2, name: 'Articles', item: `${SITE_URL}/articles` },
      { '@type': 'ListItem', position: 3, name: article.title, item: pageUrl },
    ],
  };

  return (
    <div className={styles.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(articleLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbsLd) }}
      />

      <PublicHeader currentPath="/articles" />

      <main id="main">
        <article className={styles.shell} style={{ paddingBottom: '72px' }}>
          {/* Header */}
          <header className={styles.articleHeader}>
            <nav className={styles.breadcrumbs} aria-label="Breadcrumb" style={{ padding: 0, marginBottom: '16px' }}>
              <Link href="/sellers" className={styles.breadcrumbLink}>Home</Link>
              <span className={styles.breadcrumbSep}>/</span>
              <Link href="/articles" className={styles.breadcrumbLink}>Articles</Link>
              <span className={styles.breadcrumbSep}>/</span>
              <span className={styles.breadcrumbCurrent}>{article.category}</span>
            </nav>

            <span className={styles.articleCategoryTag} style={{ marginBottom: '16px' }}>
              {article.category}
            </span>

            <h1 style={{ fontSize: 'clamp(2rem, 3.8vw, 2.9rem)', lineHeight: '1.22', margin: '14px 0 16px', color: 'var(--ink)' }}>
              {article.title}
            </h1>

            <div className={styles.articleMetaRow}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span className={styles.brandDot} style={{ width: '26px', height: '26px', fontSize: '13px', borderRadius: '7px' }}>D</span>
                <strong>{article.author}</strong>
              </div>
              <span>•</span>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                <ClockIcon size={15} color="var(--muted)" />
                <span>{article.readingTimeMinutes} min read</span>
              </div>
              <span>•</span>
              <span>
                Updated{' '}
                {new Date(article.dateModified).toLocaleDateString('en-IN', {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </span>
            </div>
          </header>

          {/* GEO Quick Answer Callout */}
          <div className={styles.geoQuickBox} role="region" aria-label="Article Summary">
            <div className={styles.geoQuickHeader}>
              <LightbulbIcon size={18} color="var(--secondary)" />
              <span>Key Takeaway & Executive Summary</span>
            </div>
            <p className={styles.geoQuickText}>
              {article.geoQuickAnswer}
            </p>
          </div>

          {/* Article Body */}
          <div className={styles.articleContent}>
            {article.sections.map((section, sIdx) => (
              <section key={sIdx} style={{ marginBottom: '36px' }}>
                <h2>{section.heading}</h2>
                {section.subheading && <h3>{section.subheading}</h3>}

                {section.paragraphs.map((p, pIdx) => (
                  <p key={pIdx}>{p}</p>
                ))}

                {section.bulletPoints && (
                  <ul style={{ paddingLeft: '20px', margin: '16px 0', lineHeight: '1.7' }}>
                    {section.bulletPoints.map((b, bIdx) => (
                      <li key={bIdx} style={{ marginBottom: '8px' }}>{b}</li>
                    ))}
                  </ul>
                )}

                {section.tableData && (
                  <div className={styles.compareTableWrap}>
                    <table className={styles.compareTable}>
                      <thead>
                        <tr>
                          {section.tableData.headers.map((h, hIdx) => (
                            <th
                              key={hIdx}
                              className={hIdx === section.tableData!.headers.length - 1 ? styles.dukaaonTh : undefined}
                            >
                              {h}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {section.tableData.rows.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                className={cIdx === row.length - 1 ? styles.dukaaonTd : undefined}
                              >
                                {cIdx === row.length - 1 ? (
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <CheckIcon size={16} color="#10b981" />
                                    <span>{cell}</span>
                                  </div>
                                ) : (
                                  cell
                                )}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            ))}

            {/* Retailer App & Delivery Support Box in Article */}
            <div className={styles.advantageBox} style={{ margin: '48px 0', padding: '32px' }}>
              <div className={styles.advantageBoxTitle} style={{ fontSize: '15px', marginBottom: '12px' }}>
                <StoreIcon size={20} color="#15803d" />
                <span>The DukaaOn Retailer App (www.dukaaon.in) & Delivery Advantage</span>
              </div>
              <p style={{ fontSize: '15px', color: '#166534', lineHeight: '1.7', margin: '0 0 18px' }}>
                Through our verified retailer app (<strong>www.dukaaon.in</strong>), neighborhood kiranas and retail shops discover your catalogue and place orders 24/7. When an order is confirmed, DukaaOn’s delivery support helps transport your goods directly to the retailer’s shop while our cloud ERP handles automated GST e-Invoicing.
              </p>
              <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
                <Link href="/signup" className={styles.btnPrimary} style={{ fontSize: '14px', padding: '10px 22px' }}>
                  Register Your Wholesale Business Free <ArrowRightIcon size={16} />
                </Link>
                <a
                  href="https://www.dukaaon.in"
                  target="_blank"
                  rel="noopener noreferrer"
                  className={styles.btnOutline}
                  style={{ fontSize: '14px', padding: '10px 20px', background: '#fff' }}
                >
                  Visit Retailer Platform (dukaaon.in) ↗
                </a>
              </div>
            </div>

            {/* FAQs */}
            <div className={styles.faqSection} style={{ marginTop: '48px' }}>
              <h2 style={{ fontSize: '26px', marginBottom: '20px' }}>Frequently Asked Questions</h2>
              <div className={styles.faqList}>
                {article.faq.map((item, idx) => (
                  <details key={idx} className={styles.faqItem} open={idx === 0}>
                    <summary className={styles.faqSummary}>{item.q}</summary>
                    <div className={styles.faqBody}>{item.a}</div>
                  </details>
                ))}
              </div>
            </div>

            {/* Tags */}
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '40px', paddingTop: '20px', borderTop: '1px solid var(--line)' }}>
              {article.tags.map((t, idx) => (
                <span key={idx} className={styles.townChip}>
                  #{t}
                </span>
              ))}
            </div>
          </div>
        </article>

        {/* More Articles */}
        <section className={styles.shell} style={{ margin: '48px auto' }}>
          <h3 style={{ fontSize: '22px', marginBottom: '20px' }}>More Guides for Indian Wholesalers</h3>
          <div className={styles.cardsGrid}>
            {PILLAR_ARTICLES.filter((a) => a.slug !== article.slug).slice(0, 3).map((other) => (
              <div key={other.slug} className={styles.card}>
                <span className={styles.articleCategoryTag} style={{ marginBottom: '10px' }}>
                  {other.category}
                </span>
                <h4 style={{ fontSize: '18px', margin: '0 0 8px 0' }}>
                  <Link href={`/articles/${other.slug}`} style={{ color: 'var(--ink)', textDecoration: 'none' }}>
                    {other.title}
                  </Link>
                </h4>
                <p style={{ fontSize: '13px', color: 'var(--muted)', margin: '0 0 14px 0', lineHeight: '1.5' }}>
                  {other.excerpt.slice(0, 120)}...
                </p>
                <Link href={`/articles/${other.slug}`} style={{ color: 'var(--primary)', fontWeight: 700, fontSize: '13px', textDecoration: 'none', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                  Read Article <ArrowRightIcon size={14} />
                </Link>
              </div>
            ))}
          </div>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}

