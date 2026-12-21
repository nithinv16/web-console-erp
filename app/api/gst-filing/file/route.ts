/**
 * API Route: File Return
 * POST /api/gst-filing/file
 *
 * Filing through the GST portal is not integrated: gstFilingService.fileReturn throws
 * NOT_CONFIGURED (503) and this route reports that as-is. Returns filed manually on
 * gst.gov.in are recorded via POST /api/gst-filing/returns/[id]/manual-filing.
 * Requirement 5.4: File on GST portal with OTP verification
 */
import { NextRequest, NextResponse } from 'next/server';
import { gstFilingService } from '@/lib/services/gst-filing';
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

  const { return_id, otp } = body ?? {};
  if (typeof return_id !== 'string' || !return_id || typeof otp !== 'string' || !otp) {
    return NextResponse.json(
      { error: 'return_id and otp are required', code: 'VALIDATION_ERROR' },
      { status: 400 }
    );
  }

  try {
    const gstReturn = await gstFilingService.fileReturn(return_id, otp);
    return NextResponse.json({
      success: true,
      data: gstReturn,
      message: 'Return filed successfully on GST portal',
    });
  } catch (error) {
    return apiErrorResponse(error, 'Failed to file return', 'gst-filing/file');
  }
}
