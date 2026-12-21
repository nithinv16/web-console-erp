import { NextResponse } from 'next/server'
import { requireUser } from '@/lib/api/route-guard'
import { loadOwnedOffer } from '../../../_lib/offer-ownership'

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const auth = await requireUser()
    if (!auth.ok) return auth.response
    const { supabase, userId } = auth.context
    const { id } = await params

    const owned = await loadOwnedOffer(supabase, id, userId)
    if (!owned.ok) return owned.response
    const { offer } = owned

    if (offer.status !== 'offered') {
      return NextResponse.json(
        { error: `Offer is already ${offer.status}`, code: 'INVALID_STATE' },
        { status: 409 }
      )
    }

    const { error } = await supabase
      .from('loan_offers')
      .update({ status: 'declined' })
      .eq('id', offer.id)
      .eq('status', 'offered')
    if (error) {
      console.error('[ocen] decline offer failed:', error)
      return NextResponse.json({ error: 'Failed to decline offer', code: 'DATABASE_ERROR' }, { status: 500 })
    }

    return NextResponse.json({ success: true }, { status: 200 })
  } catch (err) {
    console.error('[ocen] decline offer error:', err)
    return NextResponse.json({ error: 'Server error', code: 'INTERNAL_ERROR' }, { status: 500 })
  }
}
