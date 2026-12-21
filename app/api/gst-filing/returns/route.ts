/**
 * API Route: Get GST Returns
 * GET /api/gst-filing/returns?return_type=&status=&from_period=&to_period=
 *
 * The authenticated seller's GST returns, newest period first.
 * Requirement 5.6: Track filing status
 */
import { NextRequest, NextResponse } from 'next/server';
import { gstFilingService } from '@/lib/services/gst-filing';
import { requireUser } from '@/lib/api/route-guard';
import { apiErrorResponse } from '@/lib/api/api-error-response';
import { TAX_PERIOD_PATTERN, companyMismatch, validationError } from '../_lib/request';

const RETURN_TYPES = new Set(['GSTR1', 'GSTR2A', 'GSTR2B', 'GSTR3B', 'GSTR9', 'GSTR9C']);
const STATUSES = new Set(['draft', 'under_review', 'approved', 'filed', 'rejected']);

export async function GET(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { userId } = auth.context;

  const params = request.nextUrl.searchParams;
  const mismatch = companyMismatch(params.get('company_id') ?? params.get('companyId'), userId);
  if (mismatch) return mismatch;

  const filters: Record<string, string> = {};
  const returnType = params.get('return_type');
  const status = params.get('status');
  const fromPeriod = params.get('from_period');
  const toPeriod = params.get('to_period');

  if (returnType) {
    if (!RETURN_TYPES.has(returnType)) return validationError('Unknown return_type');
    filters.return_type = returnType;
  }
  if (status) {
    if (!STATUSES.has(status)) return validationError('Unknown status');
    filters.status = status;
  }
  if (fromPeriod) {
    if (!TAX_PERIOD_PATTERN.test(fromPeriod)) return validationError('from_period must be YYYY-MM-01');
    filters.from_period = fromPeriod;
  }
  if (toPeriod) {
    if (!TAX_PERIOD_PATTERN.test(toPeriod)) return validationError('to_period must be YYYY-MM-01');
    filters.to_period = toPeriod;
  }

  try {
    const returns = await gstFilingService.getReturns(userId, filters as any);
    return NextResponse.json({ success: true, data: returns });
  } catch (error) {
    return apiErrorResponse(error, 'Failed to get returns', 'gst-filing/returns');
  }
}
