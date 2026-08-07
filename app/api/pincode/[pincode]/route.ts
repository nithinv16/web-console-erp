// @ts-nocheck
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

export async function GET(
  request: NextRequest,
  { params }: { params: { pincode: string } }
) {
  try {
    const { pincode } = params;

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
            message: error.message,
            details: error.details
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
          details: error instanceof Error ? error.message : 'Unknown error'
        }
      },
      { status: 500 }
    );
  }
}
