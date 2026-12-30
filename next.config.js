const createNextIntlPlugin = require('next-intl/plugin');

// Conditionally load PWA plugin only if installed
let withPWA;
try {
  withPWA = require('next-pwa')({
    dest: 'public',
    disable: process.env.NODE_ENV === 'development',
    register: true,
    // Do not silently swap the active worker mid-session; wait for all clients to
    // release the old one so a deploy cannot mix old and new app code.
    skipWaiting: false,
    sw: 'sw.js',
    // Layer our own worker code onto the generated Workbox SW. sw-custom.js adds the
    // Background Sync / Periodic Sync handlers that wake an open tab to drain the offline
    // invoice queue. It cannot drain itself — the queue replays through the Supabase
    // session, which the worker does not hold — so it only messages clients. See
    // public/sw-custom.js and lib/services/background-sync.ts.
    importScripts: ['/sw-custom.js'],
    // app-build-manifest.json exists in the build output but Next.js does not serve it at
    // /_next/... in production, so it 404s. Workbox aborts the whole install if any
    // precached URL responds non-OK, which meant the service worker never installed at
    // all: no app shell, no offline fallback, no runtime caching.
    buildExcludes: [/middleware-manifest\.json$/, /app-build-manifest\.json$/],

    // Last resort for a navigation that is offline and has never been visited, so it
    // has no cache entry to fall back to. Without this the browser shows its own
    // "no internet" error page and the user loses the app entirely.
    fallbacks: {
      document: '/offline',
    },

    // SECURITY: next-pwa's default runtimeCaching NetworkFirst-caches same-origin
    // GET /api/* responses keyed only by URL. For an authenticated multi-tenant ERP
    // that means one user's API response can be replayed to another user of the same
    // browser profile, and stale data can be served after a mutation.
    // Authenticated API traffic is therefore explicitly NetworkOnly.
    runtimeCaching: [
      {
        urlPattern: /^https?:\/\/[^/]+\/(api|oi-api)\/.*$/i,
        handler: 'NetworkOnly',
        options: { cacheName: 'no-store-api' },
      },
      {
        // Auth endpoints must never be cached or backgrounded.
        urlPattern: /^https?:\/\/[^/]+\/auth\/.*$/i,
        handler: 'NetworkOnly',
        // `options` must be present even when empty: with `fallbacks` configured, next-pwa
        // walks every runtimeCaching entry and reads `options.precacheFallback`, so an
        // entry without an options object crashes the build.
        options: {},
      },
      {
        // App shell. Without a document strategy nothing is served for a navigation
        // while offline, so every page was a browser error regardless of what was in
        // IndexedDB.
        //
        // NetworkFirst, not CacheFirst: a reachable server always wins and the cached
        // copy is only used once the network has actually failed. That keeps staleness
        // to a single request and narrowly bounds the window in which one profile's
        // cached shell could be shown to a different user.
        //
        // Unlike the /api/* responses excluded above, this is safe to cache: these
        // pages are client components whose HTML is an empty shell, and tenant data is
        // fetched at runtime. No per-user data is in the cached document.
        urlPattern: ({ request, url }) =>
          request.mode === 'navigate' &&
          url.origin === self.location.origin &&
          !url.pathname.startsWith('/api/') &&
          !url.pathname.startsWith('/oi-api/') &&
          !url.pathname.startsWith('/auth/'),
        handler: 'NetworkFirst',
        options: {
          cacheName: 'pages',
          networkTimeoutSeconds: 10,
          expiration: { maxEntries: 64, maxAgeSeconds: 7 * 24 * 60 * 60 },
        },
      },
      {
        // React Server Component payloads fetched during client-side navigation. These
        // are same-pathname requests carrying an `_rsc` query key, so they miss the
        // navigation matcher above; without them an in-app link click offline fails
        // before Next.js falls back to a full page load.
        urlPattern: ({ url }) =>
          url.origin === self.location.origin && url.searchParams.has('_rsc'),
        handler: 'NetworkFirst',
        options: {
          cacheName: 'rsc-payloads',
          networkTimeoutSeconds: 10,
          expiration: { maxEntries: 64, maxAgeSeconds: 24 * 60 * 60 },
        },
      },
      {
        urlPattern: /\.(?:js|css)$/i,
        handler: 'StaleWhileRevalidate',
        options: {
          cacheName: 'static-resources',
          expiration: { maxEntries: 128, maxAgeSeconds: 7 * 24 * 60 * 60 },
        },
      },
      {
        urlPattern: /\.(?:png|jpg|jpeg|svg|gif|webp|avif|ico)$/i,
        handler: 'CacheFirst',
        options: {
          cacheName: 'static-images',
          expiration: { maxEntries: 128, maxAgeSeconds: 30 * 24 * 60 * 60 },
        },
      },
      {
        urlPattern: /^https:\/\/fonts\.(?:googleapis|gstatic)\.com\/.*/i,
        handler: 'CacheFirst',
        options: {
          cacheName: 'google-fonts',
          expiration: { maxEntries: 16, maxAgeSeconds: 365 * 24 * 60 * 60 },
        },
      },
    ],
  });
} catch (e) {
  // PWA plugin not installed, use identity function
  withPWA = (config) => config;
}

