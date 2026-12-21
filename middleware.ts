/**
 * Next.js Middleware
 *
 * Order of checks for every matched request:
 *  1. Classify the path (lib/middleware/path-policy.ts). Default deny: every /api/*
 *     and /oi-api/* route needs an authenticated user unless explicitly allowlisted,
 *     and every page needs a session unless it is a marketing/public page.
 *  2. Reject cross-origin state-changing API requests (CSRF), except for the
 *     secret-authenticated webhook / scheduler routes.
 *  3. Security headers (CSP, HSTS, ...) and HTTPS redirect.
 *  4. Authenticate exactly once with `supabase.auth.getUser()`: the cookie session,
 *     or an `Authorization: Bearer <jwt>` header when one is sent. getUser() validates
 *     the token with Supabase Auth (getSession() would only decode the cookie).
 *  5. /api/admin/* additionally requires profiles.role in ('admin', 'super_admin').
 *     DEPLOYMENT ORDER: this gate trusts profiles.role, so it must not ship before the
 *     DB migration that stops users from updating their own profiles.role.
 *
 * Route handlers keep their own checks; this is the outer, fail-closed layer.
 */

import { NextRequest, NextResponse } from 'next/server'
import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs'
import { securityMiddleware } from '@/lib/middleware/security'
import { buildLoginRedirectPath, classifyPath, type PathPolicy } from '@/lib/middleware/path-policy'
import { Database } from '@/types/database'

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])
const ADMIN_ROLES = new Set(['admin', 'super_admin'])

/**
 * Reject state-changing API requests that did not come from this origin.
 */
function rejectCrossOriginWrites(request: NextRequest, policy: PathPolicy): NextResponse | null {
  if (policy.area !== 'api') return null
  if (!STATE_CHANGING_METHODS.has(request.method.toUpperCase())) return null
  if (policy.csrfExempt) return null

  const origin = request.headers.get('origin')
  const referer = request.headers.get('referer')
  const expectedHost = request.headers.get('host')

  // Non-browser clients (server-to-server, CLI) send neither header. They cannot be
  // driven by a victim's browser, so they are not a CSRF vector; they still have to
  // authenticate below.
  if (!origin && !referer) return null

  const candidate = origin || referer
  try {
    const candidateHost = new URL(candidate as string).host
    if (candidateHost === expectedHost) return null
  } catch {
    // fall through to rejection (includes `Origin: null`)
  }

  return NextResponse.json(
    { error: 'Cross-origin request rejected', code: 'CSRF_VALIDATION_FAILED' },
    { status: 403 }
  )
}

function bearerToken(request: NextRequest): string | null {
  const header = request.headers.get('authorization')
  if (!header) return null
  const match = /^Bearer\s+([A-Za-z0-9._~+/=-]+)$/.exec(header.trim())
  return match ? match[1] : null
}

/** Carry refreshed / cleared auth cookies over to a short-circuit response. */
function withCookies(target: NextResponse, source: NextResponse): NextResponse {
  for (const cookie of source.cookies.getAll()) {
    target.cookies.set(cookie)
  }
  return target
}

export async function middleware(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  const policy = classifyPath(pathname, request.method)

  // Reject cross-origin writes before doing any other work.
  const csrfRejection = rejectCrossOriginWrites(request, policy)
  if (csrfRejection) return csrfRejection

  // Security headers (and the production HTTPS redirect).
  const response = securityMiddleware(request, {
    enforceHttps: process.env.NODE_ENV === 'production',
    enableCSP: true,
    enableHSTS: true,
    enableXFrameOptions: true,
  })
  if (response.status >= 300 && response.status < 400) return response

  if (policy.area === 'static') return response

  // Public API routes authenticate by secret/signature in the handler (or are public).
  if (policy.area === 'api' && policy.access === 'public') return response

  const token = policy.area === 'api' ? bearerToken(request) : null
  const supabase = createMiddlewareClient<Database>(
    { req: request, res: response },
    token ? { options: { global: { headers: { Authorization: `Bearer ${token}` } } } } : {}
  )

  if (policy.access === 'public') {
    // Public page: no auth requirement, but keep refreshing the session cookie so the
    // client sees a valid session (getSession only hits the network to refresh).
    await supabase.auth.getSession()
    return response
  }

  // The single getUser() call for this request.
  let userId: string | null = null
  try {
    const {
      data: { user },
      error,
    } = token ? await supabase.auth.getUser(token) : await supabase.auth.getUser()
    userId = !error && user ? user.id : null
  } catch (err) {
    console.error('[middleware] auth check failed:', err instanceof Error ? err.message : err)
    userId = null
  }

  if (!userId) {
    if (policy.area === 'api') {
      return withCookies(
        NextResponse.json(
          { error: 'Authentication required', code: 'AUTHENTICATION_ERROR' },
          { status: 401 }
        ),
        response
      )
    }
    const loginUrl = new URL(buildLoginRedirectPath(pathname, search), request.url)
    return withCookies(NextResponse.redirect(loginUrl), response)
  }

  if (policy.access === 'admin') {
    // Only `role` exists on profiles (no `permissions` column).
    const { data: profile, error } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle()

    if (error) {
      console.error('[middleware] admin role lookup failed:', error.code || error.message)
    }

    const role = (profile as { role?: string | null } | null)?.role ?? null
    if (!role || !ADMIN_ROLES.has(role)) {
      return withCookies(
        NextResponse.json(
          { error: 'Administrator privileges are required', code: 'AUTHORIZATION_ERROR' },
          { status: 403 }
        ),
        response
      )
    }
  }

  return response
}

export const config = {
  matcher: [
    // API routes are ALWAYS matched, whatever their last segment looks like
    // (e.g. DELETE /api/tax/rates/1234.png must still get the CSRF and auth checks).
    '/api/:path*',
    '/oi-api/:path*',
    /*
     * Everything else except Next.js build output, image optimisation, the favicon and
     * image files. API paths are covered above regardless of this exclusion.
     */
    '/((?!api/|oi-api/|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)',
  ],
}
