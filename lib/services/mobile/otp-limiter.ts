/**
 * Fixed-window limiter for the unauthenticated OTP endpoints (app/api/auth/otp/*).
 *
 * erp_rate_limit_hit() cannot be used here: it keys on auth.uid() and there is no user yet.
 * So this keeps counters in this server instance's memory, keyed per client IP and per
 * phone number (the phone is hashed so the map never holds raw numbers).
 *
 * LIMITATION: per instance. With several instances / serverless cold starts the effective
 * limit is N per window per instance. Supabase Auth applies its own SMS / verify rate
 * limits on top (project Auth settings), which are global.
 */
import { createHash } from 'crypto'

export interface OtpLimitResult {
  allowed: boolean
  retryAfterSeconds: number
}

interface Window {
  count: number
  resetAt: number
}

const MAX_KEYS = 20_000
const windows = new Map<string, Window>()

function prune(now: number): void {
  if (windows.size < MAX_KEYS) return
  windows.forEach((w, key) => {
    if (w.resetAt <= now) windows.delete(key)
  })
  const keys = Array.from(windows.keys())
  for (let i = 0; windows.size >= MAX_KEYS && i < keys.length; i++) windows.delete(keys[i])
}

function hit(key: string, limit: number, windowMs: number, now: number): OtpLimitResult {
  let w = windows.get(key)
  if (!w || w.resetAt <= now) {
    prune(now)
    w = { count: 0, resetAt: now + windowMs }
    windows.set(key, w)
  }
  if (w.count >= limit) {
    return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((w.resetAt - now) / 1000)) }
  }
  w.count += 1
  return { allowed: true, retryAfterSeconds: 0 }
}

export function hashPhone(e164: string): string {
  return createHash('sha256').update(e164).digest('hex').slice(0, 32)
}

/**
 * Count one attempt for both the IP and the phone; refused when either is over `limit`
 * within `windowMs` (default 5 per 15 minutes). Both counters advance only when allowed.
 */
export function checkOtpLimit(
  scope: 'send' | 'verify' | 'refresh',
  ip: string,
  phoneKey: string | null,
  limit = 5,
  windowMs = 15 * 60_000
): OtpLimitResult {
  const now = Date.now()
  const ipKey = `${scope}:ip:${ip}`
  const phoneMapKey = phoneKey ? `${scope}:phone:${phoneKey}` : null

  // Peek first so a refusal on one key does not consume the other.
  for (const key of [ipKey, phoneMapKey]) {
    if (!key) continue
    const w = windows.get(key)
    if (w && w.resetAt > now && w.count >= limit) {
      return { allowed: false, retryAfterSeconds: Math.max(1, Math.ceil((w.resetAt - now) / 1000)) }
    }
  }
  hit(ipKey, limit, windowMs, now)
  if (phoneMapKey) hit(phoneMapKey, limit, windowMs, now)
  return { allowed: true, retryAfterSeconds: 0 }
}

/** Test helper. */
export function __resetOtpLimits(): void {
  windows.clear()
}
