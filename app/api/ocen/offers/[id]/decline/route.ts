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
    const { error } = await supabase
      .from('loan_offers')
      .update({ status: 'declined' })
      .eq('id', params.id)
    if (error) {
      const code = (error as any).code
      if (code === '42P01') return NextResponse.json({ success: true }, { status: 200 })
      return NextResponse.json({ error: error.message }, { status: 400 })
    }
    return NextResponse.json({ success: true }, { status: 200 })
  } catch (err: any) {
    return NextResponse.json({ error: err.message || 'Server error' }, { status: 500 })
  }
}
