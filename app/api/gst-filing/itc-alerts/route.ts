// @ts-nocheck
/**
 * API Route: Get ITC Mismatch Alerts
 * GET /api/gst-filing/itc-alerts
 * 
 * Gets ITC mismatch alerts exceeding threshold
 * Requirement 5.8: Alert when mismatch exceeds ₹10,000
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
    const taxPeriod = searchParams.get('tax_period');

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

    if (!taxPeriod) {
      return NextResponse.json(
        { error: 'tax_period query parameter is required' },
        { status: 400 }
      );
    }

    const alerts = await gstFilingService.checkITCMismatches(profile.company_id, taxPeriod);

    return NextResponse.json({
      success: true,
      data: alerts,
    });
  } catch (error: any) {
    console.error('Error getting ITC alerts:', error);
    return NextResponse.json(
      { error: 'Failed to get ITC alerts', details: error.message },
      { status: 500 }
    );
  }
}
