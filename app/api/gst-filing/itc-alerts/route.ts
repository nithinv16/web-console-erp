/**
 * API Route: Get ITC Mismatch Alerts
 * GET /api/gst-filing/itc-alerts?tax_period=MMYYYY
 *
 * Gets ITC mismatch alerts exceeding threshold. Service errors keep their status
 * (e.g. 503 NOT_CONFIGURED while GSTR-2A download is not integrated).
 * Requirement 5.8: Alert when mismatch exceeds ₹10,000
 */
import { NextRequest, NextResponse } from 'next/server';
import { gstFilingService } from '@/lib/services/gst-filing';
import { requireCompanyContext } from '@/lib/api/route-guard';
import { apiErrorResponse } from '@/lib/api/api-error-response';

export async function GET(request: NextRequest) {
  const auth = await requireCompanyContext();
  if (!auth.ok) return auth.response;

  const taxPeriod = request.nextUrl.searchParams.get('tax_period');
  if (!taxPeriod) {
    return NextResponse.json(
      { error: 'tax_period query parameter is required', code: 'VALIDATION_ERROR' },
      { status: 400 }
    );
  }

  try {
    const alerts = await gstFilingService.checkITCMismatches(auth.context.companyId, taxPeriod);
    return NextResponse.json({ success: true, data: alerts });
  } catch (error) {
    return apiErrorResponse(error, 'Failed to get ITC alerts', 'gst-filing/itc-alerts');
  }
}
