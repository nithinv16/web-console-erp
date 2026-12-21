/**
 * POST /api/auth/refresh  { refresh_token }
 *
 * Mobile app: trade a refresh token for a new session (Supabase rotates the refresh
 * token, so the app must store the one returned here). Unauthenticated by design (the
 * access token has usually expired); allowlisted in lib/middleware/path-policy.ts, POST
 * only. The caller must still be a seller, otherwise 403 and the new session is revoked.
 */
import { NextRequest } from 'next/server'
import {
  authorizeSellerSession,
  createAnonAuthClient,
  toSessionPayload,
} from '@/lib/services/mobile/auth'
import { clientIp, mobileError, mobileJson, readJsonObject } from '@/lib/services/mobile/http'
import { checkOtpLimit } from '@/lib/services/mobile/otp-limiter'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

// GoTrue refresh tokens are short opaque strings; anything else is rejected before the network.
const REFRESH_RE = /^[A-Za-z0-9._~+/=-]{8,2048}$/

export async function POST(request: NextRequest) {
  const parsed = await readJsonObject(request, 8 * 1024)
  if (!parsed.ok) return parsed.response

  const refreshToken =
    typeof parsed.body.refresh_token === 'string' ? parsed.body.refresh_token.trim() : ''
  if (!REFRESH_RE.test(refreshToken)) {
    return mobileError(400, 'INVALID_REQUEST', 'refresh_token is required')
  }

  // Per-IP only (no phone here). Generous: a fleet behind one NAT refreshes hourly.
  const limit = checkOtpLimit('refresh', clientIp(request), null, 60)
  if (!limit.allowed) {
    return mobileError(429, 'RATE_LIMIT_EXCEEDED', 'Too many requests. Please try again later.', {
      'Retry-After': String(limit.retryAfterSeconds),
    })
  }

  const auth = createAnonAuthClient()
  if (!auth) {
    console.error('[auth/refresh] Supabase URL / anon key are not configured')
    return mobileError(503, 'CONFIGURATION_ERROR', 'Service unavailable')
  }

  let session
  try {
    const { data, error } = await auth.auth.refreshSession({ refresh_token: refreshToken })
    if (error || !data?.session) {
      const status = (error as { status?: number } | null)?.status
      if (status && status >= 500) {
        console.error('[auth/refresh] refresh failed, status', status)
        return mobileError(502, 'REFRESH_FAILED', 'Could not refresh the session. Please try again.')
      }
      return mobileError(401, 'AUTHENTICATION_ERROR', 'Session expired. Please sign in again.')
    }
    session = data.session
  } catch (error) {
    console.error('[auth/refresh] refresh threw:', (error as Error)?.name || 'error')
    return mobileError(502, 'REFRESH_FAILED', 'Could not refresh the session. Please try again.')
  }

  const seller = await authorizeSellerSession(auth, session)
  if (!seller.ok) {
    if (seller.reason === 'not_seller') {
      return mobileError(403, 'NOT_A_SELLER', 'This app is only available to registered sellers')
    }
    return mobileError(503, 'SERVICE_UNAVAILABLE', 'Service unavailable')
  }

  return mobileJson(toSessionPayload(session, seller.businessName))
}
