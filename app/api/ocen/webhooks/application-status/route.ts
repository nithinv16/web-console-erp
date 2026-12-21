import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase'
import { OCEN_REQUEST_ID_PATTERN, readJsonObject, requireOcenWebhookSecret } from '../../_lib/webhook-auth'

/** Statuses a lender may report (mirrors app/finance/loans/page.tsx). */
const LENDER_STATUSES = new Set(['submitted', 'underwriting', 'approved', 'rejected', 'disbursed'])

/**
 * POST /api/ocen/webhooks/application-status
 * Lender callback. Authenticated by the `x-ocen-webhook-secret` shared secret.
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
    const status = body.status
    if (typeof requestId !== 'string' || !OCEN_REQUEST_ID_PATTERN.test(requestId)) {
      return NextResponse.json({ error: 'Invalid requestId', code: 'VALIDATION_ERROR' }, { status: 400 })
    }
    if (typeof status !== 'string' || !LENDER_STATUSES.has(status)) {
      return NextResponse.json({ error: 'Invalid status', code: 'VALIDATION_ERROR' }, { status: 400 })
    }

    // NOTE: no route uses a service-role client, so this write is subject to RLS for the
    // client's role; a lender integration needs a server-side writer to take effect.
    const supabase = createClient()
    const { error } = await supabase
      .from('loan_applications')
      .update({ status })
      .eq('request_id', requestId)

    if (error) {
      if ((error as { code?: string }).code === '42P01') {
        return NextResponse.json({ success: true }, { status: 200 })
      }
      console.error('[ocen-webhook] application-status update failed:', error)
      return NextResponse.json({ error: 'Failed to record status', code: 'DATABASE_ERROR' }, { status: 500 })
    }

    return NextResponse.json({ success: true }, { status: 200 })
  } catch (err) {
    console.error('[ocen-webhook] application-status error:', err)
    return NextResponse.json({ error: 'Server error', code: 'INTERNAL_ERROR' }, { status: 500 })
  }
}
