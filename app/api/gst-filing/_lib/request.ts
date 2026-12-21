import { NextRequest, NextResponse } from 'next/server'

/** GST tax periods are stored as the first day of the month. */
export const TAX_PERIOD_PATTERN = /^\d{4}-(0[1-9]|1[0-2])-01$/
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export function validationError(message: string): NextResponse {
  return NextResponse.json({ error: message, code: 'VALIDATION_ERROR' }, { status: 400 })
}

export async function readJsonObject(
  request: NextRequest
): Promise<{ ok: true; body: Record<string, any> } | { ok: false; response: NextResponse }> {
  try {
    const parsed = await request.json()
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, response: validationError('JSON object body required') }
    }
    return { ok: true, body: parsed }
  } catch {
    return { ok: false, response: validationError('Invalid JSON body') }
  }
}

/**
 * The tenant is the authenticated seller. A company_id in the request is accepted only
 * when it IS the caller (legacy clients send it); anything else is refused.
 */
export function companyMismatch(requested: unknown, userId: string): NextResponse | null {
  if (requested === undefined || requested === null || requested === '') return null
  if (requested === userId) return null
  return NextResponse.json(
    { error: 'Requested company does not belong to the current user', code: 'AUTHORIZATION_ERROR' },
    { status: 403 }
  )
}
