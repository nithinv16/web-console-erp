// @ts-nocheck
/**
 * API Route: Reconcile GSTR-2A
 * POST /api/gst-filing/reconcile-gstr2a
 * 
 * Reconciles GSTR-2A with purchase invoices and flags mismatches
 * Requirement 5.2: Match with purchase invoices and flag mismatches within 24 hours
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

    const reconciliation = await gstFilingService.reconcileGSTR2A(company_id, tax_period);

    return NextResponse.json({
      success: true,
      data: reconciliation,
      message: 'GSTR-2A reconciliation completed',
    });
  } catch (error: any) {
    console.error('Error reconciling GSTR-2A:', error);
    return NextResponse.json(
      { error: 'Failed to reconcile GSTR-2A', details: error.message },
      { status: 500 }
    );
  }
}
