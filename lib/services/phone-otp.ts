/**
 * Phone OTP for the web console, through the same MSG91 edge functions the DukaaOn
 * retailer app uses (Dukaaon repo: supabase/functions/otp-send, otp-verify,
 * _shared/otpProvider.ts).
 *
 *   otp-send   { phone }                   -> { requestId }
 *   otp-verify { phone, requestId, otp }   -> { session }
 *
 * Supabase's own signInWithOtp / verifyOtp no longer work for this project: GoTrue
 * hands the code to the legacy send-SMS hook, which now fails with "Unexpected status
 * code returned from hook: 500". MSG91 generates and checks the code itself, so
 * otp-verify mints an ordinary Supabase session for the same auth user id, which we
 * install with setSession. RLS, profiles and token refresh behave as before.
 *
 * otp-send does not check whether the number has an account, and otp-verify CREATES
 * the auth user on first login. Callers that must not create accounts (login) have to
 * check `seller_signup_phone_status` before sending.
 *
 * Note: otp-verify rotates the user's password to sign in, which revokes the user's
 * other sessions, so a console login signs the same number out of the mobile app.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { indianMobileDigits } from '@/lib/services/seller-signup'

export class PhoneOtpError extends Error {
  code?: string
  status?: number
  constructor(message: string, opts: { code?: string; status?: number } = {}) {
    super(message)
    this.name = 'PhoneOtpError'
    this.code = opts.code
    this.status = opts.status
  }
}

/** The request id must survive a reload of the OTP screen, but not the browser session. */
const requestIdKey = (mobile10: string) => `dukaaon:otp_request_id:${mobile10}`

function storage(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage
  } catch {
    return null
  }
}

/**
 * supabase-js wraps non-2xx edge function replies in FunctionsHttpError and keeps the
 * Response on `context`. The functions answer `{ error, code }`; surface that message.
 */
async function toOtpError(error: unknown): Promise<PhoneOtpError> {
  const context = (error as { context?: Response })?.context
  if (context && typeof context.json === 'function') {
    try {
      const body = await context.clone().json()
      if (body?.error) return new PhoneOtpError(String(body.error), { code: body.code, status: context.status })
    } catch {
      // fall through to the generic message
    }
    return new PhoneOtpError('OTP service temporarily unavailable. Please try again.', { status: context.status })
  }
  const message = (error as Error)?.message
  return new PhoneOtpError(
    message && !/failed to send a request/i.test(message)
      ? message
      : 'Could not reach the OTP service. Check your connection and try again.',
    { code: 'network_error' }
  )
}

function requireMobile(phone: string): string {
  const mobile10 = indianMobileDigits(phone)
  if (!mobile10) throw new PhoneOtpError('Enter a valid 10-digit Indian mobile number', { code: 'invalid_phone' })
  return mobile10
}

/** Send a code. Resending simply starts a new request. */
export async function sendPhoneOtp(supabase: SupabaseClient<any, any, any>, phone: string): Promise<void> {
  const mobile10 = requireMobile(phone)
  const { data, error } = await supabase.functions.invoke('otp-send', { body: { phone: mobile10 } })
  if (error) throw await toOtpError(error)
  const requestId = typeof data?.requestId === 'string' ? data.requestId : ''
  if (!requestId) throw new PhoneOtpError('OTP service temporarily unavailable. Please try again.')
  storage()?.setItem(requestIdKey(mobile10), requestId)
}

/** Check the code and sign the browser in. Returns the signed-in user. */
export async function verifyPhoneOtp(supabase: SupabaseClient<any, any, any>, phone: string, otp: string) {
  const mobile10 = requireMobile(phone)
  const requestId = storage()?.getItem(requestIdKey(mobile10))
  if (!requestId) {
    throw new PhoneOtpError('Verification code has expired. Please request a new one.', { code: 'expired' })
  }

  const { data, error } = await supabase.functions.invoke('otp-verify', {
    body: { phone: mobile10, requestId, otp: otp.trim() },
  })
  if (error) throw await toOtpError(error)

  const issued = data?.session
  if (!issued?.access_token || !issued?.refresh_token) {
    throw new PhoneOtpError('Login failed. Please try again.')
  }
  // The code is spent on the server whatever happens next.
  storage()?.removeItem(requestIdKey(mobile10))

  const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
    access_token: issued.access_token,
    refresh_token: issued.refresh_token,
  })
  if (sessionError || !sessionData.user) {
    throw new PhoneOtpError(sessionError?.message || 'Login failed. Please try again.')
  }
  return sessionData.user
}
