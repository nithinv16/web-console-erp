/**
 * Request path policy for middleware.ts.
 *
 * Pure and dependency-free (no Next.js / Supabase imports) so it can be unit-tested
 * directly and so the allowlists live in one reviewable place.
 *
 * Model: default deny.
 *  - Every /api/* and /oi-api/* request requires an authenticated user unless the
 *    path (and method) is on PUBLIC_API below. Public API routes authenticate by a
 *    shared secret or signature inside the handler, or are genuinely public.
 *  - /api/admin/* additionally requires an administrator role.
 *  - Every page requires a session unless it is a marketing/public page or a static
 *    asset; unauthenticated page requests are redirected to /login.
 *
 * Matching is exact. Wildcards cover exactly ONE path segment (`[^/]+`), so an entry
 * never silently exempts a sibling or a deeper route added later
 * (e.g. /api/whatsapp/webhook does not cover /api/whatsapp/webhook-admin or
 * /api/whatsapp/webhook/x).
 */

export type PathArea = 'api' | 'page' | 'static'
export type PathAccess = 'public' | 'authenticated' | 'admin'

export interface PathPolicy {
  area: PathArea
  access: PathAccess
  /**
   * Skip the same-origin check for state-changing requests. Only set for routes that
   * external providers / schedulers call and that authenticate by secret or signature.
   */
  csrfExempt: boolean
  /** Normalised pathname the decision was made on. */
  pathname: string
}

type MethodSet = ReadonlySet<string> | 'ANY'

interface PublicApiRule {
  /** Exact path, or a RegExp anchored with ^...$ */
  path: string | RegExp
  methods: MethodSet
  /** Authenticated by secret/signature in the handler; exempt from the origin check. */
  secretAuthenticated: boolean
}

const READ_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD'])
const POST_ONLY: ReadonlySet<string> = new Set(['POST'])

/** One path segment: no slash, non-empty. */
const SEGMENT = '[^/]+'

const PUBLIC_API: readonly PublicApiRule[] = [
  // Provider webhooks: HMAC / shared secret checked in the handler.
  { path: '/api/whatsapp/webhook', methods: 'ANY', secretAuthenticated: true },
  { path: '/api/ocr/email-webhook', methods: 'ANY', secretAuthenticated: true },
  { path: '/api/ocen/webhooks/application-offer', methods: POST_ONLY, secretAuthenticated: true },
  { path: '/api/ocen/webhooks/application-status', methods: POST_ONLY, secretAuthenticated: true },

  // Schedulers: requireCronSecret() in the handler (fails closed when CRON_SECRET is unset).
  { path: new RegExp(`^/api/cron/${SEGMENT}$`), methods: 'ANY', secretAuthenticated: true },
  { path: '/api/reports/schedules/process', methods: 'ANY', secretAuthenticated: true },
  { path: '/api/invoices/b2b/reminders/process', methods: POST_ONLY, secretAuthenticated: true },
  { path: '/api/subscriptions/payment-failures/retry', methods: POST_ONLY, secretAuthenticated: true },
  { path: '/api/subscriptions/payment-reminders/process', methods: POST_ONLY, secretAuthenticated: true },
  { path: '/api/subscriptions/process-billing', methods: POST_ONLY, secretAuthenticated: true },
  { path: '/api/whatsapp/payment-reminders/process', methods: POST_ONLY, secretAuthenticated: true },

  // Mobile app sign-in (app/api/auth/otp/*, app/api/auth/refresh). No session exists yet;
  // the credential is the OTP / refresh token in the body, and these routes never read or
  // set cookies, so there is nothing for a cross-site request to ride on (and the app sends
  // no Origin). Rate limited in the handlers.
  { path: '/api/auth/otp/send', methods: POST_ONLY, secretAuthenticated: true },
  { path: '/api/auth/otp/verify', methods: POST_ONLY, secretAuthenticated: true },
  { path: '/api/auth/refresh', methods: POST_ONLY, secretAuthenticated: true },
  // Genuinely public.
  { path: '/api/health', methods: READ_METHODS, secretAuthenticated: false },
  { path: '/api/csrf-token', methods: READ_METHODS, secretAuthenticated: false },
  // GET /api/pincode/[pincode] and GET /api/pincode/search. POST validate routes need a session.
  { path: new RegExp(`^/api/pincode/${SEGMENT}$`), methods: READ_METHODS, secretAuthenticated: false },
  // Browser-side hydration error beacon (handler caps the body at 16 KB).
  { path: '/api/monitoring/hydration-errors', methods: POST_ONLY, secretAuthenticated: false },
]

/** Supported next-intl locales (see i18n.ts). Kept local so this module stays pure. */
const MARKETING_LOCALES = ['en', 'hi', 'es', 'fr', 'ar', 'zh']

/** Public pages matched exactly. */
const PUBLIC_PAGES_EXACT: ReadonlySet<string> = new Set([
  '/',
  '/login',
  '/signup',
  // Staff (rep) sign-in for the field app.
  '/rep/login',
  '/about',
  // Only the bare /pricing path. /pricing/schemes and /pricing/price-lists/* are ERP screens.
  '/pricing',
  '/privacy-policy',
  '/terms-of-service',
  '/help',
  '/offline',
  '/articles',
  '/compare',
  '/kerala',
  '/sellers',
  '/auth',
  ...MARKETING_LOCALES.map(l => `/${l}`),
])

