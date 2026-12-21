/**
 * Response / request helpers shared by app/api/mobile/* and app/api/auth/{otp,refresh}.
 *
 * Errors are `{ error: <generic message>, code: <CODE> }`. Database / GoTrue messages are
 * never echoed (they can carry ids, constraint names and SQL fragments); only the
 * SQLSTATE / error code is logged.
 */
import { NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { enforceRateLimit, type RateLimitOptions } from '@/lib/middleware/rate-limit'

const NO_STORE = { 'Cache-Control': 'no-store' }

export function mobileJson(
  body: unknown,
  status = 200,
  headers: Record<string, string> = {}
): NextResponse {
  return NextResponse.json(body, { status, headers: { ...NO_STORE, ...headers } })
}

export function mobileError(
  status: number,
  code: string,
  message: string,
  headers: Record<string, string> = {}
): NextResponse {
  return mobileJson({ error: message, code }, status, headers)
}

/**
 * Per-user rate limit through the shared limiter (lib/middleware/rate-limit.ts:
 * erp_rate_limit_hit keyed on the JWT subject, in-memory fallback). `supabase` is the
 * caller's bearer client so the shared counter sees the mobile user's token.
 */
export async function limitMobile(
  scope: string,
  userId: string,
  options: RateLimitOptions,
  supabase?: SupabaseClient
): Promise<NextResponse | null> {
  return (
    (await enforceRateLimit(scope, userId, {
      ...options,
      ...(supabase ? { supabase: supabase as unknown as RateLimitOptions['supabase'] } : {}),
    })) ?? null
  )
}

export const READ_LIMIT: RateLimitOptions = { capacity: 120, refillPerMinute: 120 }
export const WRITE_LIMIT: RateLimitOptions = { capacity: 60, refillPerMinute: 60 }
export const PHOTO_LIMIT: RateLimitOptions = { capacity: 30, refillPerMinute: 30 }

/**
 * Read a JSON object body with a size cap. Returns a 400/413 response instead of throwing.
 */
export async function readJsonObject(
  request: Request,
  maxBytes = 64 * 1024
): Promise<{ ok: true; body: Record<string, unknown> } | { ok: false; response: NextResponse }> {
  const declared = Number(request.headers.get('content-length') || '0')
  if (declared > maxBytes) {
    return { ok: false, response: mobileError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large') }
  }
  let text: string
  try {
    text = await request.text()
  } catch {
    return { ok: false, response: mobileError(400, 'INVALID_REQUEST', 'Request body could not be read') }
  }
  if (text.length > maxBytes) {
    return { ok: false, response: mobileError(413, 'PAYLOAD_TOO_LARGE', 'Request body is too large') }
  }
  let parsed: unknown
  try {
    parsed = text ? JSON.parse(text) : {}
  } catch {
    return { ok: false, response: mobileError(400, 'INVALID_JSON', 'Request body must be JSON') }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, response: mobileError(400, 'INVALID_REQUEST', 'Request body must be a JSON object') }
  }
  return { ok: true, body: parsed as Record<string, unknown> }
}

type DbError = { code?: string | null } | null | undefined

/**
 * Map a PostgREST / Postgres error to a generic response. `what` names the resource in the
 * message ("Order", "Visit"). Logs only the code.
 */
export function dbErrorResponse(scope: string, error: DbError, what = 'Request'): NextResponse {
  const code = error?.code || 'unknown'
  console.error(`[${scope}] database error:`, code)
  switch (code) {
    case '42501':
      return mobileError(403, 'AUTHORIZATION_ERROR', 'Access denied')
    case 'P0002':
    case '23503':
      return mobileError(422, 'REFERENCE_NOT_FOUND', 'A referenced customer, product or record was not found')
    case '22023':
    case '22P02':
    case '22003':
    case '22007':
    case '22008':
    case '23502':
    case '23514':
      return mobileError(422, 'VALIDATION_ERROR', `${what} is invalid`)
    case '23505':
      return mobileError(409, 'CONFLICT', `${what} already exists`)
    case '28000':
    case 'PGRST301':
      return mobileError(401, 'AUTHENTICATION_ERROR', 'Authentication required')
    default:
      return mobileError(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.')
  }
}

export { UUID_RE, CLIENT_ID_RE, isUuid, isClientId } from './ids'

/** Best-effort client IP for the unauthenticated OTP limiter. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  const first = forwarded?.split(',')[0]?.trim()
  return first || request.headers.get('x-real-ip')?.trim() || 'unknown'
}
