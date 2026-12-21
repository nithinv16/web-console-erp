/**
 * Address Validation API
 * 
 * POST /api/pincode/validate-address
 * Validates a complete address including PIN code, state, city, district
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
    const { pincode, state, state_code, city, district } = body;

    // Validate address
    const result = await pincodeValidator.validateAddress({
      pincode,
      state,
      state_code,
      city,
      district
    });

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
