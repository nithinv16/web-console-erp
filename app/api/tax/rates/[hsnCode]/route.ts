/**
 * Individual Tax Rate API Routes
 * 
 * Handles operations for specific HSN codes
 * 
 * Requirements: 3.8
 */

import { NextRequest, NextResponse } from 'next/server';
import { taxRateManager } from '@/lib/services/tax-rate-manager';
import { ApiError } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/tax/rates/[hsnCode]
 * Get current rate for specific HSN code
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ hsnCode: string }> }
) {
  try {
    const hsnCode = (await params).hsnCode;
    const searchParams = request.nextUrl.searchParams;
    const asOfDate = searchParams.get('as_of_date') || undefined;

    const rate = await taxRateManager.getCurrentRate(hsnCode, asOfDate);

    if (!rate) {
      return NextResponse.json(
        { success: false, error: `No tax rate found for HSN code: ${hsnCode}` },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: rate,
    });
  } catch (error) {
    console.error('Error fetching tax rate:', error);
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, error: publicErrorMessage(error, 'Request failed') },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Failed to fetch tax rate' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/tax/rates/[hsnCode]
 * Deactivate a tax rate
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ hsnCode: string }> }
) {
  try {
    const hsnCode = (await params).hsnCode;
    const searchParams = request.nextUrl.searchParams;
    const effectiveDate = searchParams.get('effective_date') || undefined;

    await taxRateManager.deactivateRate(hsnCode, effectiveDate);

    return NextResponse.json({
      success: true,
      message: `Tax rate for HSN code ${hsnCode} deactivated successfully`,
    });
  } catch (error) {
    console.error('Error deactivating tax rate:', error);
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, error: publicErrorMessage(error, 'Request failed') },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Failed to deactivate tax rate' },
      { status: 500 }
    );
  }
}
