/**
 * Per-user rate limiter for expensive API routes
 * (AWS Translate/Comprehend, OCR, outbound WhatsApp, AI assistant, mobile API).
 *
 * PRIMARY: `erp_rate_limit_hit(p_scope, p_limit, p_window_seconds)`
 * (supabase/migrations/20261031000002_gst_numbering_and_conversion.sql), a fixed-window
 * counter in Postgres keyed on the verified JWT subject, so the limit holds across every
 * server instance. It is called with the request-scoped client: either the one the route
 * already holds (`options.supabase`) or `createClient()` from '@/lib/supabase', which on the
 * server sends the current request's access token.
 *
 * FALLBACK: when the RPC is unavailable (migration not applied, network error, no session,
 * timeout) the in-memory token bucket below is used and the failure is logged once per
 * process. That bucket only counts per instance — it bounds abuse from one session but is
 * not a global quota. Rate limiting never fails a request on its own errors.
 *
 * Token-bucket options map onto the window as: limit = capacity, window = time to refill
 * the whole bucket (capacity / refillPerMinute minutes).
 */

import { NextResponse } from 'next/server'

export interface RateLimitOptions {
  /** Bucket size, i.e. the burst allowed. Default 30. */
  capacity?: number
  /** Tokens added per minute. Default = capacity (so 30 req/min sustained). */
  refillPerMinute?: number
  /**
   * Request-scoped Supabase client to call erp_rate_limit_hit with. Omit to use
   * createClient() from '@/lib/supabase' (carries the current request's session).
   */
  supabase?: { rpc: (fn: string, args: Record<string, unknown>) => any } | null
}

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  /** Seconds until one token is available (0 when allowed). */
  retryAfterSeconds: number
}

/* ------------------------------------------------------------------ *
 * Scope names
 * ------------------------------------------------------------------ */

/** What erp_rate_limit_hit accepts. */
export const RATE_LIMIT_SCOPE_PATTERN = /^[a-z0-9:_./-]{1,64}$/

/**
 * Normalise a scope name to ^[a-z0-9:_./-]{1,64}$: lower-case, any other character → '-',
 * truncated to 64. Existing scopes ('aws-translate', 'whatsapp-send', ...) are unchanged.
 */
