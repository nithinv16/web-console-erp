/**
 * Map a service error to an HTTP response.
 *
 *  - ApiError with a 4xx status, 501 NOT_IMPLEMENTED or 503 NOT_CONFIGURED: the
 *    service's own status and message (those messages are written for the user, e.g.
 *    "GST portal filing is not integrated; file on gst.gov.in and record the ARN").
 *  - Any other ApiError (database / internal 5xx) or unknown error: `fallbackMessage`
 *    with 500 (or the ApiError's 5xx status). `details` are never echoed because they
 *    can carry raw database errors.
 */
import { NextResponse } from 'next/server'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

function isUserFacing(error: ApiError): boolean {
  if (error.statusCode >= 400 && error.statusCode < 500) return true
  return error.code === ErrorCode.NOT_CONFIGURED || error.code === ErrorCode.NOT_IMPLEMENTED
}

export function apiErrorResponse(error: unknown, fallbackMessage: string, logTag: string): NextResponse {
  if (error instanceof ApiError) {
    if (isUserFacing(error)) {
      return NextResponse.json({ error: error.message, code: error.code }, { status: error.statusCode })
    }
    console.error(`[${logTag}]`, error.code, error.message)
    const status = error.statusCode >= 500 && error.statusCode < 600 ? error.statusCode : 500
    return NextResponse.json({ error: fallbackMessage, code: error.code }, { status })
  }

  console.error(`[${logTag}]`, error instanceof Error ? error.message : error)
  return NextResponse.json({ error: fallbackMessage, code: ErrorCode.INTERNAL_ERROR }, { status: 500 })
}
