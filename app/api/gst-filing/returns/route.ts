// @ts-nocheck
/**
 * API Route: Get GST Returns
 * GET /api/gst-filing/returns
 * 
 * Gets all GST returns for a company with optional filters
 * Requirement 5.6: Track filing status
 */

import { NextRequest, NextResponse } from 'next/server';
import { gstFilingService } from '@/lib/services/gst-filing';
import { createClient } from '@supabase/supabase-js';

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const returnType = searchParams.get('return_type');
    const status = searchParams.get('status');
    const fromPeriod = searchParams.get('from_period');
    const toPeriod = searchParams.get('to_period');

    const { data: profile } = await supabase
      .from('profiles')
      .select('company_id')
      .eq('id', user.id)
      .single();

    if (!profile?.company_id) {
      return NextResponse.json(
        { error: 'No company associated with user' },
        { status: 400 }
      );
    }

    const filters: any = {};
    if (returnType) filters.return_type = returnType;
    if (status) filters.status = status;
    if (fromPeriod) filters.from_period = fromPeriod;
    if (toPeriod) filters.to_period = toPeriod;

    const returns = await gstFilingService.getReturns(profile.company_id, filters);

    return NextResponse.json({
      success: true,
      data: returns,
    });
  } catch (error: any) {
    console.error('Error getting returns:', error);
    return NextResponse.json(
      { error: 'Failed to get returns', details: error.message },
      { status: 500 }
    );
  }
}
