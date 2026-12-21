/**
 * Transactional ERP command helpers.
 *
 * The functions in supabase/migrations/20260901000000_transactional_erp_commands.sql
 * perform each core business transition inside a single database transaction with
 * row locks, so concurrent callers can no longer lose updates or leave a workflow
 * half-applied.
 *
 * This module is the client-side bridge to those commands. It exists so services
 * can prefer the transactional path while still working on a database where the
 * migration has not been applied yet:
 *
 *   - If the RPC exists, its result (and its errors) are authoritative.
 *   - If the RPC is absent, `isMissingRpcError()` lets the caller fall back to the
 *     previous multi-statement implementation.
 *
 * Once the migration is deployed everywhere, the fallback branches can be deleted.
 */

import { ApiError, ErrorCode } from '@/lib/utils/errors'

/** Postgres/PostgREST codes meaning "this function is not installed". */
const MISSING_FUNCTION_CODES = new Set([
  '42883', // undefined_function
  'PGRST202', // PostgREST: no function matches the given name and arguments
])

/**
 * True when a failure means the RPC itself is unavailable, rather than the
 * business operation being rejected.
 *
 * Callers must only fall back for this case. Falling back on a genuine business
 * error would re-run the operation through the non-transactional path and could
 * apply it twice.
 */
export function isMissingRpcError(error: any): boolean {
  if (!error) return false

  const code = error.code || error?.originalError?.code
  if (code && MISSING_FUNCTION_CODES.has(String(code))) return true

  const message = String(error.message || error?.originalError?.message || '')
  return (
    /could not find the function/i.test(message) ||
    /function .* does not exist/i.test(message) ||
    /schema cache/i.test(message)
  )
}

/**
 * Map a Postgres SQLSTATE raised by the command functions onto the application's
 * error taxonomy, so callers and API routes produce correct HTTP statuses.
 */
function mapSqlState(error: any): ErrorCode {
  switch (String(error?.code)) {
    case '23514': // check_violation - business rule rejected (e.g. insufficient stock)
    case '22023': // invalid_parameter_value
    case '22004': // null_value_not_allowed
    case '42703': // undefined_column - schema drift guard
      return ErrorCode.VALIDATION_ERROR
    case 'P0002': // no_data_found
      return ErrorCode.NOT_FOUND
    case '40001': // serialization_failure - concurrent modification, retryable
    case '40P01': // deadlock_detected
      return ErrorCode.CONFLICT
    case '42501': // insufficient_privilege
      return ErrorCode.AUTHORIZATION_ERROR
    case '28000': // invalid_authorization_specification
      return ErrorCode.AUTHENTICATION_ERROR
    default:
      return ErrorCode.DATABASE_ERROR
  }
}

/** Strip the PL/pgSQL context suffix so the user-facing message stays readable. */
function cleanMessage(error: any, fallback: string): string {
  const raw = String(error?.message || '').trim()
  if (!raw) return fallback
  return raw.split('\nCONTEXT:')[0].replace(/^ERROR:\s*/, '').trim() || fallback
}

export interface ErpRpcResult<T> {
  /** False only when the RPC is not installed. Business failures throw. */
  available: boolean
  data?: T
}

/**
 * Invoke a transactional command.
 *
 * Throws a mapped ApiError for business/permission failures. Returns
 * `{ available: false }` when the function is not installed, so the caller can
 * decide whether to fall back.
 */
export async function callErpCommand<T = any>(
  supabase: any,
  fn: string,
  args: Record<string, any>
): Promise<ErpRpcResult<T>> {
  // Treat a client that cannot issue RPCs as "command unavailable" rather than
  // throwing. This keeps the caller on its fallback path instead of failing the
  // whole operation.
  if (!supabase || typeof supabase.rpc !== 'function') {
    return { available: false }
  }

  const response = await supabase.rpc(fn, args)

  if (!response || typeof response !== 'object') {
    return { available: false }
  }

  const { data, error } = response as { data?: T; error?: any }

  if (error) {
    if (isMissingRpcError(error)) {
      return { available: false }
    }

    throw new ApiError(
      mapSqlState(error),
      cleanMessage(error, `Transactional command ${fn} failed`),
      { rpc: fn, sqlState: error.code, originalError: error }
    )
  }

  return { available: true, data: data as T }
}

/**
 * Join parts into a deterministic idempotency key.
 *
 * Passing the same key to a command twice returns the FIRST result instead of
 * applying the effect again, which is what makes a client retry safe.
 *
 * WARNING: the key must contain per-intent entropy. One key = one user intent
 * (e.g. one submission of one form). A constant such as
 * `buildRequestId('create_invoice')` makes every invoice after a seller's first
 * silently return the first invoice, and a key derived only from business values
 * (`payment:invoice:date:amount`) collapses two genuine, equal payments into one.
 * Include a value that is unique per intent, e.g. `newRequestId()` generated when
 * the user starts the action and reused for automatic retries of that action.
 */
export function buildRequestId(...parts: Array<string | number | undefined | null>): string {
  return parts.filter(p => p !== undefined && p !== null && p !== '').join(':')
}

/** RFC 4122 v4 UUID, using crypto.randomUUID when available. */
export function generateUuid(): string {
  const c: any = typeof globalThis !== 'undefined' ? (globalThis as any).crypto : undefined
  if (c && typeof c.randomUUID === 'function') {
    return c.randomUUID()
  }
  const bytes = new Uint8Array(16)
  if (c && typeof c.getRandomValues === 'function') {
    c.getRandomValues(bytes)
  } else {
    for (let i = 0; i < 16; i++) bytes[i] = Math.floor(Math.random() * 256)
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * A fresh idempotency key for ONE user intent, e.g. `create_invoice:<uuid>`.
 *
 * Generate it when the user initiates the action (or when a form session
 * starts) and reuse it for retries of that same action; never per HTTP retry.
 */
export function newRequestId(prefix?: string): string {
  return buildRequestId(prefix, generateUuid())
}
