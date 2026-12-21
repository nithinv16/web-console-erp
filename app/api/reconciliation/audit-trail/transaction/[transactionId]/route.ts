/**
 * Transaction Audit Trail API
 * 
 * Get complete audit trail for a specific transaction
 * 
 * Task: 22.10 - Maintain audit trail
 * Requirements: 23.10
 */

import { NextRequest, NextResponse } from 'next/server';
import { reconciliationAuditTrail } from '@/lib/services/reconciliation/reconciliation-audit-trail';
import { ApiError } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/reconciliation/audit-trail/transaction/[transactionId]
 * Get audit trail for a specific transaction
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ transactionId: string }> }
) {
  try {
    const searchParams = request.nextUrl.searchParams;
    
    const companyId = searchParams.get('companyId');
    const transactionType = searchParams.get('transactionType');
    
    if (!companyId) {
      return NextResponse.json(
        { error: 'Company ID is required' },
        { status: 400 }
      );
    }

    if (!transactionType) {
      return NextResponse.json(
        { error: 'Transaction type is required' },
        { status: 400 }
      );
    }

    const trail = await reconciliationAuditTrail.getTransactionAuditTrail({
      transactionId: (await params).transactionId,
      transactionType,
      companyId,
    });

    return NextResponse.json({
      success: true,
      data: trail,
      count: trail.length,
    });
  } catch (error) {
    console.error('Error getting transaction audit trail:', error);
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { error: 'Failed to get transaction audit trail' },
      { status: 500 }
    );
  }
}