/** Public page trees: the bare path (above) plus anything beneath it. */
const PUBLIC_PAGE_PREFIXES: readonly string[] = [
  '/auth/',
  '/articles/',
  '/compare/',
  '/kerala/',
  '/sellers/',
  ...MARKETING_LOCALES.map(l => `/${l}/`),
]

/** Framework output and files from /public that must be reachable without a session. */
const STATIC_EXACT: ReadonlySet<string> = new Set([
  '/robots.txt',
  '/sitemap.xml',
  '/manifest.json',
  '/manifest.webmanifest',
  '/favicon.ico',
  '/sw.js',
  '/sw-custom.js',
])

const STATIC_PREFIXES: readonly string[] = ['/_next/', '/icons/', '/screenshots/', '/.well-known/']

const STATIC_PATTERNS: readonly RegExp[] = [
  /^\/workbox-[A-Za-z0-9_-]+\.js$/,
  /^\/fallback-[A-Za-z0-9_-]+\.js$/,
  // Next.js dev-overlay internals (only served in development).
  /^\/__nextjs_[A-Za-z0-9_-]+$/,
]

/**
 * Normalise the pathname the way routing sees it: collapse repeated slashes and drop a
 * single trailing slash (except for the root). Anything else (percent-encoding, case)
 * is left untouched, so an encoded variant never matches an allowlist entry and falls
 * through to "authenticated" (fail closed).
 */
export function normalizePathname(pathname: string): string {
  let p = pathname || '/'
  if (!p.startsWith('/')) p = `/${p}`
  p = p.replace(/\/{2,}/g, '/')
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1)
  return p
}

function methodAllowed(methods: MethodSet, method: string): boolean {
  return methods === 'ANY' || methods.has(method)
}

function ruleMatches(rule: PublicApiRule, pathname: string): boolean {
  return typeof rule.path === 'string' ? rule.path === pathname : rule.path.test(pathname)
}

export function isApiPath(pathname: string): boolean {
  return (
    pathname === '/api' ||
    pathname.startsWith('/api/') ||
    pathname === '/oi-api' ||
    pathname.startsWith('/oi-api/')
  )
}

function isStaticAsset(pathname: string): boolean {
  if (STATIC_EXACT.has(pathname)) return true
  if (STATIC_PREFIXES.some(prefix => pathname.startsWith(prefix))) return true
  return STATIC_PATTERNS.some(re => re.test(pathname))
}

function isPublicPage(pathname: string): boolean {
  if (PUBLIC_PAGES_EXACT.has(pathname)) return true
  return PUBLIC_PAGE_PREFIXES.some(prefix => pathname.startsWith(prefix))
}

/**
 * Decide how middleware must treat a request.
 * API paths are classified first, so an /api/* URL that ends in ".png" (or anything
 * else) is never treated as a static asset.
 */
export function classifyPath(rawPathname: string, rawMethod: string): PathPolicy {
  const pathname = normalizePathname(rawPathname)
  const method = (rawMethod || 'GET').toUpperCase()

  if (isApiPath(pathname)) {
    if (pathname === '/api/admin' || pathname.startsWith('/api/admin/')) {
      return { area: 'api', access: 'admin', csrfExempt: false, pathname }
    }

    const rule = PUBLIC_API.find(r => ruleMatches(r, pathname))
    if (rule && methodAllowed(rule.methods, method)) {
      return { area: 'api', access: 'public', csrfExempt: rule.secretAuthenticated, pathname }
    }

    return { area: 'api', access: 'authenticated', csrfExempt: false, pathname }
  }

  if (isStaticAsset(pathname)) {
    return { area: 'static', access: 'public', csrfExempt: false, pathname }
  }

  if (isPublicPage(pathname)) {
    return { area: 'page', access: 'public', csrfExempt: false, pathname }
  }

  return { area: 'page', access: 'authenticated', csrfExempt: false, pathname }
}

/**
 * Build a safe same-origin `next` value for the login redirect. Only a path (plus
 * query) is kept, never a scheme/host, so the login page cannot be turned into an
 * open redirect as long as it also only accepts values starting with a single "/".
 */
export function buildLoginRedirectPath(pathname: string, search: string): string {
  // The rep app has its own (staff) sign-in.
  if (pathname === '/rep' || pathname.startsWith('/rep/')) return '/rep/login'
  const target = `${pathname}${search || ''}`
  const safe = target.startsWith('/') && !target.startsWith('//') ? target : '/dashboard'
  return `/login?next=${encodeURIComponent(safe)}`
}

/** Pages a post-login redirect must never land on (they would loop or re-prompt). */
const POST_LOGIN_EXCLUDED: ReadonlySet<string> = new Set(['/login', '/signup'])

/**
 * Validate a `next` value (from buildLoginRedirectPath) before navigating to it after
 * login/sign-up. Accepts only a same-origin path: a string that starts with exactly one
 * "/", contains no backslash, no "://" and no control/whitespace characters (browsers
 * strip tabs/newlines, which would turn "/\t/evil.com" into "//evil.com"). Anything
 * else falls back to `fallback`.
 */
export function resolvePostLoginPath(next: unknown, fallback = '/dashboard'): string {
  if (typeof next !== 'string' || next.length === 0 || next.length > 2048) return fallback
  if (!next.startsWith('/') || next.startsWith('//')) return fallback
  if (next.includes('\\') || next.includes('://')) return fallback
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u0020\u007f]/.test(next)) return fallback
  const pathOnly = normalizePathname(next.split(/[?#]/, 1)[0])
  if (POST_LOGIN_EXCLUDED.has(pathOnly)) return fallback
  return next
}
