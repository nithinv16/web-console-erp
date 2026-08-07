// @ts-nocheck
/**
 * API Route: Prepare GSTR-1
 * POST /api/gst-filing/prepare-gstr1
 * 
 * Automatically prepares GSTR-1 return for a tax period
 * Requirement 5.1: Prepare by 10th of every month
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

    // Get authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Get request body
    const body = await request.json();
    const { company_id, tax_period } = body;

    if (!company_id || !tax_period) {
      return NextResponse.json(
        { error: 'company_id and tax_period are required' },
        { status: 400 }
      );
    }

    // Verify user has access to company
    const { data: profile } = await supabase
      .from('profiles')
      .select('company_id')
      .eq('id', user.id)
      .single();

    if (profile?.company_id !== company_id) {
      return NextResponse.json(
        { error: 'Access denied to this company' },
        { status: 403 }
      );
    }

    // Prepare GSTR-1
    const gstr1 = await gstFilingService.prepareGSTR1(company_id, tax_period);

    return NextResponse.json({
      success: true,
      data: gstr1,
      message: 'GSTR-1 prepared successfully',
    });
  } catch (error: any) {
    console.error('Error preparing GSTR-1:', error);
    return NextResponse.json(
      { 
        error: 'Failed to prepare GSTR-1',
        details: error.message 
      },
      { status: 500 }
    );
  }
}
