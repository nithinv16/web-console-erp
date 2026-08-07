// @ts-nocheck
/**
 * API Route: Submit for CA Review
 * POST /api/gst-filing/submit-for-review
 * 
 * Submits GST return for CA review
 * Requirement 5.4: Route to assigned CA partner within 2 hours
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
    const { return_id } = body;

    if (!return_id) {
      return NextResponse.json(
        { error: 'return_id is required' },
        { status: 400 }
      );
    }

    const gstReturn = await gstFilingService.submitForCAReview(return_id, user.id);

    return NextResponse.json({
      success: true,
      data: gstReturn,
      message: 'Return submitted for CA review',
    });
  } catch (error: any) {
    console.error('Error submitting for review:', error);
    return NextResponse.json(
      { error: 'Failed to submit for review', details: error.message },
      { status: 500 }
    );
  }
}
