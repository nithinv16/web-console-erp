/**
 * sitemap.xml — generated at /sitemap.xml
 *
 * Only genuinely public, indexable pages belong here.
 * Includes:
 * - Seller Acquisition Landing (/sellers)
 * - Competitor Comparison & Value Proposition (/compare)
 * - Kerala Wholesale Hub & All 14 Districts (/kerala, /kerala/[district])
 * - Thought Leadership & Pillar Articles (/articles, /articles/[slug])
 * - Indian Languages Directory & Localized Hubs (/sellers/languages, /sellers/[lang])
 * - Public Legal & Informational Pages
 */

import type { MetadataRoute } from 'next';
import { KERALA_DISTRICTS } from '@/lib/seo/kerala-districts';
import { PILLAR_ARTICLES } from '@/lib/seo/articles-data';
import { INDIAN_LANGUAGES_CONTENT } from '@/lib/seo/languages-data';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.dukaaon.in').replace(/\/$/, '');

export default function sitemap(): MetadataRoute.Sitemap {
  const lastModified = new Date();

  // 1. Core Public Marketing Pages
  const corePages: MetadataRoute.Sitemap = [
    {
      url: `${SITE_URL}/sellers`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 1.0,
    },
    {
      url: `${SITE_URL}/compare`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.95,
    },
    {
      url: `${SITE_URL}/kerala`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.95,
    },
    {
      url: `${SITE_URL}/articles`,
      lastModified,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/sellers/languages`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.85,
    },
    {
      url: `${SITE_URL}/about`,
      lastModified,
      changeFrequency: 'monthly',
      priority: 0.5,
    },
    {
      url: `${SITE_URL}/privacy-policy`,
      lastModified,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
    {
      url: `${SITE_URL}/terms-of-service`,
      lastModified,
      changeFrequency: 'yearly',
      priority: 0.3,
    },
  ];

  // 2. All 14 Kerala Geotagged District Pages
  const keralaDistrictPages: MetadataRoute.Sitemap = KERALA_DISTRICTS.map((district) => ({
    url: `${SITE_URL}/kerala/${district.slug}`,
    lastModified,
    changeFrequency: 'weekly',
    priority: 0.9,
  }));

  // 3. Pillar SEO & GEO Articles
  const articlePages: MetadataRoute.Sitemap = PILLAR_ARTICLES.map((article) => ({
    url: `${SITE_URL}/articles/${article.slug}`,
    lastModified: new Date(article.dateModified),
    changeFrequency: 'monthly',
    priority: 0.85,
  }));

  // 4. Regional Indian Languages Seller Pages
  const languagePages: MetadataRoute.Sitemap = Object.keys(INDIAN_LANGUAGES_CONTENT).map((lang) => ({
    url: `${SITE_URL}/sellers/${lang}`,
    lastModified,
    changeFrequency: 'weekly',
    priority: 0.85,
  }));

  return [
    ...corePages,
    ...keralaDistrictPages,
    ...articlePages,
    ...languagePages,
  ];
}
