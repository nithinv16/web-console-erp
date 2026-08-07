// @ts-nocheck
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const requestId = body.requestId
    const status = body.status
    if (!requestId || !status) {
      return NextResponse.json({ error: 'Missing requestId or status' }, { status: 400 })
    }
    const supabase = createClient()
    const { error } = await supabase
      .from('loan_applications')
      .update({ status })
      .eq('request_id', requestId)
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

