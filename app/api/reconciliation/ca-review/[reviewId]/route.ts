/**
 * CA Review Decision API
 * 
 * Record CA review decision (approve/reject)
 * 
 * Task: 22.10 - Maintain audit trail
 * Requirements: 23.10
 */

import { NextRequest, NextResponse } from 'next/server';
import { reconciliationAuditTrail } from '@/lib/services/reconciliation/reconciliation-audit-trail';
import { ApiError } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * POST /api/reconciliation/ca-review/[reviewId]
 * Record CA review decision
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ reviewId: string }> }
) {
  try {
    const body = await request.json();
    
    const { auditLogId, decision, reviewedBy, reviewNotes } = body;

    if (!auditLogId || !decision || !reviewedBy || !reviewNotes) {
      return NextResponse.json(
        { error: 'Missing required fields: auditLogId, decision, reviewedBy, reviewNotes' },
        { status: 400 }
      );
    }

    if (!['approved', 'rejected', 'needs_correction'].includes(decision)) {
      return NextResponse.json(
        { error: 'Invalid decision. Must be: approved, rejected, or needs_correction' },
        { status: 400 }
      );
    }

    const result = await reconciliationAuditTrail.recordCAReview({
      auditLogId,
      reviewItemId: (await params).reviewId,
      decision,
      reviewedBy,
      reviewNotes,
    });

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Error recording CA review:', error);
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { error: 'Failed to record CA review' },
      { status: 500 }
    );
  }
}
