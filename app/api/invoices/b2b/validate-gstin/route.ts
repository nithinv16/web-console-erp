/**
 * GSTIN Validation API Route
 *
 * POST /api/invoices/b2b/validate-gstin   body: { gstin }
 *
 * Checks GSTIN format, state code and checksum digit only. There is no GST portal
 * integration, so the response is always `verified: false`, `status: 'unverified'` and
 * `legal_name: null`; this route passes that through and never claims verification.
 */
import { NextRequest, NextResponse } from 'next/server';
import { b2bInvoiceWorkflowService } from '@/lib/services/b2b-invoice-workflow';
import { requireUser } from '@/lib/api/route-guard';
import { apiErrorResponse } from '@/lib/api/api-error-response';

export async function POST(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body', code: 'VALIDATION_ERROR' }, { status: 400 });
  }

  const gstin = body?.gstin;
  if (typeof gstin !== 'string' || !gstin.trim() || gstin.length > 32) {
    return NextResponse.json({ error: 'gstin is required', code: 'VALIDATION_ERROR' }, { status: 400 });
  }

  try {
    const validation = await b2bInvoiceWorkflowService.validateGSTINRealTime(gstin);
    return NextResponse.json({
      ...validation,
      verified: false,
      message: validation.valid
        ? 'GSTIN format and checksum are valid. Registration status was not verified with the GST portal.'
        : validation.error || 'Invalid GSTIN',
    });
  } catch (error) {
    return apiErrorResponse(error, 'Failed to validate GSTIN', 'invoices/b2b/validate-gstin');
  }
}
