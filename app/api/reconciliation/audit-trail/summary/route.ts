/**
 * Reconciliation Audit Trail Summary API
 * 
 * Get summary statistics for audit trail
 * 
 * Task: 22.10 - Maintain audit trail
 * Requirements: 23.10
 */

import { NextRequest, NextResponse } from 'next/server';
import { reconciliationAuditTrail } from '@/lib/services/reconciliation/reconciliation-audit-trail';
import { ApiError } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/reconciliation/audit-trail/summary
 * Get audit trail summary statistics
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

    const startDate = searchParams.get('startDate') || undefined;
    const endDate = searchParams.get('endDate') || undefined;

    const summary = await reconciliationAuditTrail.getAuditSummary(
      companyId,
      startDate,
      endDate
    );

    return NextResponse.json({
      success: true,
      data: summary,
    });
  } catch (error) {
    console.error('Error getting audit summary:', error);
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { error: 'Failed to get audit summary' },
      { status: 500 }
    );
  }
}
