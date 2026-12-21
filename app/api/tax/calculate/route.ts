/**
 * Tax Calculation API
 * 
 * POST /api/tax/calculate - Calculate tax for a transaction
 * 
 * Requirements: 3.2, 3.3, 3.5, 3.6
 */

import { NextRequest, NextResponse } from 'next/server';
import { taxCalculationEngine, TaxCalculationInput } from '@/lib/services/tax-calculation-engine';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Validate required fields
    if (!body.taxable_amount) {
      return NextResponse.json(
        { error: 'taxable_amount is required' },
        { status: 400 }
      );
    }

    if (!body.seller_state_code) {
      return NextResponse.json(
        { error: 'seller_state_code is required' },
        { status: 400 }
      );
    }

    if (!body.buyer_state_code) {
      return NextResponse.json(
        { error: 'buyer_state_code is required' },
        { status: 400 }
      );
    }

    const input: TaxCalculationInput = {
      taxable_amount: parseFloat(body.taxable_amount),
      hsn_code: body.hsn_code,
      seller_state_code: body.seller_state_code,
      buyer_state_code: body.buyer_state_code,
      place_of_supply: body.place_of_supply,
      is_reverse_charge: body.is_reverse_charge || false,
      is_sez: body.is_sez || false,
      is_export: body.is_export || false,
      override_gst_rate: body.override_gst_rate,
      override_cess_rate: body.override_cess_rate,
      transaction_date: body.transaction_date
    };

    const result = await taxCalculationEngine.calculateTax(input);

    return NextResponse.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Tax calculation error:', error);

    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed'), code: error.code },
        { status: error.code === ErrorCode.VALIDATION_ERROR ? 400 : 500 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to calculate tax' },
      { status: 500 }
    );
  }
}
