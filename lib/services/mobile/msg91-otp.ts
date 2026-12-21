/**
 * Server side of the mobile-app phone sign-in (app/api/auth/otp/*), through the same
 * MSG91 edge functions the web console (lib/services/phone-otp.ts) and the DukaaOn
 * retailer app use:
 *
 *   otp-send   { phone }                   -> { requestId }
 *   otp-verify { phone, requestId, otp }   -> { session }
 *
 * GoTrue's signInWithOtp / verifyOtp no longer work for this project (its legacy SMS
 * hook answers 500), so the mobile routes cannot use them either.
 *
 * otp-verify CREATES an auth user for an unknown number, so callers must check
 * `isRegisteredSeller` first. Server-only; never logs phone numbers or codes.
 */
import { randomBytes } from 'crypto'
import type { Session, SupabaseClient } from '@supabase/supabase-js'

export type OtpFailure =
  | { kind: 'rate_limited' }
  | { kind: 'invalid_otp'; message: string }
  | { kind: 'unavailable' }

export type OtpResult<T> = { ok: true; value: T } | { ok: false; failure: OtpFailure }

/** MSG91 request ids are short alphanumeric strings; otp-verify accepts 8-64 of them. */
export const REQUEST_ID_RE = /^[A-Za-z0-9]{8,64}$/

/**
 * A request id that looks like a real one. Returned for numbers that are not registered,
 * so the send endpoint answers identically either way. otp-verify rejects it.
 */
export function decoyRequestId(): string {
  return randomBytes(12).toString('hex')
}

/**
 * True only for a fully registered seller. Fails closed: any lookup error counts as
 * "not registered" for sending, and the caller reports it as unavailable.
 */
export async function sellerPhoneStatus(
  client: SupabaseClient,
  mobile10: string
): Promise<'seller' | 'not_seller' | 'lookup_failed'> {
  const { data, error } = await client.rpc('seller_signup_phone_status', { p_phone_number: mobile10 })
  if (error || typeof data !== 'string') return 'lookup_failed'
  return data === 'seller' ? 'seller' : 'not_seller'
}

/** The functions answer `{ error, code }` with a non-2xx status; supabase-js keeps the Response on `context`. */
async function readFailure(error: unknown): Promise<{ status?: number; code?: string; message?: string }> {
  const context = (error as { context?: Response })?.context
  if (!context || typeof context.json !== 'function') return {}
  try {
    const body = await context.clone().json()
    return { status: context.status, code: body?.code, message: typeof body?.error === 'string' ? body.error : undefined }
  } catch {
    return { status: context.status }
  }
}

export async function sendOtp(client: SupabaseClient, mobile10: string): Promise<OtpResult<string>> {
  try {
    const { data, error } = await client.functions.invoke('otp-send', { body: { phone: mobile10 } })
    if (error) {
      const failure = await readFailure(error)
      if (failure.status === 429) return { ok: false, failure: { kind: 'rate_limited' } }
      console.error('[mobile/otp] otp-send failed, status', failure.status ?? 'n/a', failure.code ?? '')
      return { ok: false, failure: { kind: 'unavailable' } }
    }
    const requestId = typeof data?.requestId === 'string' ? data.requestId : ''
    if (!REQUEST_ID_RE.test(requestId)) {
      console.error('[mobile/otp] otp-send returned no request id')
      return { ok: false, failure: { kind: 'unavailable' } }
    }
    return { ok: true, value: requestId }
  } catch (error) {
    console.error('[mobile/otp] otp-send threw', (error as Error)?.name || 'error')
    return { ok: false, failure: { kind: 'unavailable' } }
  }
}

export async function verifyOtp(
  client: SupabaseClient,
  mobile10: string,
  requestId: string,
  otp: string
): Promise<OtpResult<Session>> {
  try {
    const { data, error } = await client.functions.invoke('otp-verify', {
      body: { phone: mobile10, requestId, otp },
    })
    if (error) {
      const failure = await readFailure(error)
      if (failure.status === 429) return { ok: false, failure: { kind: 'rate_limited' } }
      // 400 = wrong, expired or used code, or an unknown request id.
      if (failure.status === 400) {
        return {
          ok: false,
          failure: { kind: 'invalid_otp', message: failure.message || 'The OTP is incorrect or has expired' },
        }
      }
      console.error('[mobile/otp] otp-verify failed, status', failure.status ?? 'n/a', failure.code ?? '')
      return { ok: false, failure: { kind: 'unavailable' } }
    }
    const issued = data?.session
    if (!issued?.access_token || !issued?.refresh_token) {
      console.error('[mobile/otp] otp-verify returned no session')
      return { ok: false, failure: { kind: 'unavailable' } }
    }
    // Install it on this request's client: authorizeSellerSession revokes it through the
    // same client when the user turns out not to be a seller.
    const { data: installed, error: sessionError } = await client.auth.setSession({
      access_token: issued.access_token,
      refresh_token: issued.refresh_token,
    })
    if (sessionError || !installed.session) {
      console.error('[mobile/otp] could not install the issued session')
      return { ok: false, failure: { kind: 'unavailable' } }
    }
    return { ok: true, value: installed.session }
  } catch (error) {
    console.error('[mobile/otp] otp-verify threw', (error as Error)?.name || 'error')
    return { ok: false, failure: { kind: 'unavailable' } }
  }
}
