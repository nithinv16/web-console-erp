// @ts-nocheck
/**
 * API Route: Get Filing Deadlines
 * GET /api/gst-filing/deadlines
 * 
 * Gets upcoming and overdue filing deadlines
 * Requirement 5.7: Alerts 7, 3, and 1 day before deadlines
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

    const deadlines = await gstFilingService.getFilingDeadlines(profile.company_id);

    return NextResponse.json({
      success: true,
      data: deadlines,
    });
  } catch (error: any) {
    console.error('Error getting deadlines:', error);
    return NextResponse.json(
      { error: 'Failed to get deadlines', details: error.message },
      { status: 500 }
    );
  }
}
