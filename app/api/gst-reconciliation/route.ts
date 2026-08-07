// @ts-nocheck
/**
 * GST Reconciliation API Route
 * 
 * Provides endpoints for GST reconciliation between GSTR-2A/2B and purchase invoices.
 * 
 * Task: 22.5 - Implement GST reconciliation
 * Requirements: 23.5
 */

import { NextRequest, NextResponse } from 'next/server';
import { 
  gstReconciliationService, 
  reconcileGST,
  type GSTRType,
  type GSTReconciliationConfig 
} from '@/lib/services/reconciliation/gst-reconciliation';

/**
 * POST /api/gst-reconciliation
 * 
 * Perform GST reconciliation for a company and tax period
 * 
 * Request body:
 * {
 *   companyId: string,
 *   taxPeriod: string (YYYY-MM-01 format),
 *   gstrType?: 'GSTR2A' | 'GSTR2B' (default: 'GSTR2B'),
 *   config?: Partial<GSTReconciliationConfig>
 * }
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { companyId, taxPeriod, gstrType = 'GSTR2B', config } = body;

    // Validate required fields
    if (!companyId) {
      return NextResponse.json(
        { error: 'Company ID is required' },
        { status: 400 }
      );
    }

    if (!taxPeriod) {
      return NextResponse.json(
        { error: 'Tax period is required (format: YYYY-MM-01)' },
        { status: 400 }
      );
    }

    // Validate tax period format
    const taxPeriodRegex = /^\d{4}-\d{2}-01$/;
    if (!taxPeriodRegex.test(taxPeriod)) {
      return NextResponse.json(
        { error: 'Invalid tax period format. Use YYYY-MM-01' },
        { status: 400 }
      );
    }


    // Validate GSTR type
    if (gstrType && !['GSTR2A', 'GSTR2B'].includes(gstrType)) {
      return NextResponse.json(
        { error: 'Invalid GSTR type. Use GSTR2A or GSTR2B' },
        { status: 400 }
      );
    }

    // Perform reconciliation
    const result = await reconcileGST(
      companyId, 
      taxPeriod, 
      gstrType as GSTRType,
      config
    );

    // Save result to database
    const resultId = await gstReconciliationService.saveReconciliationResult(result);

    return NextResponse.json({
      success: true,
      resultId,
      summary: result.summary,
      itcAnalysis: result.itcAnalysis,
      processingTimeMs: result.processingTimeMs,
      // Include counts for quick reference
      counts: {
        matched: result.matched.length,
        mismatches: result.mismatches.length,
        unmatchedGSTR: result.unmatchedGSTR.length,
        unmatchedPurchases: result.unmatchedPurchases.length,
      },
      // Include alerts
      alerts: result.itcAnalysis.alerts,
    });
  } catch (error) {
    console.error('GST reconciliation error:', error);
    return NextResponse.json(
      { 
        error: 'Failed to perform GST reconciliation',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

/**
 * GET /api/gst-reconciliation
 * 
 * Get reconciliation history or specific result
 * 
 * Query params:
 * - companyId: string (required)
 * - taxPeriod?: string (optional, filter by period)
 * - resultId?: string (optional, get specific result)
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const companyId = searchParams.get('companyId');
    const taxPeriod = searchParams.get('taxPeriod');
    const resultId = searchParams.get('resultId');

    if (!companyId) {
      return NextResponse.json(
        { error: 'Company ID is required' },
        { status: 400 }
      );
    }

    // If resultId is provided, get specific result
    if (resultId) {
      const { createClient } = await import('@supabase/supabase-js');
      const supabase = createClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
      );

      const { data, error } = await supabase
        .from('gst_reconciliation_results')
        .select('*')
        .eq('id', resultId)
        .eq('company_id', companyId)
        .single();

      if (error || !data) {
        return NextResponse.json(
          { error: 'Reconciliation result not found' },
          { status: 404 }
        );
      }

      return NextResponse.json({ success: true, result: data });
    }

    // Get reconciliation history
    const { createClient } = await import('@supabase/supabase-js');
    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    );

    let query = supabase
      .from('gst_reconciliation_results')
      .select('id, tax_period, gstr_type, summary, created_at')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });

    if (taxPeriod) {
      query = query.eq('tax_period', taxPeriod);
    }

    const { data, error } = await query.limit(50);

    if (error) {
      throw error;
    }

    return NextResponse.json({
      success: true,
      results: data || [],
      count: data?.length || 0,
    });
  } catch (error) {
    console.error('Error fetching reconciliation results:', error);
    return NextResponse.json(
      { 
        error: 'Failed to fetch reconciliation results',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
