/**
 * API Route: Prepare GSTR-1
 * POST /api/gst-filing/prepare-gstr1   body: { tax_period: 'YYYY-MM-01', company_id? }
 *
 * Prepares (or re-prepares a draft) GSTR-1 for the authenticated seller. company_id is
 * optional and, if sent, must be the caller's own id (403 otherwise).
 * Requirement 5.1: Prepare by 10th of every month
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
    const gstr1 = await gstFilingService.prepareGSTR1(userId, tax_period);
    return NextResponse.json({ success: true, data: gstr1, message: 'GSTR-1 prepared successfully' });
  } catch (error) {
    return apiErrorResponse(error, 'Failed to prepare GSTR-1', 'gst-filing/prepare-gstr1');
  }
}
