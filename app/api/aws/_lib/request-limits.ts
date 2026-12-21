import { NextRequest, NextResponse } from 'next/server'
import { requireUser } from '@/lib/api/route-guard'
import { enforceRateLimit } from '@/lib/middleware/rate-limit'

/** Single-text cap (characters). Beyond this the provider bills per chunk. */
export const MAX_TEXT_CHARS = 10_000
/** Batch caps: item count and per-item characters. */
export const MAX_BATCH_ITEMS = 25
export const MAX_BATCH_ITEM_CHARS = 5_000
/** Request body cap, comfortably above MAX_BATCH_ITEMS * MAX_BATCH_ITEM_CHARS in UTF-8. */
const MAX_BODY_BYTES = 512 * 1024

export function badRequest(message: string): NextResponse {
  return NextResponse.json({ error: message, code: 'VALIDATION_ERROR' }, { status: 400 })
}

/**
 * Authenticate, rate limit (per user, per instance: see lib/middleware/rate-limit.ts)
 * and read a size-capped JSON object body.
 */
export async function guardAwsRequest(
  request: NextRequest,
  scope: string
): Promise<{ ok: true; userId: string; body: Record<string, any> } | { ok: false; response: NextResponse }> {
  const auth = await requireUser()
  if (!auth.ok) return auth

  const limited = await enforceRateLimit(scope, auth.context.userId, { capacity: 30 })
  if (limited) return { ok: false, response: limited }

  const declared = Number(request.headers.get('content-length') || '0')
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    return { ok: false, response: NextResponse.json({ error: 'Payload too large' }, { status: 413 }) }
  }

  let raw: string
  try {
    raw = await request.text()
  } catch {
    return { ok: false, response: badRequest('Invalid body') }
  }
  if (raw.length > MAX_BODY_BYTES) {
    return { ok: false, response: NextResponse.json({ error: 'Payload too large' }, { status: 413 }) }
  }

  try {
    const body = JSON.parse(raw)
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return { ok: false, response: badRequest('JSON object body required') }
    }
    return { ok: true, userId: auth.context.userId, body }
  } catch {
    return { ok: false, response: badRequest('Invalid JSON body') }
  }
}

/** Returns an error message, or null when `text` is a non-empty string within `max` characters. */
export function textError(text: unknown, field: string, max: number = MAX_TEXT_CHARS): string | null {
  if (typeof text !== 'string' || text.trim() === '') return `${field} is required`
  if (text.length > max) return `${field} must be at most ${max} characters`
  return null
}

/** Validates a batch of strings (or of objects via `pick`). */
export function batchError<T>(
  items: unknown,
  field: string,
  pick: (item: T) => unknown = item => item
): string | null {
  if (!Array.isArray(items) || items.length === 0) return `${field} must be a non-empty array`
  if (items.length > MAX_BATCH_ITEMS) return `Maximum ${MAX_BATCH_ITEMS} items per ${field}`
  for (const item of items) {
    const err = textError(pick(item as T), `Each ${field} item`, MAX_BATCH_ITEM_CHARS)
    if (err) return err
  }
  return null
}
