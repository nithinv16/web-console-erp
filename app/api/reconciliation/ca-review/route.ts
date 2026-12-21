/**
 * CA Review Queue API
 * 
 * Endpoints for managing CA review queue
 * 
 * Task: 22.10 - Maintain audit trail
 * Requirements: 23.10
 */

import { NextRequest, NextResponse } from 'next/server';
import { reconciliationAuditTrail } from '@/lib/services/reconciliation/reconciliation-audit-trail';
import { ApiError } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/reconciliation/ca-review
 * Get CA review queue
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    
    const companyId = searchParams.get('companyId');
    if (!companyId) {
      return NextResponse.json(
        { error: 'Company ID is required' },
        { status: 400 }
      );
    }

    const params = {
      companyId,
      status: searchParams.get('status') as any,
      assignedTo: searchParams.get('assignedTo') || undefined,
      priority: searchParams.get('priority') as any,
      limit: searchParams.get('limit') 
        ? parseInt(searchParams.get('limit')!) 
        : 50,
    };

    const queue = await reconciliationAuditTrail.getCAReviewQueue(params);

    return NextResponse.json({
      success: true,
      data: queue,
      count: queue.length,
    });
  } catch (error) {
    console.error('Error getting CA review queue:', error);
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { error: 'Failed to get CA review queue' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/reconciliation/ca-review
 * Request CA review for a match
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    const result = await reconciliationAuditTrail.requestCAReview(body);

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Error requesting CA review:', error);
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { error: 'Failed to request CA review' },
      { status: 500 }
    );
  }
}
