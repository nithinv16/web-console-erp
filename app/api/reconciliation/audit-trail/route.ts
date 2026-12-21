/**
 * Reconciliation Audit Trail API
 * 
 * Endpoints for querying and managing reconciliation audit trail
 * 
 * Task: 22.10 - Maintain audit trail
 * Requirements: 23.10
 */

import { NextRequest, NextResponse } from 'next/server';
import { reconciliationAuditTrail } from '@/lib/services/reconciliation/reconciliation-audit-trail';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/reconciliation/audit-trail
 * Query audit log with filters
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

    const query = {
      companyId,
      reconciliationType: searchParams.get('reconciliationType') as any,
      action: searchParams.get('action') as any,
      startDate: searchParams.get('startDate') || undefined,
      endDate: searchParams.get('endDate') || undefined,
      performedBy: searchParams.get('performedBy') || undefined,
      reviewStatus: searchParams.get('reviewStatus') as any,
      minConfidence: searchParams.get('minConfidence') 
        ? parseFloat(searchParams.get('minConfidence')!) 
        : undefined,
      maxConfidence: searchParams.get('maxConfidence') 
        ? parseFloat(searchParams.get('maxConfidence')!) 
        : undefined,
      limit: searchParams.get('limit') 
        ? parseInt(searchParams.get('limit')!) 
        : 100,
      offset: searchParams.get('offset') 
        ? parseInt(searchParams.get('offset')!) 
        : 0,
    };

    const entries = await reconciliationAuditTrail.queryAuditLog(query);

    return NextResponse.json({
      success: true,
      data: entries,
      count: entries.length,
    });
  } catch (error) {
    console.error('Error querying audit trail:', error);
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { error: 'Failed to query audit trail' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/reconciliation/audit-trail
 * Log a new audit entry (manual match, unmatch, correction)
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    const { action, ...params } = body;

    let result;
    
    switch (action) {
      case 'manual_match':
        result = await reconciliationAuditTrail.logManualMatch(params);
        break;
        
      case 'unmatch':
        result = await reconciliationAuditTrail.logUnmatch(params);
        break;
        
      case 'correction':
        result = await reconciliationAuditTrail.logCorrection(params);
        break;
        
      default:
        return NextResponse.json(
          { error: `Unsupported action: ${action}` },
          { status: 400 }
        );
    }

    return NextResponse.json({
      success: true,
      data: result,
    });
  } catch (error) {
    console.error('Error logging audit entry:', error);
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { error: 'Failed to log audit entry' },
      { status: 500 }
    );
  }
}
