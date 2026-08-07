// @ts-nocheck
/**
 * API Route: File Return
 * POST /api/gst-filing/file
 * 
 * Files GST return on GST portal with OTP verification
 * Requirement 5.4: File on GST portal with OTP verification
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
    const { return_id, otp } = body;

    if (!return_id || !otp) {
      return NextResponse.json(
        { error: 'return_id and otp are required' },
        { status: 400 }
      );
    }

    const gstReturn = await gstFilingService.fileReturn(return_id, otp);

    return NextResponse.json({
      success: true,
      data: gstReturn,
      message: 'Return filed successfully on GST portal',
    });
  } catch (error: any) {
    console.error('Error filing return:', error);
    return NextResponse.json(
      { error: 'Failed to file return', details: error.message },
      { status: 500 }
    );
  }
}
