/**
 * GST Mismatch Categorization API
 * 
 * Task: 22.6 - Categorize GST mismatches
 * Requirements: 23.6
 * 
 * Endpoints:
 * - GET: Get categorized mismatches for a reconciliation
 * - POST: Categorize mismatches from reconciliation data
 * - PATCH: Update mismatch resolution status
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';
import { createClient as createSessionClient } from '@/lib/supabase';
import { 
  GSTMismatchCategorizer,
  type CategorizedMismatch,
  type MismatchCategory,
  type MismatchSeverity,
  type ResolutionStatus,
} from '@/lib/services/reconciliation/gst-mismatch-categorizer';
import { 
  GSTReconciliationService,
  type GSTR2Entry,
  type PurchaseInvoice,
} from '@/lib/services/reconciliation/gst-reconciliation';

const supabase = createSessionClient();

/**
 * GET /api/gst-reconciliation/mismatches
 * Get categorized mismatches with optional filters
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    // Tenant = the authenticated seller; a companyId in the URL must be the caller's own.
    const requestedCompanyId = searchParams.get('companyId');
    if (requestedCompanyId && requestedCompanyId !== auth.context.userId) {
      return NextResponse.json(
        { error: 'Requested company does not belong to the current user', code: 'AUTHORIZATION_ERROR' },
        { status: 403 }
      );
    }
    const companyId = auth.context.userId;
    const taxPeriod = searchParams.get('taxPeriod');
    const reconciliationId = searchParams.get('reconciliationId');
    const category = searchParams.get('category') as MismatchCategory | null;
    const severity = searchParams.get('severity') as MismatchSeverity | null;
    const status = searchParams.get('status') as ResolutionStatus | null;
    const minAmount = searchParams.get('minAmount');
    const maxAmount = searchParams.get('maxAmount');
    const supplierGstin = searchParams.get('supplierGstin');
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '50');

    if (!companyId) {
      return NextResponse.json(
        { error: 'Company ID is required' },
        { status: 400 }
      );
    }

    // Build query
    let query = supabase
      .from('gst_categorized_mismatches')
      .select('*', { count: 'exact' })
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
    if (minAmount) {
      query = query.gte('total_difference', parseFloat(minAmount));
    }
    if (maxAmount) {
      query = query.lte('total_difference', parseFloat(maxAmount));
    }

    // Apply pagination
    const offset = (page - 1) * limit;
    query = query
      .order('severity', { ascending: true })
      .order('total_difference', { ascending: false })
      .range(offset, offset + limit - 1);

    const { data: mismatches, error, count } = await query;

    if (error) {
      console.error('Error fetching mismatches:', error);
      return NextResponse.json(
        { error: 'Failed to fetch mismatches' },
        { status: 500 }
      );
    }

    // Generate summary
    const categorizer = new GSTMismatchCategorizer();
    const allMismatches = mismatches as CategorizedMismatch[];
    const summary = categorizer.generateSummary(allMismatches);

    return NextResponse.json({
      success: true,
      data: {
        mismatches: allMismatches,
        summary,
        pagination: {
          page,
          limit,
          total: count || 0,
          totalPages: Math.ceil((count || 0) / limit),
        },
      },
    });
  } catch (error) {
    console.error('Error in GET /api/gst-reconciliation/mismatches:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/gst-reconciliation/mismatches
 * Categorize mismatches from reconciliation data
 */
