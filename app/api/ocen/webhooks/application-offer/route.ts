import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase'
import {
  OCEN_REQUEST_ID_PATTERN,
  finiteNonNegative,
  readJsonObject,
  requireOcenWebhookSecret,
} from '../../_lib/webhook-auth'

/**
 * POST /api/ocen/webhooks/application-offer
 * Lender callback carrying a loan offer. Authenticated by `x-ocen-webhook-secret`.
 */
export async function POST(req: Request) {
  const authError = requireOcenWebhookSecret(req)
  if (authError) return authError

  try {
    const body = await readJsonObject(req)
    if (!body) {
      return NextResponse.json({ error: 'Invalid JSON body', code: 'VALIDATION_ERROR' }, { status: 400 })
    }

    const requestId = body.requestId
    const offer = body.offer
    if (typeof requestId !== 'string' || !OCEN_REQUEST_ID_PATTERN.test(requestId)) {
      return NextResponse.json({ error: 'Invalid requestId', code: 'VALIDATION_ERROR' }, { status: 400 })
    }
    if (!offer || typeof offer !== 'object' || Array.isArray(offer)) {
      return NextResponse.json({ error: 'Missing offer', code: 'VALIDATION_ERROR' }, { status: 400 })
    }

    const o = offer as Record<string, unknown>
    const principal = finiteNonNegative(o.principal, 1e10)
    const rateAnnual = finiteNonNegative(o.rateAnnual, 100)
    const tenureMonths = finiteNonNegative(o.tenureMonths, 600)
    const fees = finiteNonNegative(o.fees ?? 0, 1e9)
    const lenderId = o.lenderId === undefined || o.lenderId === null ? null : o.lenderId

    if (principal === null || principal === 0 || rateAnnual === null || tenureMonths === null ||
        !Number.isInteger(tenureMonths) || tenureMonths === 0 || fees === null) {
      return NextResponse.json({ error: 'Invalid offer terms', code: 'VALIDATION_ERROR' }, { status: 400 })
    }
    if (lenderId !== null && (typeof lenderId !== 'string' || !/^[A-Za-z0-9._:-]{1,128}$/.test(lenderId))) {
      return NextResponse.json({ error: 'Invalid lenderId', code: 'VALIDATION_ERROR' }, { status: 400 })
    }

    // NOTE: runs without a service-role client, so the insert is subject to RLS.
    const supabase = createClient()
    const { error } = await supabase.from('loan_offers').insert({
      request_id: requestId,
      lender_id: lenderId,
      principal,
      rate_annual: rateAnnual,
      tenure_months: tenureMonths,
      fees,
      status: 'offered',
      created_at: new Date().toISOString(),
    })

    if (error) {
      if ((error as { code?: string }).code === '42P01') {
        return NextResponse.json({ success: true }, { status: 200 })
      }
      console.error('[ocen-webhook] application-offer insert failed:', error)
      return NextResponse.json({ error: 'Failed to record offer', code: 'DATABASE_ERROR' }, { status: 500 })
    }

    return NextResponse.json({ success: true }, { status: 200 })
  } catch (err) {
    console.error('[ocen-webhook] application-offer error:', err)
    return NextResponse.json({ error: 'Server error', code: 'INTERNAL_ERROR' }, { status: 500 })
  }
}
