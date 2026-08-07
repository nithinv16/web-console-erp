// @ts-nocheck
/**
 * API Route: Approve Return
 * POST /api/gst-filing/approve
 * 
 * CA approves GST return
 * Requirement 5.4: CA approval workflow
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
    const { return_id, comments } = body;

    if (!return_id) {
      return NextResponse.json(
        { error: 'return_id is required' },
        { status: 400 }
      );
    }

    // Verify user is a CA
    const { data: caPartner } = await supabase
      .from('ca_partners')
      .select('id')
      .eq('id', user.id)
      .single();

    if (!caPartner) {
      return NextResponse.json(
        { error: 'Only CAs can approve returns' },
        { status: 403 }
      );
    }

    const gstReturn = await gstFilingService.approveReturn(return_id, user.id, comments);

    return NextResponse.json({
      success: true,
      data: gstReturn,
      message: 'Return approved successfully',
    });
  } catch (error: any) {
    console.error('Error approving return:', error);
    return NextResponse.json(
      { error: 'Failed to approve return', details: error.message },
      { status: 500 }
    );
  }
}
