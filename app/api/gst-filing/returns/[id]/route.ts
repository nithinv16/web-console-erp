// @ts-nocheck
/**
 * API Route: Get Specific GST Return
 * GET /api/gst-filing/returns/[id]
 * 
 * Gets a specific GST return by ID
 */

import { NextRequest, NextResponse } from 'next/server';
import { gstFilingService } from '@/lib/services/gst-filing';
import { createClient } from '@supabase/supabase-js';

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const gstReturn = await gstFilingService.getReturnById(params.id);

    // Verify user has access to this return
    const { data: profile } = await supabase
      .from('profiles')
      .select('company_id')
      .eq('id', user.id)
      .single();

    if (profile?.company_id !== gstReturn.company_id) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    return NextResponse.json({
      success: true,
      data: gstReturn,
    });
  } catch (error: any) {
    console.error('Error getting return:', error);
    return NextResponse.json(
      { error: 'Failed to get return', details: error.message },
      { status: 500 }
    );
  }
}
