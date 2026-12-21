/**
 * API Route: Reconcile GSTR-2A
 * POST /api/gst-filing/reconcile-gstr2a   body: { company_id?, tax_period }
 *
 * Reconciles the uploaded GSTR-2B/2A with purchase invoices and flags mismatches. Service
 * errors keep their status (503 NOT_CONFIGURED when no GSTR-2A/2B was uploaded for the period).
 * Requirement 5.2: Match with purchase invoices and flag mismatches within 24 hours
 */
import { NextRequest, NextResponse } from 'next/server';
import { gstFilingService } from '@/lib/services/gst-filing';
import { requireCompanyAccess } from '@/lib/api/route-guard';
import { apiErrorResponse } from '@/lib/api/api-error-response';

export async function POST(request: NextRequest) {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body', code: 'VALIDATION_ERROR' }, { status: 400 });
  }

  const { company_id, tax_period } = body ?? {};
  if (typeof tax_period !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])-01$/.test(tax_period)) {
    return NextResponse.json(
      { error: 'tax_period is required in YYYY-MM-01 format', code: 'VALIDATION_ERROR' },
      { status: 400 }
    );
  }

  // Seller-scoped tenant: company_id, if supplied, must be the caller's own id.
  const auth = await requireCompanyAccess(typeof company_id === 'string' ? company_id : null);
  if (!auth.ok) return auth.response;

  try {
    const reconciliation = await gstFilingService.reconcileGSTR2A(auth.context.companyId, tax_period);
    return NextResponse.json({
      success: true,
      data: reconciliation,
      message: 'GSTR-2A reconciliation completed',
    });
  } catch (error) {
    return apiErrorResponse(error, 'Failed to reconcile GSTR-2A', 'gst-filing/reconcile-gstr2a');
  }
}
