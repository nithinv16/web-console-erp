// @ts-nocheck
/**
 * API Route: Reject Return
 * POST /api/gst-filing/reject
 * 
 * CA rejects GST return with reason
 * Requirement 5.6: Show reasons for rejection
 */

import { NextRequest, NextResponse } from 'next/server';
import { gstFilingService } from '@/lib/services/gst-filing';
import { createClient } from '@supabase/supabase-js';

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const { return_id, reason } = body;

    if (!return_id || !reason) {
      return NextResponse.json(
        { error: 'return_id and reason are required' },
        { status: 400 }
      );
    }

    const { data: caPartner } = await supabase
      .from('ca_partners')
      .select('id')
      .eq('id', user.id)
      .single();

    if (!caPartner) {
      return NextResponse.json(
        { error: 'Only CAs can reject returns' },
        { status: 403 }
      );
    }

    const gstReturn = await gstFilingService.rejectReturn(return_id, user.id, reason);

    return NextResponse.json({
      success: true,
      data: gstReturn,
      message: 'Return rejected',
    });
  } catch (error: any) {
    console.error('Error rejecting return:', error);
    return NextResponse.json(
      { error: 'Failed to reject return', details: error.message },
      { status: 500 }
    );
  }
}