export function sanitizeRateLimitScope(scope: string): string {
  const cleaned = String(scope ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9:_./-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
  return cleaned || 'default'
}

/* ------------------------------------------------------------------ *
 * In-memory fallback (per instance)
 * ------------------------------------------------------------------ */

interface Bucket {
  tokens: number
  updatedAt: number
}

const MAX_BUCKETS = 10_000
const buckets = new Map<string, Bucket>()

function prune(now: number, refillPerMs: number, capacity: number): void {
  if (buckets.size < MAX_BUCKETS) return
  // Drop buckets that have fully refilled (idle users); then the oldest if still full.
  buckets.forEach((bucket, key) => {
    if (bucket.tokens + (now - bucket.updatedAt) * refillPerMs >= capacity) buckets.delete(key)
  })
  // Map iteration order is insertion order, so the first keys are the oldest buckets.
  const keys = Array.from(buckets.keys())
  for (let i = 0; buckets.size >= MAX_BUCKETS && i < keys.length; i++) {
    buckets.delete(keys[i])
  }
}

function normalise(options: RateLimitOptions): { capacity: number; refillPerMinute: number } {
  const capacity = Math.max(1, Math.floor(options.capacity ?? 30))
  const refillPerMinute = Math.max(1, options.refillPerMinute ?? capacity)
  return { capacity, refillPerMinute }
}

/**
 * Consume one token for `scope:userId` in this instance's memory. Never throws.
 */
export function checkRateLimit(
  scope: string,
  userId: string,
  options: RateLimitOptions = {}
): RateLimitResult {
  const { capacity, refillPerMinute } = normalise(options)
  const refillPerMs = refillPerMinute / 60_000
  const now = Date.now()
  const key = `${sanitizeRateLimitScope(scope)}:${userId}`

  let bucket = buckets.get(key)
  if (!bucket) {
    prune(now, refillPerMs, capacity)
    bucket = { tokens: capacity, updatedAt: now }
    buckets.set(key, bucket)
  } else {
    bucket.tokens = Math.min(capacity, bucket.tokens + (now - bucket.updatedAt) * refillPerMs)
    bucket.updatedAt = now
  }

  if (bucket.tokens >= 1) {
    bucket.tokens -= 1
    return { allowed: true, remaining: Math.floor(bucket.tokens), retryAfterSeconds: 0 }
  }

  return {
    allowed: false,
    remaining: 0,
    retryAfterSeconds: Math.max(1, Math.ceil((1 - bucket.tokens) / refillPerMs / 1000)),
  }
}

/* ------------------------------------------------------------------ *
 * Shared limiter (Postgres)
 * ------------------------------------------------------------------ */

const RPC_TIMEOUT_MS = 2_000
/** After "function does not exist", stop asking for a while instead of paying a round trip per request. */
const MISSING_RPC_BACKOFF_MS = 5 * 60_000
const MISSING_RPC_CODES = new Set(['PGRST202', '42883'])
let fallbackLogged = false
let sharedDisabledUntil = 0

function logFallbackOnce(reason: unknown): void {
  if (fallbackLogged) return
  fallbackLogged = true
  const detail =
    reason && typeof reason === 'object'
      ? (reason as { code?: string; message?: string }).code || (reason as { message?: string }).message
      : String(reason)
  console.warn(
    '[rate-limit] erp_rate_limit_hit unavailable; using the per-instance in-memory limiter.',
    detail
  )
}

/** limit/window for the shared counter, within the RPC's accepted ranges. */
export function windowFor(options: RateLimitOptions): { limit: number; windowSeconds: number } {
  const { capacity, refillPerMinute } = normalise(options)
  const limit = Math.min(100_000, capacity)
  const windowSeconds = Math.min(86_400, Math.max(1, Math.ceil((capacity / refillPerMinute) * 60)))
  return { limit, windowSeconds }
}

async function defaultClient(): Promise<RateLimitOptions['supabase']> {
  const mod = await import('@/lib/supabase')
  return mod.createClient() as unknown as RateLimitOptions['supabase']
}

/**
 * Count one hit in the shared limiter. Returns null when it could not be consulted, so the
 * caller falls back to memory.
 */
async function checkSharedRateLimit(
  scope: string,
  options: RateLimitOptions
): Promise<RateLimitResult | null> {
  if (Date.now() < sharedDisabledUntil) return null
  const { limit, windowSeconds } = windowFor(options)
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const client = options.supabase ?? (await defaultClient())
    if (!client || typeof client.rpc !== 'function') {
      logFallbackOnce('no supabase client')
      return null
    }

    const call = Promise.resolve(
      client.rpc('erp_rate_limit_hit', {
        p_scope: scope,
        p_limit: limit,
        p_window_seconds: windowSeconds,
      })
    )
    const timeout = new Promise<{ data: null; error: { message: string } }>(resolve => {
      timer = setTimeout(() => resolve({ data: null, error: { message: 'timeout' } }), RPC_TIMEOUT_MS)
    })
    const { data, error } = (await Promise.race([call, timeout])) as { data: any; error: any }

    if (error) {
      if (MISSING_RPC_CODES.has(String(error.code ?? ''))) {
        sharedDisabledUntil = Date.now() + MISSING_RPC_BACKOFF_MS
      }
      logFallbackOnce(error)
      return null
    }
    if (!data || typeof data !== 'object' || typeof data.allowed !== 'boolean') {
      logFallbackOnce('unexpected response shape')
      return null
    }

    return {
      allowed: data.allowed,
      remaining: Math.max(0, Number(data.remaining) || 0),
      retryAfterSeconds: data.allowed ? 0 : Math.max(1, Math.ceil(Number(data.retry_after) || 1)),
    }
  } catch (error) {
    logFallbackOnce(error)
    return null
  } finally {
    if (timer) clearTimeout(timer)
  }
}

/**
 * Returns a 429 response (with Retry-After) when the caller is over the limit, otherwise
 * null.
 *
 *   const limited = await enforceRateLimit('aws-translate', userId)
 *   if (limited) return limited
 */
export async function enforceRateLimit(
  scope: string,
  userId: string,
  options: RateLimitOptions = {}
): Promise<NextResponse | null> {
  const safeScope = sanitizeRateLimitScope(scope)
  const result =
    (await checkSharedRateLimit(safeScope, options)) ?? checkRateLimit(safeScope, userId, options)
  if (result.allowed) return null

  return NextResponse.json(
    {
      error: 'Too many requests. Please slow down and try again shortly.',
      code: 'RATE_LIMIT_EXCEEDED',
      retryAfter: result.retryAfterSeconds,
    },
    { status: 429, headers: { 'Retry-After': String(result.retryAfterSeconds) } }
  )
}

/** Test helper. */
export function __resetRateLimits(): void {
  buckets.clear()
  fallbackLogged = false
  sharedDisabledUntil = 0
}
