/**
 * API Route: Submit for CA Review
 * POST /api/gst-filing/submit-for-review   body: { return_id }
 *
 * The owner (authenticated seller) sends a draft return to the assigned CA.
 * Requirement 5.4: Route to assigned CA partner within 2 hours
 */
import { NextRequest, NextResponse } from 'next/server';
import { gstFilingService } from '@/lib/services/gst-filing';
import { requireUser } from '@/lib/api/route-guard';
import { apiErrorResponse } from '@/lib/api/api-error-response';
import { UUID_PATTERN, readJsonObject, validationError } from '../_lib/request';

export async function POST(request: NextRequest) {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  const parsed = await readJsonObject(request);
  if (!parsed.ok) return parsed.response;
  const { return_id } = parsed.body;
  if (typeof return_id !== 'string' || !UUID_PATTERN.test(return_id)) {
    return validationError('return_id is required');
  }

  try {
    const gstReturn = await gstFilingService.submitForCAReview(return_id, auth.context.userId);
    return NextResponse.json({ success: true, data: gstReturn, message: 'Return submitted for CA review' });
  } catch (error) {
    return apiErrorResponse(error, 'Failed to submit for review', 'gst-filing/submit-for-review');
  }
}
