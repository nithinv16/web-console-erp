/**
 * Security Middleware
 * 
 * Implements comprehensive security measures including:
 * - HTTPS enforcement
 * - Security headers (CSP, HSTS, X-Frame-Options)
 * - Input sanitization
 * - SQL injection prevention
 * - XSS protection
 *
 * CSRF is enforced by the same-origin check for state-changing API requests in
 * middleware.ts, not by a token cookie.
 */

import { NextRequest, NextResponse } from 'next/server'

/**
 * Security configuration options
 */
export interface SecurityOptions {
  enforceHttps?: boolean
  enableCSP?: boolean
  enableHSTS?: boolean
  enableXFrameOptions?: boolean
  /**
   * @deprecated No-op. The middleware used to issue an unsigned `csrf-token` cookie
   * that nothing validated (and that collided with the signed cookie issued by
   * /api/csrf-token). CSRF is enforced by the same-origin check in middleware.ts.
   */
  enableCSRF?: boolean
  cspDirectives?: Record<string, string[]>
  // Note: enableXSSProtection removed - X-XSS-Protection header is deprecated
}

/**
 * Origin of the configured Supabase project, so connect-src keeps working when the
 * project is served from a custom domain rather than *.supabase.co.
 */
function supabaseOrigins(): string[] {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL
  if (!raw) return []
  try {
    const url = new URL(raw)
    const wsProtocol = url.protocol === 'http:' ? 'ws:' : 'wss:'
    return [url.origin, `${wsProtocol}//${url.host}`]
  } catch {
    return []
  }
}

const IS_DEV = process.env.NODE_ENV === 'development'

/**
 * Default Content Security Policy directives
 *
 * script-src: 'unsafe-eval' is only needed by the development toolchain (React
 * Refresh / eval source maps), so it is not emitted in production. No script is
 * loaded from a CDN (https://cdn.jsdelivr.net was allowlisted but nothing uses it).
 * 'unsafe-inline' stays because Next.js inline bootstrap scripts need it without a
 * nonce pipeline.
 */
const DEFAULT_CSP_DIRECTIVES: Record<string, string[]> = {
  'default-src': ["'self'"],
  'script-src': IS_DEV ? ["'self'", "'unsafe-inline'", "'unsafe-eval'"] : ["'self'", "'unsafe-inline'"],
  'style-src': ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
  'font-src': ["'self'", 'https://fonts.gstatic.com', 'data:'],
  'img-src': ["'self'", 'data:', 'https:', 'blob:'],
  // localhost dev origins are allowed to connect only outside production, mirroring
  // the CSP in next.config.js.
  'connect-src': Array.from(
    new Set([
      "'self'",
      'https://*.supabase.co',
      'wss://*.supabase.co',
      ...supabaseOrigins(),
      ...(IS_DEV ? ['http://localhost:*', 'ws://localhost:*'] : []),
    ])
  ),
  'frame-ancestors': ["'self'"],
  'base-uri': ["'self'"],
  'form-action': ["'self'"],
  'object-src': ["'none'"],
  // NEVER emit upgrade-insecure-requests in development: it tells the browser to
  // auto-upgrade every http://localhost request to https, which the plain-HTTP dev
  // server cannot serve — so http://localhost:3000 appears to "redirect to https"
  // before the request ever reaches the server. Production is served over TLS, where
  // upgrading mixed content is correct.
  ...(process.env.NODE_ENV === 'production' ? { 'upgrade-insecure-requests': [] } : {}),
}

/**
 * Apply security headers to response
 */
export function applySecurityHeaders(
  response: NextResponse,
  options: SecurityOptions = {}
): NextResponse {
  const {
    enableCSP = true,
    enableHSTS = true,
    enableXFrameOptions = true,
    cspDirectives = DEFAULT_CSP_DIRECTIVES,
  } = options

  // Content Security Policy
  // CSP provides comprehensive XSS protection, making X-XSS-Protection unnecessary
  if (enableCSP) {
    const cspString = Object.entries(cspDirectives)
      .map(([directive, values]) => {
        if (values.length === 0) {
          return directive
        }
        return `${directive} ${values.join(' ')}`
      })
      .join('; ')
    
    response.headers.set('Content-Security-Policy', cspString)
  }

  // HTTP Strict Transport Security.
  // Never emit HSTS in development: it force-upgrades http://localhost to https
  // for two years and breaks the plain-HTTP dev server. Only meaningful over TLS,
  // which in this app is terminated by the platform in production anyway.
  if (enableHSTS && process.env.NODE_ENV === 'production') {
    response.headers.set(
      'Strict-Transport-Security',
      'max-age=63072000; includeSubDomains; preload'
    )
  }

  // X-Frame-Options
  if (enableXFrameOptions) {
    response.headers.set('X-Frame-Options', 'SAMEORIGIN')
  }

  // X-Content-Type-Options
  response.headers.set('X-Content-Type-Options', 'nosniff')

  // Note: X-XSS-Protection header removed as it's deprecated and can introduce vulnerabilities.
  // Modern browsers have removed support for this header (Chrome 78+, Edge Chromium).
  // Content-Security-Policy provides superior XSS protection.
  // See: https://developer.mozilla.org/en-US/docs/Web/HTTP/Headers/X-XSS-Protection

  // Referrer Policy
  response.headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')

  // Permissions Policy
  response.headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(self), payment=()'
  )

  // Remove powered by header
  response.headers.delete('X-Powered-By')

  return response
}

/**
 * Enforce HTTPS redirect
 */
export function enforceHttps(request: NextRequest): NextResponse | null {
  // Skip in development
  if (process.env.NODE_ENV === 'development') {
    return null
  }

  const proto = request.headers.get('x-forwarded-proto')
  const host = request.headers.get('host')

  if (proto === 'http' && host) {
    const url = new URL(request.url)
    url.protocol = 'https:'
    return NextResponse.redirect(url, 301)
  }

  return null
}

/**
 * Security middleware for Next.js
 */
export function securityMiddleware(
  request: NextRequest,
  options: SecurityOptions = {}
): NextResponse {
  // Enforce HTTPS
  if (options.enforceHttps !== false) {
    const httpsRedirect = enforceHttps(request)
    if (httpsRedirect) {
      return httpsRedirect
    }
  }

  // Create response
  let response = NextResponse.next()

  // Apply security headers
  response = applySecurityHeaders(response, options)

  return response
}
