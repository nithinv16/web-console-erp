// @ts-nocheck
/**
 * GST Mismatch Export API
 * 
 * Task: 22.6 - Categorize GST mismatches
 * Requirements: 23.6
 * 
 * Export categorized mismatches to CSV format
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { 
  GSTMismatchCategorizer,
  type CategorizedMismatch,
  type MismatchCategory,
  type MismatchSeverity,
  type ResolutionStatus,
} from '@/lib/services/reconciliation/gst-mismatch-categorizer';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

/**
 * GET /api/gst-reconciliation/mismatches/export
 * Export mismatches to CSV
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const companyId = searchParams.get('companyId');
    const taxPeriod = searchParams.get('taxPeriod');
    const reconciliationId = searchParams.get('reconciliationId');
    const category = searchParams.get('category') as MismatchCategory | null;
    const severity = searchParams.get('severity') as MismatchSeverity | null;
    const status = searchParams.get('status') as ResolutionStatus | null;
    const format = searchParams.get('format') || 'csv';

    if (!companyId) {
      return NextResponse.json(
        { error: 'Company ID is required' },
        { status: 400 }
      );
    }

    // Build query
    let query = supabase
      .from('gst_categorized_mismatches')
      .select('*')
      .eq('company_id', companyId);

    if (taxPeriod) {
      query = query.eq('tax_period', taxPeriod);
    }
    if (reconciliationId) {
      query = query.eq('reconciliation_id', reconciliationId);
    }
    if (category) {
      query = query.eq('category', category);
    }
    if (severity) {
      query = query.eq('severity', severity);
    }
    if (status) {
      query = query.eq('resolution_status', status);
    }

    query = query
      .order('severity', { ascending: true })
      .order('total_difference', { ascending: false });

    const { data: mismatches, error } = await query;

    if (error) {
      console.error('Error fetching mismatches for export:', error);
      return NextResponse.json(
        { error: 'Failed to fetch mismatches' },
        { status: 500 }
      );
    }

    const categorizer = new GSTMismatchCategorizer();

    if (format === 'csv') {
      const csv = categorizer.exportToCSV(mismatches as CategorizedMismatch[]);
      
      return new NextResponse(csv, {
        headers: {
          'Content-Type': 'text/csv',
          'Content-Disposition': `attachment; filename="gst-mismatches-${taxPeriod || 'all'}.csv"`,
        },
      });
    }

    // JSON format
    return NextResponse.json({
      success: true,
      data: mismatches,
      summary: categorizer.generateSummary(mismatches as CategorizedMismatch[]),
    });
  } catch (error) {
    console.error('Error in GET /api/gst-reconciliation/mismatches/export:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
