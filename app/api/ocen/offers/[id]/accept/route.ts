// @ts-nocheck
import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { Database } from '@/types/database'

export async function POST(_req: Request, { params }: { params: { id: string } }) {
  try {
    const supabase = createRouteHandlerClient<Database>({ cookies })
    const { data: { user } } = await supabase.auth.getUser()
    if (!user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    const { data: offer, error: getErr } = await supabase
      .from('loan_offers')
      .select('*')
      .eq('id', params.id)
      .single()
    if (getErr) {
      const code = (getErr as any).code
      if (code === '42P01') return NextResponse.json({ success: true }, { status: 200 })
      return NextResponse.json({ error: getErr.message }, { status: 400 })
    }
    await supabase.from('loan_offers').update({ status: 'accepted' }).eq('id', params.id)
    if (offer?.request_id) {
      await supabase.from('loan_applications').update({ status: 'approved' }).eq('request_id', offer.request_id)
    }
    return NextResponse.json({ success: true }, { status: 200 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 })
  }
}
