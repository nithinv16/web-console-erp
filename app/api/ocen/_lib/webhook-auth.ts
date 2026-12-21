import { NextResponse } from 'next/server'
import { safeEqual } from '@/lib/api/route-guard'

/** Max accepted webhook body. Lender callbacks are small JSON documents. */
export const OCEN_WEBHOOK_MAX_BYTES = 64 * 1024

/** request ids are generated as `REQ-<epoch ms>` by /api/ocen/applications. */
export const OCEN_REQUEST_ID_PATTERN = /^[A-Za-z0-9_-]{1,64}$/

/**
 * Authenticate an OCEN lender callback by the shared secret in `x-ocen-webhook-secret`
 * (constant-time compare against OCEN_WEBHOOK_SECRET). Fails closed with 503 when the
 * secret is not configured.
 */
export function requireOcenWebhookSecret(req: Request): NextResponse | null {
  const configured = process.env.OCEN_WEBHOOK_SECRET
  if (!configured) {
    console.error('[ocen-webhook] OCEN_WEBHOOK_SECRET is not configured; refusing callback')
    return NextResponse.json(
      { error: 'Webhook is not configured', code: 'CONFIGURATION_ERROR' },
      { status: 503 }
    )
  }
  if (!safeEqual(req.headers.get('x-ocen-webhook-secret'), configured)) {
    return NextResponse.json(
      { error: 'Invalid webhook credentials', code: 'AUTHENTICATION_ERROR' },
      { status: 401 }
    )
  }
  return null
}

/** Read a size-capped JSON object body. Returns null on any shape/size problem. */
export async function readJsonObject(req: Request): Promise<Record<string, unknown> | null> {
  const declared = Number(req.headers.get('content-length') || '0')
  if (Number.isFinite(declared) && declared > OCEN_WEBHOOK_MAX_BYTES) return null
  const raw = await req.text()
  if (raw.length > OCEN_WEBHOOK_MAX_BYTES) return null
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null
  } catch {
    return null
  }
}

export function finiteNonNegative(value: unknown, max: number): number | null {
  const n = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= max ? n : null
}
