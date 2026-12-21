/**
 * POST /api/auth/otp/send  { phone }  ->  { sent, message, requestId }
 *
 * Mobile app sign-in, step 1: send an SMS OTP to a registered seller's phone through the
 * MSG91 edge function `otp-send` (GoTrue phone OTP no longer works on this project).
 * Unauthenticated (allowlisted in lib/middleware/path-policy.ts, POST only).
 *
 * - The phone is normalised to the bare 10-digit form auth.users stores (see toAuthPhone).
 * - Only fully registered sellers get an SMS: `otp-verify` would create an auth user for
 *   any other number. Unknown numbers get the same reply with a decoy requestId, so the
 *   endpoint cannot be used to enumerate sellers.
 * - The app must send `requestId` back to /api/auth/otp/verify.
 * - Rate limited per IP and per phone (5 / 15 min, in memory; see otp-limiter.ts) on top
 *   of MSG91's own limits.
 */
import { NextRequest } from 'next/server'
import { toAuthPhone } from '@/lib/services/seller-signup'
import { createAnonAuthClient } from '@/lib/services/mobile/auth'
import { decoyRequestId, sellerPhoneStatus, sendOtp } from '@/lib/services/mobile/msg91-otp'
import { clientIp, mobileError, mobileJson, readJsonObject } from '@/lib/services/mobile/http'
import { checkOtpLimit, hashPhone } from '@/lib/services/mobile/otp-limiter'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

const SENT = {
  sent: true,
  message: 'If this number is registered as a seller, an OTP has been sent.',
}

export async function POST(request: NextRequest) {
  const parsed = await readJsonObject(request, 4 * 1024)
  if (!parsed.ok) return parsed.response

  const phone = typeof parsed.body.phone === 'string' ? toAuthPhone(parsed.body.phone) : null
  if (!phone) {
    return mobileError(400, 'INVALID_PHONE', 'Enter a valid 10-digit Indian mobile number')
  }

  const limit = checkOtpLimit('send', clientIp(request), hashPhone(phone))
  if (!limit.allowed) {
    return mobileError(429, 'RATE_LIMIT_EXCEEDED', 'Too many OTP requests. Please try again later.', {
      'Retry-After': String(limit.retryAfterSeconds),
    })
  }

  const auth = createAnonAuthClient()
  if (!auth) {
    console.error('[auth/otp/send] Supabase URL / anon key are not configured')
    return mobileError(503, 'CONFIGURATION_ERROR', 'Service unavailable')
  }

  const status = await sellerPhoneStatus(auth, phone)
  if (status === 'lookup_failed') {
    return mobileError(503, 'SERVICE_UNAVAILABLE', 'Could not send the OTP. Please try again.')
  }
  if (status !== 'seller') {
    return mobileJson({ ...SENT, requestId: decoyRequestId() })
  }
  const sent = await sendOtp(auth, phone)
  if (!sent.ok) {
    if (sent.failure.kind === 'rate_limited') {
      return mobileError(429, 'RATE_LIMIT_EXCEEDED', 'Too many OTP requests. Please try again later.')
    }
    return mobileError(502, 'OTP_SEND_FAILED', 'Could not send the OTP. Please try again.')
  }
  return mobileJson({ ...SENT, requestId: sent.value })
}
