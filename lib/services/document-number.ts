/**
 * Atomic document numbering.
 *
 * Replaces the `count(*) + 1` / "last number + 1" pattern, which hands out
 * duplicate numbers under concurrency, reuses numbers after deletes and
 * resets on the calendar year instead of the Indian financial year.
 *
 * Numbers come from the `erp_next_document_number(p_seller_id, p_doc_type,
 * p_prefix, p_period)` SQL function, which increments a row in
 * `erp_document_sequences` with INSERT ... ON CONFLICT DO UPDATE and is
 * therefore atomic. The period is the financial-year label (e.g. '2026-27',
 * FY starting 1 April, evaluated in Asia/Kolkata), so the result looks like
 * `QT-2026-27-0001`.
 *
 * The SQL function enforces `p_seller_id = auth.uid()` for normal users, so
 * pass the seller's user id and a client that carries the user's session (or
 * a service-role client in trusted server code).
 */
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { financialYearOf } from '@/lib/utils/date-ist'

/** Minimal shape of a Supabase client needed here (keeps the helper testable). */
export interface RpcClient {
  rpc: (fn: string, args?: Record<string, unknown>) => PromiseLike<{ data: unknown; error: any }>
}

export interface NextDocumentNumberOptions {
  /** Date that decides the financial year. Defaults to now (IST). */
  date?: Date | string
  /** Override the period label instead of the financial year. */
  period?: string
}

const DOC_TYPE_RE = /^[a-z0-9][a-z0-9_:.-]{0,63}$/i
const PREFIX_RE = /^[A-Z0-9][A-Z0-9/_-]{0,15}$/i

export async function nextDocumentNumber(
  supabase: RpcClient | { rpc: (...args: any[]) => any },
  sellerId: string,
  docType: string,
  prefix: string,
  options: NextDocumentNumberOptions = {}
): Promise<string> {
  if (!sellerId || typeof sellerId !== 'string') {
    throw new ApiError(ErrorCode.REQUIRED_FIELD_MISSING, 'sellerId is required to allocate a document number')
  }
  if (!DOC_TYPE_RE.test(docType)) {
    throw new ApiError(ErrorCode.INVALID_INPUT, `Invalid document type '${docType}'`)
  }
  if (!PREFIX_RE.test(prefix)) {
    throw new ApiError(ErrorCode.INVALID_INPUT, `Invalid document prefix '${prefix}'`)
  }

  const period = options.period ?? financialYearOf(options.date ?? new Date()).label

  const { data, error } = await (supabase as RpcClient).rpc('erp_next_document_number', {
    p_seller_id: sellerId,
    p_doc_type: docType,
    p_prefix: prefix,
    p_period: period,
  })

  if (error) {
    const code =
      error.code === '42501' || error.code === '28000'
        ? ErrorCode.ACCESS_DENIED
        : ErrorCode.DATABASE_ERROR
    throw new ApiError(code, `Failed to allocate ${docType} number`, {
      docType,
      dbCode: error.code,
      dbMessage: error.message,
    })
  }
  if (typeof data !== 'string' || data.length === 0) {
    throw new ApiError(ErrorCode.DATABASE_ERROR, `Failed to allocate ${docType} number: empty result`, {
      docType,
    })
  }
  return data
}

/** Minimal auth surface of a Supabase client. */
export interface AuthCapableClient {
  auth: { getUser: () => PromiseLike<{ data: { user: { id: string } | null }; error: any }> }
}

/**
 * Same as nextDocumentNumber, for services that do not receive a seller id:
 * the seller is the signed-in user of the given (session-bearing) client.
 */
export async function nextDocumentNumberForCurrentUser(
  supabase: (RpcClient & AuthCapableClient) | { rpc: (...args: any[]) => any; auth: any },
  docType: string,
  prefix: string,
  options: NextDocumentNumberOptions = {}
): Promise<string> {
  const { data, error } = await (supabase as AuthCapableClient).auth.getUser()
  const userId = data?.user?.id
  if (error || !userId) {
    throw new ApiError(ErrorCode.AUTHENTICATION_ERROR, `Sign in to allocate a ${docType} number`)
  }
  return nextDocumentNumber(supabase, userId, docType, prefix, options)
}
