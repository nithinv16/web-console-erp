/**
 * Route Guard
 *
 * Single fail-closed authentication / tenant-authorization helper for API routes.
 *
 * Why this exists:
 *  - `lib/api/client.ts:createServerClient()` intentionally throws, so every module
 *    that imported it for request auth was broken at runtime.
 *  - Route handlers each re-implemented "get user, then read profiles.company_id",
 *    and several routes skipped the check entirely or trusted a caller-supplied
 *    `companyId`, which allowed cross-tenant access.
 *
 * Rules enforced here:
 *  - No authenticated user  -> 401 (never "continue anyway").
 *  - No resolvable company  -> 403.
 *  - Caller-supplied company id must match the caller's own seller id -> otherwise 403.
 *  - Unset cron secret -> 503; missing/non-matching cron secret -> 401.
 */

import { cookies } from 'next/headers'
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { NextRequest, NextResponse } from 'next/server'
import { timingSafeEqual } from 'crypto'

export interface RouteAuthContext {
  /** Request-scoped Supabase client that runs under the caller's RLS identity. */
  supabase: any
  userId: string
  /** Company verified to belong to the caller. Never taken from request input. */
  companyId: string
  /** Tenants the caller may act for. Seller-scoped schema: always [userId]. */
  companyIds: string[]
  /** No permissions column exists in the deployed schema; always []. */
  permissions: string[]
  role: string | null
}

export type GuardResult<T> =
  | { ok: true; context: T }
  | { ok: false; response: NextResponse }

/**
 * Request-scoped Supabase client for route handlers.
 * Prefer this over a service-role client so RLS still applies.
 *
 * Next.js 15 made `cookies()` async. It must be awaited and the resolved store
 * handed to the auth helper; passing the `cookies` function itself triggers the
 * "cookies() should be awaited before using its value" error and, in the App
 * Router, degrades the request to a non-dynamic render where auth cookies aren't
 * reliably readable.
 */
export async function createRouteClient(): Promise<any> {
  const cookieStore = await cookies()
  return createRouteHandlerClient({ cookies: () => cookieStore } as any)
}

export function unauthorized(message = 'Authentication required'): NextResponse {
  return NextResponse.json({ error: message, code: 'AUTHENTICATION_ERROR' }, { status: 401 })
}

export function forbidden(message = 'Access denied'): NextResponse {
  return NextResponse.json({ error: message, code: 'AUTHORIZATION_ERROR' }, { status: 403 })
}

/**
 * Require an authenticated user. Uses getUser() (server-validated) rather than
 * getSession(), which only decodes whatever cookie was presented.
 */
export async function requireUser(): Promise<
  GuardResult<{ supabase: any; userId: string; email: string | null }>
> {
  const supabase = await createRouteClient()

  const {
    data: { user },
    error,
  } = await supabase.auth.getUser()

  if (error || !user) {
    return { ok: false, response: unauthorized() }
  }

  return {
    ok: true,
    context: { supabase, userId: user.id, email: user.email ?? null },
  }
}

/** Roles that count as platform administrators. */
export const ADMIN_ROLES: readonly string[] = ['admin', 'super_admin']

export function isAdminRole(role: string | null | undefined): boolean {
  return !!role && ADMIN_ROLES.includes(role)
}

/**
 * Resolve the caller's tenant and role.
 *
 * The deployed schema is seller-scoped (`seller_id = auth.uid()`): `profiles` has no
 * company_id or permissions column and there is no `user_companies` table. Selecting
 * those columns made PostgREST error, which nulled `role` as well, so the only tenant
 * is the user id and the only authorization attribute is `profiles.role`.
 */
async function resolveCompanyIds(
  supabase: any,
  userId: string
): Promise<{ companyIds: string[]; permissions: string[]; role: string | null }> {
  const { data: profile, error } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', userId)
    .maybeSingle()

  if (error) {
    console.error('[route-guard] profile role lookup failed:', error.code || error.message)
  }

  const role = typeof profile?.role === 'string' ? profile.role : null
  return { companyIds: [userId], permissions: [], role }
}

/**
 * Require an authenticated user that belongs to at least one company.
 */
