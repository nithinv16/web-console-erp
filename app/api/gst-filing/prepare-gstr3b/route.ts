/**
 * API Route: Prepare GSTR-3B
 * POST /api/gst-filing/prepare-gstr3b   body: { tax_period: 'YYYY-MM-01', company_id? }
 *
 * Prepares GSTR-3B for the authenticated seller from its GSTR-1 and the uploaded
 * GSTR-2B/2A. company_id is optional and, if sent, must be the caller's own id.
 * Requirement 5.3: Auto-calculate tax liability, ITC available, and payment due
 */
import { NextRequest, NextResponse } from 'next/server';
import { gstFilingService } from '@/lib/services/gst-filing';
import { requireUser } from '@/lib/api/route-guard';
import { apiErrorResponse } from '@/lib/api/api-error-response';
import { TAX_PERIOD_PATTERN, companyMismatch, readJsonObject, validationError } from '../_lib/request';

export async function POST(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { userId } = auth.context;

  const parsed = await readJsonObject(request);
  if (!parsed.ok) return parsed.response;
  const { company_id, tax_period } = parsed.body;

  const mismatch = companyMismatch(company_id, userId);
  if (mismatch) return mismatch;
  if (typeof tax_period !== 'string' || !TAX_PERIOD_PATTERN.test(tax_period)) {
    return validationError('tax_period is required in YYYY-MM-01 format');
  }

  try {
    const gstr3b = await gstFilingService.prepareGSTR3B(userId, tax_period);
    return NextResponse.json({ success: true, data: gstr3b, message: 'GSTR-3B prepared successfully' });
  } catch (error) {
    return apiErrorResponse(error, 'Failed to prepare GSTR-3B', 'gst-filing/prepare-gstr3b');
  }
}
