/**
 * PIN Code Search API
 * 
 * GET /api/pincode/search?q=searchTerm&limit=10
 * Search PIN codes by city, area, district, or PIN code
 * 
 * Requirements: 3.10
 */

import { NextRequest, NextResponse } from 'next/server';
import { pincodeValidator } from '@/lib/services/pincode-validator';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const searchTerm = searchParams.get('q');
    const limitParam = searchParams.get('limit');
    const limit = limitParam ? parseInt(limitParam, 10) : 10;

    if (!searchTerm) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Search term (q) is required'
      );
    }

    if (limit < 1 || limit > 50) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Limit must be between 1 and 50'
      );
    }

    // Search PIN codes
    const results = await pincodeValidator.searchPINCode(searchTerm, limit);

    return NextResponse.json({
      success: true,
      data: results,
      count: results.length
    });
  } catch (error) {
    if (error instanceof ApiError) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: error.code,
            message: publicErrorMessage(error, 'Request failed')
          }
        },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      {
        success: false,
        error: {
          code: ErrorCode.INTERNAL_ERROR,
          message: 'Internal server error',
          details: undefined
        }
      },
      { status: 500 }
    );
  }
}
