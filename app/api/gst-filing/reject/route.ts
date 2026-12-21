/**
 * API Route: Reject Return
 * POST /api/gst-filing/reject   body: { return_id, reason }
 *
 * The CA assigned to a return under review rejects it. Authorization: the caller must be a
 * registered CA (ca_partners) AND the return's assigned CA (ca_id = caller, enforced in
 * the service and by RLS); a CA cannot review their own business's return.
 * Requirement 5.4 / 5.6: CA approval workflow
 */
import { NextRequest, NextResponse } from 'next/server';
import { gstFilingService } from '@/lib/services/gst-filing';
import { requireUser } from '@/lib/api/route-guard';
import { apiErrorResponse } from '@/lib/api/api-error-response';
import { UUID_PATTERN, readJsonObject, validationError } from '../_lib/request';

export async function POST(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;
  const { supabase, userId } = auth.context;

  const parsed = await readJsonObject(request);
  if (!parsed.ok) return parsed.response;
  const { return_id, reason } = parsed.body;
  if (typeof return_id !== 'string' || !UUID_PATTERN.test(return_id)) {
    return validationError('return_id is required');
  }
  if (typeof reason !== 'string' || !reason.trim() || reason.length > 2000) {
    return validationError('reason is required (at most 2000 characters)');
  }

  const { data: caPartner, error: caError } = await supabase
    .from('ca_partners')
    .select('id')
    .eq('id', userId)
    .maybeSingle();
  if (caError) {
    console.error('[gst-filing/reject] CA lookup failed:', caError.code || caError.message);
    return NextResponse.json({ error: 'Failed to verify CA status', code: 'DATABASE_ERROR' }, { status: 500 });
  }
  if (!caPartner) {
    return NextResponse.json(
      { error: 'Only CAs can reject returns', code: 'AUTHORIZATION_ERROR' },
      { status: 403 }
    );
  }

  try {
    const gstReturn = await gstFilingService.rejectReturn(return_id, userId, reason.trim());
    return NextResponse.json({ success: true, data: gstReturn, message: 'Return rejected' });
  } catch (error) {
    return apiErrorResponse(error, 'Failed to reject return', 'gst-filing/reject');
  }
}
