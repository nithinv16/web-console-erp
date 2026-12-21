/**
 * Tax Rate History API
 * 
 * Retrieves complete rate history for an HSN code
 * 
 * Requirements: 3.8
 */

import { NextRequest, NextResponse } from 'next/server';
import { taxRateManager } from '@/lib/services/tax-rate-manager';
import { ApiError } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/tax/rates/[hsnCode]/history
 * Get complete rate history for an HSN code
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ hsnCode: string }> }
) {
  try {
    const hsnCode = (await params).hsnCode;

    const history = await taxRateManager.getRateHistory(hsnCode);

    return NextResponse.json({
      success: true,
      data: history,
    });
  } catch (error) {
    console.error('Error fetching rate history:', error);
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, error: publicErrorMessage(error, 'Request failed') },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Failed to fetch rate history' },
      { status: 500 }
    );
  }
}
