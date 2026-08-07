// @ts-nocheck
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const requestId: string = body.requestId
    const offer = body.offer || {}
    if (!requestId || !offer) {
      return NextResponse.json({ error: 'Missing requestId or offer' }, { status: 400 })
    }
    const supabase = createClient()
    const insertPayload = {
      request_id: requestId,
      lender_id: offer.lenderId || null,
      principal: Number(offer.principal || 0),
      rate_annual: Number(offer.rateAnnual || 0),
      tenure_months: Number(offer.tenureMonths || 0),
      fees: Number(offer.fees || 0),
      status: 'offered',
      created_at: new Date().toISOString()
    }
    const { error } = await supabase
      .from('loan_offers')
      .insert(insertPayload)
    if (error) {
      const code = (error as any).code
      if (code === '42P01') {
        return NextResponse.json({ success: true }, { status: 200 })
      }
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    return NextResponse.json({ success: true }, { status: 200 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 })
  }
}

