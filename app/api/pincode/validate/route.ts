/**
 * PIN Code Validation API
 * 
 * POST /api/pincode/validate
 * Validates a PIN code against a state code
 * 
 * Requirements: 3.10
 */

import { NextRequest, NextResponse } from 'next/server';
import { pincodeValidator } from '@/lib/services/pincode-validator';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { pincode, state_code } = body;

    // Validate required fields
    if (!pincode) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'PIN code is required'
      );
    }

    if (!state_code) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'State code is required'
      );
    }

    // Validate PIN code against state
    const result = await pincodeValidator.validatePINCodeState(
      pincode,
      state_code
    );

    return NextResponse.json({
      success: true,
      data: result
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
