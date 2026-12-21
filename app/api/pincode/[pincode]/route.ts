/**
 * PIN Code Details API
 * 
 * GET /api/pincode/[pincode]
 * Get details for a specific PIN code
 * 
 * Requirements: 3.10
 */

import { NextRequest, NextResponse } from 'next/server';
import { pincodeValidator } from '@/lib/services/pincode-validator';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ pincode: string }> }
) {
  try {
    const { pincode } = await params;

    if (!pincode) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'PIN code is required'
      );
    }

    // Get PIN code details
    const details = await pincodeValidator.getPINCodeDetails(pincode);

    if (!details) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: ErrorCode.NOT_FOUND,
            message: 'PIN code not found'
          }
        },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data: details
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
