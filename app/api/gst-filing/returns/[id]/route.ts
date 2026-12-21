/**
 * API Route: Get Specific GST Return
 * GET /api/gst-filing/returns/[id]
 *
 * A return the caller owns (company_id = caller) or is the assigned CA for (ca_id = caller).
 */
import { NextRequest, NextResponse } from 'next/server';
import { gstFilingService } from '@/lib/services/gst-filing';
import { requireUser } from '@/lib/api/route-guard';
import { apiErrorResponse } from '@/lib/api/api-error-response';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { UUID_PATTERN } from '../../_lib/request';

function notFound() {
  return NextResponse.json({ error: 'GST return not found', code: 'NOT_FOUND' }, { status: 404 });
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { userId } = auth.context;

  const { id } = await params;
  if (!UUID_PATTERN.test(id)) return notFound();

  try {
    let gstReturn;
    try {
      gstReturn = await gstFilingService.getReturnById(id, { companyId: userId });
    } catch (error) {
      if (!(error instanceof ApiError) || error.code !== ErrorCode.NOT_FOUND) throw error;
      gstReturn = await gstFilingService.getReturnById(id, { caId: userId });
    }
    return NextResponse.json({ success: true, data: gstReturn });
  } catch (error) {
    if (error instanceof ApiError && error.code === ErrorCode.NOT_FOUND) return notFound();
    return apiErrorResponse(error, 'Failed to get return', 'gst-filing/returns/[id]');
  }
}
