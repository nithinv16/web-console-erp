/**
 * POST /api/auth/otp/verify  { phone, token, requestId }
 *
 * Mobile app sign-in, step 2: check the SMS OTP with the MSG91 edge function `otp-verify`
 * and return the Supabase session it issues. `requestId` is the one /api/auth/otp/send
 * returned. Unauthenticated (allowlisted in lib/middleware/path-policy.ts, POST only).
 *
 * Returns { access_token, refresh_token, expires_at, user: { id, phone, business_name } }
 * only for sellers (profiles.role seller/wholesaler/manufacturer with a seller_details
 * row). Anyone else gets 403 and no tokens; their new session is revoked.
 *
 * otp-verify signs the user in by rotating a one-time password, which revokes the
 * user's other sessions: signing in on the phone signs the same number out of the web
 * console, and the other way round.
 */
import { NextRequest } from 'next/server'
import { toAuthPhone } from '@/lib/services/seller-signup'
import {
  authorizeSellerSession,
  createAnonAuthClient,
  toSessionPayload,
} from '@/lib/services/mobile/auth'
import { REQUEST_ID_RE, sellerPhoneStatus, verifyOtp } from '@/lib/services/mobile/msg91-otp'
import { clientIp, mobileError, mobileJson, readJsonObject } from '@/lib/services/mobile/http'
import { checkOtpLimit, hashPhone } from '@/lib/services/mobile/otp-limiter'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const OTP_RE = /^\d{4,9}$/

export async function POST(request: NextRequest) {
  const parsed = await readJsonObject(request, 4 * 1024)
  if (!parsed.ok) return parsed.response

  const phone = typeof parsed.body.phone === 'string' ? toAuthPhone(parsed.body.phone) : null
  const token = typeof parsed.body.token === 'string' ? parsed.body.token.trim() : ''
  const requestId = typeof parsed.body.requestId === 'string' ? parsed.body.requestId.trim() : ''
  if (!phone) {
    return mobileError(400, 'INVALID_PHONE', 'Enter a valid 10-digit Indian mobile number')
  }
  if (!OTP_RE.test(token)) {
    return mobileError(400, 'INVALID_OTP', 'Enter the OTP sent to your phone')
  }
  if (!REQUEST_ID_RE.test(requestId)) {
    return mobileError(400, 'OTP_EXPIRED', 'Verification code has expired. Please request a new one.')
  }

  // Brute-force guard (per IP and per phone); Supabase Auth also limits verify attempts.
  const limit = checkOtpLimit('verify', clientIp(request), hashPhone(phone), 10)
  if (!limit.allowed) {
    return mobileError(429, 'RATE_LIMIT_EXCEEDED', 'Too many attempts. Please try again later.', {
      'Retry-After': String(limit.retryAfterSeconds),
    })
  }

  const auth = createAnonAuthClient()
  if (!auth) {
    console.error('[auth/otp/verify] Supabase URL / anon key are not configured')
    return mobileError(503, 'CONFIGURATION_ERROR', 'Service unavailable')
  }

  // otp-verify would create an auth user for an unregistered number: refuse it here.
  const status = await sellerPhoneStatus(auth, phone)
  if (status === 'lookup_failed') {
    return mobileError(503, 'SERVICE_UNAVAILABLE', 'Service unavailable')
  }
  if (status !== 'seller') {
    // Same answer as a wrong code: a decoy requestId from /send must not reveal anything.
    return mobileError(401, 'INVALID_OTP', 'The OTP is incorrect or has expired')
  }
  const verified = await verifyOtp(auth, phone, requestId, token)
  if (!verified.ok) {
    if (verified.failure.kind === 'rate_limited') {
      return mobileError(429, 'RATE_LIMIT_EXCEEDED', 'Too many attempts. Please try again later.')
    }
    if (verified.failure.kind === 'invalid_otp') {
      return mobileError(401, 'INVALID_OTP', verified.failure.message)
    }
    return mobileError(502, 'OTP_VERIFY_FAILED', 'Could not verify the OTP. Please try again.')
  }
  const session = verified.value
  const seller = await authorizeSellerSession(auth, session)
  if (!seller.ok) {
    if (seller.reason === 'not_seller') {
      return mobileError(403, 'NOT_A_SELLER', 'This app is only available to registered sellers')
    }
    return mobileError(503, 'SERVICE_UNAVAILABLE', 'Service unavailable')
  }

  return mobileJson(toSessionPayload(session, seller.businessName))
}