const withNextIntl = createNextIntlPlugin('./i18n.ts');
// Derive the image remotePattern from this project's own Supabase URL at build time.
// No URL (or an unparsable one) => no Supabase pattern at all, never a wildcard.
const supabaseImagePatterns = (() => {
  try {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) return [];
    const u = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL);
    return [{
      protocol: u.protocol.replace(':', ''),
      hostname: u.hostname,
      port: u.port || '',
      pathname: '/storage/v1/object/public/**',
    }];
  } catch {
    return [];
  }
})();

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Self-contained server bundle for the Docker image only (Dockerfile.production sets
  // BUILD_STANDALONE=1). Vercel builds are unaffected.
  output: process.env.BUILD_STANDALONE === '1' ? 'standalone' : undefined,
  // CDN Configuration
  assetPrefix: process.env.NEXT_PUBLIC_CDN_URL || '',

  // Packages that must stay outside the webpack bundle.
  //  - pdfkit  reads .afm metric files and embedded TTFs from disk at runtime
  //  - exceljs pulls in node streams/zip internals that don't survive bundling
  //  - sharp   is a native binding
  // Bundling any of these produces "ENOENT .afm" / "invalid ELF header" style
  // failures only at runtime, which is how PDF and Excel export silently broke.
  serverExternalPackages: ['pdfkit', 'exceljs', 'sharp', 'pdf-parse'],

  // Ship the PDF fonts with the serverless function bundles. Without this the
  // font files resolve in local dev but are absent in production, so PDF
  // generation falls back to (or crashes on) missing fonts after deploy.
  outputFileTracingIncludes: {
    '/api/**/*': ['./assets/fonts/**/*'],
  },

  // Image optimization
  images: {
    // SECURITY: only this project's own Supabase storage bucket may be fed to the image
    // optimizer. A wildcard `*.supabase.co` let anyone with a Supabase project serve
    // arbitrary content (e.g. SVG) through /_next/image on our origin.
    remotePatterns: [
      ...supabaseImagePatterns,
      // Local Supabase / storage during development only (replaces deprecated `domains`).
      ...(process.env.NODE_ENV === 'development' ? [{
        protocol: 'http',
        hostname: 'localhost',
        pathname: '/**',
      }] : []),
      // Add CDN domain if configured
      ...(process.env.NEXT_PUBLIC_CDN_DOMAIN ? [{
        protocol: 'https',
        hostname: process.env.NEXT_PUBLIC_CDN_DOMAIN,
        port: '',
        pathname: '/**',
      }] : []),
    ],
    // Never rasterise/serve SVG through the optimizer, and force a download disposition
    // so an optimizer response can't be rendered as a document on our origin.
    dangerouslyAllowSVG: false,
    contentDispositionType: 'attachment',
    formats: ['image/avif', 'image/webp'],
    minimumCacheTTL: 60,
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    // Enable image optimization
    unoptimized: false,
    // Loader for CDN
    loader: process.env.NEXT_PUBLIC_CDN_URL ? 'custom' : 'default',
    loaderFile: process.env.NEXT_PUBLIC_CDN_URL ? './lib/utils/image-loader.ts' : undefined,
  },

  // Environment variables
  env: {
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  },

  // Performance optimizations
  compiler: {
    // Remove console logs in production
    removeConsole: process.env.NODE_ENV === 'production' ? {
      exclude: ['error', 'warn'],
    } : false,
  },

  // Webpack optimizations
  webpack: (config, { dev, isServer }) => {
    // Configure cache to avoid "Serializing big strings" warning
    // This improves build performance by using more memory-efficient caching
    if (dev) {
      config.cache = {
        type: 'filesystem',
        buildDependencies: {
          config: [__filename],
        },
        // Increase memory generation threshold to reduce string serialization warnings
        maxMemoryGenerations: 1,
      };
    }

    // Production optimizations
    if (!dev && !isServer) {
      // Enable tree shaking. Do NOT force `sideEffects: false` here: it tells webpack that
      // every module (including our own CSS and polyfill imports) is side-effect free, so
      // bare `import './x.css'` / polyfill imports can be dropped. Packages declare their
      // own sideEffects in package.json and webpack honours that by default.
      config.optimization = {
        ...config.optimization,
        usedExports: true,
      }

      // Split chunks for better caching
      config.optimization.splitChunks = {
        chunks: 'all',
        cacheGroups: {
          default: false,
          vendors: false,
          // Vendor chunk for node_modules
          vendor: {
            name: 'vendor',
            chunks: 'all',
            test: /node_modules/,
            priority: 20,
          },
          // Common chunk for shared code
          common: {
            name: 'common',
            minChunks: 2,
            chunks: 'all',
            priority: 10,
            reuseExistingChunk: true,
            enforce: true,
          },
          // MUI chunk
          mui: {
            name: 'mui',
            test: /[\\/]node_modules[\\/]@mui[\\/]/,
            chunks: 'all',
            priority: 30,
          },
          // Recharts chunk
          recharts: {
            name: 'recharts',
            test: /[\\/]node_modules[\\/]recharts[\\/]/,
            chunks: 'all',
            priority: 30,
          },
        },
      }
    }

    return config
  },

  // Compression
  compress: true,

  // Power by header
  poweredByHeader: false,

  // React strict mode
  reactStrictMode: true,

  // Headers configuration for caching
  // Legacy pages written for the old company-based schema. They are not in any menu and
  // fail or show invented numbers on live data (/ai/* displayed made-up percentages), so
  // anyone who reaches them by URL goes to the working page instead. Temporary (307) so a
  // rebuilt page can take its path back.
  async redirects() {
    return [
      { source: '/ai/:path*', destination: '/erp/oi', permanent: false },
      { source: '/assistant', destination: '/erp/oi', permanent: false },
      { source: '/reports', destination: '/erp/accounting/reports', permanent: false },
      { source: '/reports/:path*', destination: '/erp/accounting/reports', permanent: false },
      { source: '/finance/bank-reconciliation', destination: '/erp/accounting/bank', permanent: false },
      // The old chart of accounts / journal / period closing pages used tables that do not exist.
      { source: '/finance/chart-of-accounts', destination: '/erp/accounting/ledger', permanent: false },
      { source: '/finance/journal-entries', destination: '/erp/accounting/ledger', permanent: false },
      { source: '/finance/period-closing', destination: '/erp/accounting/ledger', permanent: false },
      { source: '/settings/tax', destination: '/erp/settings', permanent: false },
      { source: '/settings/encryption', destination: '/settings', permanent: false },
      // Old pricing URLs: schemes and price lists live under /erp/sales.
      { source: '/pricing/schemes', destination: '/erp/sales/schemes', permanent: false },
      { source: '/pricing/schemes/:path*', destination: '/erp/sales/schemes', permanent: false },
      { source: '/pricing/:path+', destination: '/erp/sales/price-lists', permanent: false },
      // Modules with no tables in the live database (BOM, production,
      // quality, assets, documents). They are not in any menu; a typed or old URL
      // lands on the working screen instead of a page that only errors.
      { source: '/manufacturing/:path*', destination: '/erp', permanent: false },
      { source: '/erp/manufacturing/:path*', destination: '/erp', permanent: false },
      { source: '/erp/quality/:path*', destination: '/erp', permanent: false },
      { source: '/erp/assets/:path*', destination: '/erp', permanent: false },
      { source: '/erp/documents/:path*', destination: '/erp', permanent: false },
      // Legacy company-based CRM (reads a `companies` row; links to pages never built).
      { source: '/erp/crm/:path*', destination: '/erp/sales/customers', permanent: false },
    ]
  },

  async headers() {
    return [
      // Cache PWA manifest
      {
        source: '/manifest.json',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, must-revalidate',
          },
          {
            key: 'Content-Type',
            value: 'application/manifest+json',
          },
        ],
      },
      // Cache service worker with revalidation
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=0, must-revalidate',
          },
          {
            key: 'Content-Type',
            value: 'application/javascript',
          },
        ],
      },
      // Cache PWA icons
      {
        source: '/icons/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      // Cache static assets
      {
        source: '/images/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/fonts/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      // Cache Next.js static files
      {
        source: '/_next/static/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      // Ensure app-build-manifest.json is accessible
      {
        source: '/_next/app-build-manifest.json',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=0, must-revalidate',
          },
          {
            key: 'Content-Type',
            value: 'application/json',
          },
        ],
      },
      // Cache public files
      {
        source: '/public/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      // Security headers for all routes
      // Note: X-XSS-Protection header removed as it's deprecated and can introduce vulnerabilities
      // CSP provides better XSS protection. See: https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-XSS-Protection
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on',
          },
          // HSTS only in production. Sending it in dev poisons the browser's HSTS
          // cache for `localhost` (a 2-year forced upgrade to https://localhost),
          // which then fails against the plain-HTTP dev server with
          // ERR_SSL_PROTOCOL_ERROR. In production the platform terminates TLS, so
          // this still protects real traffic.
          ...(process.env.NODE_ENV === 'production'
            ? [
                {
                  key: 'Strict-Transport-Security',
                  value: 'max-age=63072000; includeSubDomains; preload',
                },
              ]
            : []),
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN',
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'Referrer-Policy',
            value: 'strict-origin-when-cross-origin',
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=(self), payment=()',
          },
          {
            key: 'Content-Security-Policy',
            value: process.env.NODE_ENV === 'development'
              ? [
                "default-src 'self'",
                "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
                "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
                "font-src 'self' https://fonts.gstatic.com data:",
                "img-src 'self' data: https: blob:",
                "connect-src 'self' https://*.supabase.co wss://*.supabase.co http://localhost:* ws://localhost:*",
                "frame-ancestors 'self'",
                "base-uri 'self'",
                "form-action 'self'",
                "object-src 'none'",
              ].join('; ')
              : [
                "default-src 'self'",
                "script-src 'self' 'unsafe-inline'",
                "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
                "font-src 'self' https://fonts.gstatic.com data:",
                "img-src 'self' data: https: blob:",
                "connect-src 'self' https://*.supabase.co wss://*.supabase.co",
                "frame-ancestors 'self'",
                "base-uri 'self'",
                "form-action 'self'",
                "object-src 'none'",
                "upgrade-insecure-requests",
              ].join('; '),
          },
        ],
      },
    ]
  },
};

module.exports = withNextIntl(withPWA(nextConfig));