export async function POST(request: NextRequest) {
  try {
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    const body = await request.json();
    const { 
      companyId: requestedCompanyId, 
      taxPeriod, 
      gstrType = 'GSTR2B',
      reconciliationId,
      config,
    } = body;

    if (requestedCompanyId && requestedCompanyId !== auth.context.userId) {
      return NextResponse.json(
        { error: 'Requested company does not belong to the current user', code: 'AUTHORIZATION_ERROR' },
        { status: 403 }
      );
    }
    const companyId = auth.context.userId;

    if (!taxPeriod || !/^\d{4}-(0[1-9]|1[0-2])-01$/.test(taxPeriod)) {
      return NextResponse.json(
        { error: 'taxPeriod is required (format: YYYY-MM-01)' },
        { status: 400 }
      );
    }

    // Initialize services
    const reconciliationService = new GSTReconciliationService(config);
    const categorizer = new GSTMismatchCategorizer(config);

    // Perform reconciliation to get matched/unmatched data
    const reconciliationResult = await reconciliationService.reconcile(
      companyId,
      taxPeriod,
      gstrType
    );

    // Extract matched pairs for categorization
    const matchedPairs = reconciliationResult.matched.map(m => ({
      gstr: m.gstrEntry,
      purchase: m.purchaseInvoice,
    }));

    // Also include mismatches from reconciliation as matched pairs with differences
    const mismatchPairs = reconciliationResult.mismatches.map(m => ({
      gstr: m.gstrEntry,
      purchase: m.purchaseInvoice,
    }));

    // Combine all GSTR entries and purchase invoices
    const allGstrEntries = [
      ...reconciliationResult.matched.map(m => m.gstrEntry),
      ...reconciliationResult.mismatches.map(m => m.gstrEntry),
      ...reconciliationResult.unmatchedGSTR,
    ];

    const allPurchaseInvoices = [
      ...reconciliationResult.matched.map(m => m.purchaseInvoice),
      ...reconciliationResult.mismatches.map(m => m.purchaseInvoice),
      ...reconciliationResult.unmatchedPurchases,
    ];

    // Categorize all mismatches
    const categorizedMismatches = categorizer.categorizeMismatches(
      allGstrEntries,
      allPurchaseInvoices,
      [...matchedPairs, ...mismatchPairs],
      companyId,
      taxPeriod
    );

    // Save to database if reconciliation ID provided
    if (reconciliationId) {
      await categorizer.saveMismatches(categorizedMismatches, reconciliationId);
    }

    // Generate summary
    const summary = categorizer.generateSummary(categorizedMismatches);

    return NextResponse.json({
      success: true,
      data: {
        mismatches: categorizedMismatches,
        summary,
        reconciliationSummary: reconciliationResult.summary,
        itcAnalysis: reconciliationResult.itcAnalysis,
      },
    });
  } catch (error) {
    console.error('Error in POST /api/gst-reconciliation/mismatches:', error);
    return NextResponse.json(
      { error: 'Failed to categorize mismatches' },
      { status: 500 }
    );
  }
}

/**
 * PATCH /api/gst-reconciliation/mismatches
 * Update mismatch resolution status
 */
export async function PATCH(request: NextRequest) {
  try {
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    const body = await request.json();
    // resolved_by is the caller, never a body value.
    const { mismatchId, status, notes } = body;
    const userId = auth.context.userId;

    if (!mismatchId || !status) {
      return NextResponse.json(
        { error: 'Mismatch ID and status are required' },
        { status: 400 }
      );
    }

    const validStatuses: ResolutionStatus[] = [
      'pending', 'in_progress', 'resolved', 'accepted', 'rejected'
    ];

    if (!validStatuses.includes(status)) {
      return NextResponse.json(
        { error: `Invalid status. Must be one of: ${validStatuses.join(', ')}` },
        { status: 400 }
      );
    }

    const categorizer = new GSTMismatchCategorizer();
    await categorizer.updateResolutionStatus(mismatchId, status, notes, userId);

    // Also update the main mismatches table
    const { error } = await supabase
      .from('gst_categorized_mismatches')
      .update({
        resolution_status: status,
        resolution_notes: notes,
        resolved_by: userId,
        resolved_at: status === 'resolved' ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', mismatchId)
      .eq('company_id', userId);

    if (error) {
      console.error('Error updating mismatch status:', error);
      return NextResponse.json(
        { error: 'Failed to update mismatch status' },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: `Mismatch status updated to ${status}`,
    });
  } catch (error) {
    console.error('Error in PATCH /api/gst-reconciliation/mismatches:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
