/**
 * PIN Code Validation API
 * 
 * POST /api/tax/pincode/validate - Validate PIN code against state boundaries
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

    if (!body.pincode) {
      return NextResponse.json(
        { error: 'pincode is required' },
        { status: 400 }
      );
    }

    const result = await pincodeValidator.validatePINCodeState(body.pincode, body.state_code || '');

    // Check for state mismatch if state_code is provided
    if (body.state_code && !result.is_valid) {
      return NextResponse.json({
        success: false,
        valid: false,
        error: result.message || 'State mismatch detected',
        data: {
          pincode: body.pincode,
          expected_state: body.state_code,
          actual_state: result.actual_state_code,
          actual_state_name: result.actual_state_name,
          mismatch: true,
          severity: result.severity
        }
      }, { status: 400 });
    }

    return NextResponse.json({
      success: true,
      valid: result.is_valid,
      data: {
        pincode: body.pincode,
        state_code: result.actual_state_code,
        state_name: result.actual_state_name,
        mismatch: false
      }
    });
  } catch (error) {
    console.error('PIN code validation error:', error);

    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: error.code === ErrorCode.VALIDATION_ERROR ? 400 : 500 }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Failed to validate PIN code' },
      { status: 500 }
    );
  }
}
