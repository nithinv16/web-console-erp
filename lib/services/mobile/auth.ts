/**
 * Authentication for the field-force mobile app (mobile-app/).
 *
 * The app signs in by phone OTP (app/api/auth/otp/*) and then sends
 * `Authorization: Bearer <supabase access token>` on every /api/mobile/* call. It has no
 * cookie session, and `requireUser()` in lib/api/route-guard.ts only reads the cookie
 * session, so these routes use `requireMobileUser()` instead: it validates the bearer
 * with Supabase Auth (`auth.getUser(token)`), checks the caller is a seller, and returns
 * a per-request supabase-js client that sends the same bearer, so RLS runs as the caller.
 *
 * Server-only. Never logs tokens or phone numbers.
 */
import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js'
import type { NextRequest, NextResponse } from 'next/server'
import { mobileError } from './http'

/** profiles.role values that may use the seller console / field app. */
export const SELLER_ROLES: readonly string[] = ['seller', 'wholesaler', 'manufacturer']

const BEARER_RE = /^Bearer\s+([A-Za-z0-9._~+/=-]+)$/i

export interface MobileAuthContext {
  /** Request-scoped client carrying the caller's bearer: queries run under their RLS identity. */
  supabase: SupabaseClient
  userId: string
  accessToken: string
}

export type MobileGuardResult<T> = { ok: true; context: T } | { ok: false; response: NextResponse }

function supabaseConfig(): { url: string; anonKey: string } | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  return url && anonKey ? { url, anonKey } : null
}

const NO_SESSION = { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }

/**
 * A fresh anon-key client with no stored session, for the GoTrue calls made on behalf of a
 * user who is not signed in yet (signInWithOtp / verifyOtp / refreshSession). One per
 * request: the session verifyOtp returns lives only in this object's memory.
 */
export function createAnonAuthClient(): SupabaseClient | null {
  const config = supabaseConfig()
  if (!config) return null
  return createClient(config.url, config.anonKey, { auth: NO_SESSION })
}

/** A per-request client whose PostgREST / Storage calls carry `Authorization: Bearer <token>`. */
export function createBearerClient(accessToken: string): SupabaseClient | null {
  const config = supabaseConfig()
  if (!config) return null
  return createClient(config.url, config.anonKey, {
    auth: NO_SESSION,
    global: { headers: { Authorization: `Bearer ${accessToken}` } },
  })
}

export function bearerFromRequest(request: NextRequest | Request): string | null {
  const header = request.headers.get('authorization')
  if (!header) return null
  const match = BEARER_RE.exec(header.trim())
  return match ? match[1] : null
}

export type SellerIdentity =
  | { ok: true; businessName: string | null }
  | { ok: false; reason: 'not_seller' | 'lookup_failed' }

/**
 * Is `userId` a seller (profiles.role in SELLER_ROLES and a seller_details row)? Runs on a
 * client that already acts as that user. Every ERP command refuses callers without a
 * seller_details row, so both are required.
 */
export async function loadSellerIdentity(
  client: SupabaseClient,
  userId: string
): Promise<SellerIdentity> {
  const [profile, details] = await Promise.all([
    client.from('profiles').select('role').eq('id', userId).maybeSingle(),
    client.from('seller_details').select('business_name').eq('user_id', userId).maybeSingle(),
  ])
  if (profile.error || details.error) {
    console.error(
      '[mobile/auth] seller lookup failed:',
      profile.error?.code || details.error?.code || 'unknown'
    )
    return { ok: false, reason: 'lookup_failed' }
  }
  const role = (profile.data as { role?: unknown } | null)?.role
  if (typeof role !== 'string' || !SELLER_ROLES.includes(role) || !details.data) {
    return { ok: false, reason: 'not_seller' }
  }
  const businessName = (details.data as { business_name?: unknown }).business_name
  return { ok: true, businessName: typeof businessName === 'string' ? businessName : null }
}

/**
 * Require a seller authenticated by `Authorization: Bearer <access token>`.
 * 401 without a valid token, 403 for non-sellers, 503 when Supabase is not configured.
 */
export async function requireMobileUser(
  request: NextRequest | Request
): Promise<MobileGuardResult<MobileAuthContext>> {
  const token = bearerFromRequest(request)
  if (!token) {
    return { ok: false, response: mobileError(401, 'AUTHENTICATION_ERROR', 'Authentication required') }
  }
  const supabase = createBearerClient(token)
  if (!supabase) {
    console.error('[mobile/auth] Supabase URL / anon key are not configured')
    return { ok: false, response: mobileError(503, 'CONFIGURATION_ERROR', 'Service unavailable') }
  }

  let userId: string | null = null
  try {
    const { data, error } = await supabase.auth.getUser(token)
    userId = !error && data?.user ? data.user.id : null
  } catch (error) {
    console.error('[mobile/auth] token check failed:', (error as Error)?.name || 'error')
  }
  if (!userId) {
    return { ok: false, response: mobileError(401, 'AUTHENTICATION_ERROR', 'Authentication required') }
  }

  const seller = await loadSellerIdentity(supabase, userId)
  if (!seller.ok) {
    return {
      ok: false,
      response:
        seller.reason === 'not_seller'
          ? mobileError(403, 'AUTHORIZATION_ERROR', 'This app is only available to sellers')
          : mobileError(503, 'SERVICE_UNAVAILABLE', 'Service unavailable'),
    }
  }

  return { ok: true, context: { supabase, userId, accessToken: token } }
}

/** Body returned by verify / refresh. Never includes anything but what the app needs. */
export interface MobileSessionPayload {
  access_token: string
  refresh_token: string
  expires_at: number | null
  user: { id: string; phone: string | null; business_name: string | null }
}

export function toSessionPayload(
  session: Session,
  businessName: string | null
): MobileSessionPayload {
  const rawPhone = session.user?.phone || ''
  const digits = rawPhone.replace(/\D/g, '')
  return {
    access_token: session.access_token,
    refresh_token: session.refresh_token,
    expires_at:
      typeof session.expires_at === 'number'
        ? session.expires_at
        : typeof session.expires_in === 'number'
          ? Math.floor(Date.now() / 1000) + session.expires_in
          : null,
    user: {
      id: session.user.id,
      phone: digits ? `+${digits}` : null,
      business_name: businessName,
    },
  }
}

/**
 * Check the freshly issued session belongs to a seller. On refusal the session is revoked
 * (best effort) so the tokens that were never returned cannot be used later either.
 */
export async function authorizeSellerSession(
  authClient: SupabaseClient,
  session: Session
): Promise<SellerIdentity> {
  const asUser = createBearerClient(session.access_token)
  if (!asUser) return { ok: false, reason: 'lookup_failed' }
  const identity = await loadSellerIdentity(asUser, session.user.id)
  if (!identity.ok) {
    try {
      // The anon client holds this session in memory (persistSession: false), so this
      // revokes exactly this session's refresh token.
      await authClient.auth.signOut({ scope: 'local' })
    } catch {
      // Ignore: the access token expires on its own; it was never returned to the caller.
    }
  }
  return identity
}

/** `98******10` style mask for logs. */
export function maskPhone(phone: string | null | undefined): string {
  const digits = (phone || '').replace(/\D/g, '')
  if (digits.length < 4) return '***'
  return `${digits.slice(0, 2)}******${digits.slice(-2)}`
}
