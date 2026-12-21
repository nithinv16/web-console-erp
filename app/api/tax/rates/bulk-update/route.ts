/**
 * Bulk Tax Rate Update API
 * 
 * POST /api/tax/rates/bulk-update - Update multiple tax rates with effective date
 * 
 * Requirements: 3.8
 */

import { NextRequest, NextResponse } from 'next/server';
import { taxRateManager } from '@/lib/services/tax-rate-manager';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Validate required fields
    if (!body.updates || !Array.isArray(body.updates) || body.updates.length === 0) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'updates array is required and must not be empty'
      );
    }

    if (!body.effective_from) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'effective_from date is required for bulk updates'
      );
    }

    // Validate each update entry
    for (const update of body.updates) {
      if (!update.hsn_code) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Each update must include hsn_code'
        );
      }
    }

    // Perform bulk update
    const results = await taxRateManager.bulkUpdateRates({
      updates: body.updates,
      effective_from: body.effective_from,
      reason: body.reason || 'Bulk rate update'
    });

    return NextResponse.json({
      success: true,
      data: {
        total_updates: body.updates.length,
        successful: results.success.length,
        failed: results.failed.length,
        results: results
      },
      message: `Successfully updated ${results.success.length} of ${body.updates.length} tax rates`
    });
  } catch (error) {
    console.error('Bulk tax rate update error:', error);

    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, error: publicErrorMessage(error, 'Request failed') },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Failed to perform bulk tax rate update' },
      { status: 500 }
    );
  }
}
