import { NextResponse } from 'next/server'

/** Client idempotency keys: 8-128 chars of [A-Za-z0-9:_-]. */
const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9:_-]{8,128}$/

export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Read the `Idempotency-Key` header.
 *  - absent  -> { ok: true, key: null }
 *  - valid   -> { ok: true, key }
 *  - invalid -> { ok: false, response: 400 }
 *
 * The key must identify one user intent (one form submission) and be reused for
 * automatic retries of that submission, so a retried request replays the original
 * result instead of creating a second document.
 */
export function readIdempotencyKey(
  request: Request
): { ok: true; key: string | null } | { ok: false; response: NextResponse } {
  const raw = request.headers.get('idempotency-key')
  if (raw === null || raw === '') return { ok: true, key: null }
  if (!IDEMPOTENCY_KEY_PATTERN.test(raw)) {
    return {
      ok: false,
      response: NextResponse.json(
        {
          error: 'Idempotency-Key must be 8-128 characters of letters, digits, ":", "_" or "-"',
          code: 'VALIDATION_ERROR',
        },
        { status: 400 }
      ),
    }
  }
  return { ok: true, key: raw }
}

interface PgError {
  code?: string
  message?: string
  details?: string
  hint?: string
}

/** SQLSTATE -> HTTP status for errors raised by the erp_* commands. */
function statusFor(code: string | undefined): number {
  switch (code) {
    case '23514': // check / business rule violation
    case '22023': // invalid parameter value
    case '22004': // null value not allowed
    case '22P02': // invalid text representation (e.g. bad uuid)
      return 400
    case '28000':
      return 401
    case '42501':
      return 403
    case 'P0002':
      return 404
    case '40001':
      return 409
    default:
      return 500
  }
}

/**
 * Map an RPC error to a response. 4xx keep the command's own message (written for
 * users, e.g. "Payment exceeds invoice balance"), with the plpgsql CONTEXT trailer
 * removed. Everything else is logged server-side and returned as a generic message;
 * error.details / hint are never sent to the client.
 */
export function rpcErrorResponse(error: PgError, fallbackMessage: string, logLabel: string): NextResponse {
  const status = statusFor(error.code)
  if (status >= 500) {
    console.error(`[${logLabel}]`, error)
    return NextResponse.json({ error: fallbackMessage, code: 'INTERNAL_ERROR' }, { status })
  }
  // Batch errors (LOT_*) read as plain sentences; credit errors keep their code (the UI parses it).
  const message = String(error.message || fallbackMessage).split('\nCONTEXT:')[0].trim()
    .replace(/^LOT_[A-Z_]+:\s*/, '').slice(0, 300)
  return NextResponse.json({ error: message, code: error.code }, { status })
}
