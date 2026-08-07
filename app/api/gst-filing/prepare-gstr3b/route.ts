// @ts-nocheck
/**
 * API Route: Prepare GSTR-3B
 * POST /api/gst-filing/prepare-gstr3b
 * 
 * Automatically prepares GSTR-3B return with tax liability and ITC
 * Requirement 5.3: Auto-calculate tax liability, ITC available, and payment due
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
    const { company_id, tax_period } = body;

    if (!company_id || !tax_period) {
      return NextResponse.json(
        { error: 'company_id and tax_period are required' },
        { status: 400 }
      );
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('company_id')
      .eq('id', user.id)
      .single();

    if (profile?.company_id !== company_id) {
      return NextResponse.json({ error: 'Access denied' }, { status: 403 });
    }

    const gstr3b = await gstFilingService.prepareGSTR3B(company_id, tax_period);

    return NextResponse.json({
      success: true,
      data: gstr3b,
      message: 'GSTR-3B prepared successfully',
    });
  } catch (error: any) {
    console.error('Error preparing GSTR-3B:', error);
    return NextResponse.json(
      { error: 'Failed to prepare GSTR-3B', details: error.message },
      { status: 500 }
    );
  }
}