export async function requireCompanyContext(): Promise<GuardResult<RouteAuthContext>> {
  const auth = await requireUser()
  if (!auth.ok) return auth

  const { supabase, userId } = auth.context
  const { companyIds, permissions, role } = await resolveCompanyIds(supabase, userId)

  if (companyIds.length === 0) {
    return {
      ok: false,
      response: forbidden('No company is associated with this account'),
    }
  }

  return {
    ok: true,
    context: {
      supabase,
      userId,
      companyId: companyIds[0],
      companyIds,
      permissions,
      role,
    },
  }
}

/**
 * Require company context and, when the caller supplied a company id, prove that
 * the caller is actually a member of it. Returns the verified company id.
 *
 * Never trust request-supplied tenant identifiers without this check.
 */
export async function requireCompanyAccess(
  requestedCompanyId?: string | null
): Promise<GuardResult<RouteAuthContext>> {
  const result = await requireCompanyContext()
  if (!result.ok) return result

  if (requestedCompanyId && !result.context.companyIds.includes(requestedCompanyId)) {
    return {
      ok: false,
      response: forbidden('Requested company does not belong to the current user'),
    }
  }

  return {
    ok: true,
    context: {
      ...result.context,
      companyId: requestedCompanyId || result.context.companyId,
    },
  }
}

/**
 * Permission check. There is no per-user permission column in the deployed schema,
 * so `permissions` is always empty and only administrator roles pass.
 */
export function hasPermission(context: RouteAuthContext, permission: string): boolean {
  if (context.permissions.includes('*') || context.permissions.includes(permission)) {
    return true
  }
  return isAdminRole(context.role)
}

export function requirePermission(
  context: RouteAuthContext,
  permission: string
): NextResponse | null {
  return hasPermission(context, permission)
    ? null
    : forbidden(`Missing required permission: ${permission}`)
}

/**
 * Require an administrator. Used by /api/admin/* routes, which control feature
 * rollout, budgets and alerting and must never be reachable anonymously.
 */
export async function requireAdmin(): Promise<GuardResult<RouteAuthContext>> {
  const result = await requireCompanyContext()
  if (!result.ok) return result

  const context = result.context
  // NOTE: relies on the DB trigger that stops users changing their own profiles.role.
  if (!isAdminRole(context.role)) {
    return { ok: false, response: forbidden('Administrator privileges are required') }
  }

  return { ok: true, context }
}

/**
 * Cron / scheduler authentication. Fails closed: if CRON_SECRET is not configured
 * the endpoint is unavailable rather than open to the internet.
 */
export function requireCronSecret(request: NextRequest): NextResponse | null {
  const configured = process.env.CRON_SECRET

  if (!configured) {
    console.error('[route-guard] CRON_SECRET is not configured; refusing scheduled execution')
    return NextResponse.json(
      { error: 'Scheduled execution is not configured', code: 'CONFIGURATION_ERROR' },
      { status: 503 }
    )
  }

  // Vercel Cron and our schedulers send `Authorization: Bearer <CRON_SECRET>`.
  const authHeader = request.headers.get('authorization') || ''
  const match = /^Bearer\s+(.+)$/.exec(authHeader)
  if (match && safeEqual(match[1].trim(), configured)) return null

  return unauthorized('Invalid or missing cron credentials')
}

/**
 * Length-checked constant-time string comparison for shared secrets.
 * The length check leaks only the length of the configured secret.
 */
export function safeEqual(provided: string | null | undefined, expected: string): boolean {
  if (typeof provided !== 'string' || !expected) return false
  const a = Buffer.from(provided, 'utf8')
  const b = Buffer.from(expected, 'utf8')
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

/**
 * Verify an HMAC-SHA256 provider signature over the exact raw body.
 * Uses a length-checked constant-time comparison.
 */
export async function verifyHmacSignature(
  rawBody: string,
  signatureHeader: string | null,
  secret: string,
  algorithm: 'sha256' | 'sha1' = 'sha256'
): Promise<boolean> {
  if (!signatureHeader) return false

  const provided = signatureHeader.replace(/^(sha256=|sha1=)/, '').trim().toLowerCase()
  if (!provided) return false

  const { createHmac } = await import('crypto')
  const expected = createHmac(algorithm, secret).update(rawBody, 'utf8').digest('hex')

  const providedBuffer = Buffer.from(provided, 'hex')
  const expectedBuffer = Buffer.from(expected, 'hex')

  if (providedBuffer.length !== expectedBuffer.length) return false
  return timingSafeEqual(providedBuffer, expectedBuffer)
}
