import { NextResponse } from 'next/server'

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export interface OwnedOffer {
  id: string
  request_id: string
  status: string
}

/**
 * Load an offer and prove the caller owns it: loan_offers.request_id must match a
 * loan_applications row whose created_by is the caller (set by /api/ocen/applications).
 * Returns 404 for both "missing" and "not yours", so ids cannot be probed.
 */
export async function loadOwnedOffer(
  supabase: any,
  offerId: string,
  userId: string
): Promise<{ ok: true; offer: OwnedOffer } | { ok: false; response: NextResponse }> {
  const notFound = () => ({
    ok: false as const,
    response: NextResponse.json({ error: 'Offer not found', code: 'NOT_FOUND' }, { status: 404 }),
  })

  if (!offerId || offerId.length > 64 || !(UUID_PATTERN.test(offerId) || /^[0-9]+$/.test(offerId))) {
    return notFound()
  }

  const { data: offer, error: offerErr } = await supabase
    .from('loan_offers')
    .select('id, request_id, status')
    .eq('id', offerId)
    .maybeSingle()

  if (offerErr) {
    console.error('[ocen] offer lookup failed:', offerErr)
    return {
      ok: false,
      response: NextResponse.json({ error: 'Failed to load offer', code: 'DATABASE_ERROR' }, { status: 500 }),
    }
  }
  if (!offer?.request_id) return notFound()

  const { data: application, error: appErr } = await supabase
    .from('loan_applications')
    .select('id')
    .eq('request_id', offer.request_id)
    .eq('created_by', userId)
    .maybeSingle()

  if (appErr) {
    console.error('[ocen] application ownership lookup failed:', appErr)
    return {
      ok: false,
      response: NextResponse.json({ error: 'Failed to load offer', code: 'DATABASE_ERROR' }, { status: 500 }),
    }
  }
  if (!application) return notFound()

  return { ok: true, offer: offer as OwnedOffer }
}
