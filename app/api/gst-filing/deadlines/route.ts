/**
 * API Route: Get Filing Deadlines
 * GET /api/gst-filing/deadlines
 *
 * Upcoming and overdue filing deadlines for the authenticated seller.
 * Requirement 5.7: Alerts 7, 3, and 1 day before deadlines
 */
import { NextResponse } from 'next/server';
import { gstFilingService } from '@/lib/services/gst-filing';
import { requireUser } from '@/lib/api/route-guard';
import { apiErrorResponse } from '@/lib/api/api-error-response';

export async function GET() {
  const auth = await requireUser();
  if (!auth.ok) return auth.response;

  try {
    const deadlines = await gstFilingService.getFilingDeadlines(auth.context.userId);
    return NextResponse.json({ success: true, data: deadlines });
  } catch (error) {
    return apiErrorResponse(error, 'Failed to get deadlines', 'gst-filing/deadlines');
  }
}
