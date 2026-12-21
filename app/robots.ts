/**
 * robots.txt — generated at /robots.txt
 *
 * This deployment is primarily an authenticated seller console, with one public
 * marketing page (/sellers). The default must therefore be "keep crawlers out of
 * the app" while explicitly allowing the pages meant to rank.
 *
 * Why disallowing matters beyond privacy: letting a crawler wander /dashboard,
 * /erp/* and friends produces thousands of thin, auth-gated URLs that all render the
 * same shell. That dilutes crawl budget and can drag down the ranking of the one
 * page we actually want indexed.
 *
 * Note this is a crawl directive, not an access control. It is not a substitute for
 * authentication on those routes.
 */

import type { MetadataRoute } from 'next';

const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL || 'https://www.dukaaon.in').replace(/\/$/, '');

/** Authenticated or machine-only areas that should never appear in search results. */
const DISALLOWED = [
  '/api/',
  '/oi-api/',
  '/dashboard',
  '/erp/',
  '/admin',
  '/wholesaler',
  '/orders',
  '/products',
  '/inventory',
  '/customers',
  '/crm',
  '/finance',
  '/hr',
  '/reports',
  '/analytics',
  '/settings',
  '/profile',
  '/pos',
  '/procurement',
  '/manufacturing',
  '/sales',
  '/deliveries',
  '/documents',
  '/notifications',
  '/subscriptions',
  '/ca-portal',
  '/tax',
  '/pricing',
  '/migration',
  '/monitoring',
  '/assistant',
  '/ai',
  '/examples',
  '/offline',
  '/login',
  '/signup',
];

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/sellers',
          '/sellers/',
          '/compare',
          '/kerala',
          '/kerala/',
          '/articles',
          '/articles/',
          '/privacy-policy',
          '/terms-of-service',
          '/about',
          '/help',
        ],
        disallow: DISALLOWED,
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
