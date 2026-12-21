/**
 * API Route: Record a manually filed GST return
 * POST /api/gst-filing/returns/[id]/manual-filing   body: { arn, filed_date }
 *
 * GST portal filing is not integrated, so the seller files on gst.gov.in and records the
 * ARN (Acknowledgement Reference Number) and filing date here.
 */
import { NextRequest, NextResponse } from 'next/server';
import { gstFilingService } from '@/lib/services/gst-filing';
import { requireUser } from '@/lib/api/route-guard';
import { apiErrorResponse } from '@/lib/api/api-error-response';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ARN_RE = /^[A-Z]{2}\d{2}[0-9A-Z]{11}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function validationError(message: string) {
  return NextResponse.json({ error: message, code: 'VALIDATION_ERROR' }, { status: 400 });
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, userId } = auth.context;

  const { id: returnId } = await params;
  if (!UUID_RE.test(returnId)) return validationError('Invalid return id');

  let body: any;
  try {
    body = await request.json();
  } catch {
    return validationError('Invalid JSON body');
  }

  const arn = typeof body?.arn === 'string' ? body.arn.toUpperCase().replace(/\s+/g, '') : '';
  const filedDate = typeof body?.filed_date === 'string' ? body.filed_date.trim() : '';
  if (!ARN_RE.test(arn)) {
    return validationError(
      'Invalid ARN. Expected 15 characters as shown on the GST portal acknowledgement (e.g. AA2906240123456).'
    );
  }
  if (!DATE_RE.test(filedDate) || Number.isNaN(Date.parse(filedDate))) {
    return validationError('filed_date must be a date in YYYY-MM-DD format');
  }

  // Ownership check under the caller's RLS identity (the service scopes by company_id too).
  const { data: owned, error: ownError } = await supabase
    .from('gst_returns')
    .select('id, company_id')
    .eq('id', returnId)
    .maybeSingle();

  if (ownError) {
    console.error('[gst-filing/manual-filing] return lookup failed:', ownError.code || ownError.message);
    return NextResponse.json({ error: 'Failed to record GST filing', code: 'DATABASE_ERROR' }, { status: 500 });
  }
  if (!owned || owned.company_id !== userId) {
    return NextResponse.json({ error: 'GST return not found', code: 'NOT_FOUND' }, { status: 404 });
  }

  try {
    const gstReturn = await gstFilingService.recordManualFiling(returnId, arn, filedDate, userId);
    return NextResponse.json({ success: true, data: gstReturn, message: 'GST filing recorded' });
  } catch (error) {
    return apiErrorResponse(error, 'Failed to record GST filing', 'gst-filing/manual-filing');
  }
}
