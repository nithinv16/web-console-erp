/**
 * Bulk Tax Calculation API
 * 
 * POST /api/tax/calculate-bulk - Calculate tax for multiple line items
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

    if (!body.line_items || !Array.isArray(body.line_items)) {
      return NextResponse.json(
        { error: 'line_items array is required' },
        { status: 400 }
      );
    }

    const lineItems: TaxCalculationInput[] = body.line_items.map((item: any) => ({
      taxable_amount: parseFloat(item.taxable_amount),
      hsn_code: item.hsn_code,
      seller_state_code: item.seller_state_code,
      buyer_state_code: item.buyer_state_code,
      place_of_supply: item.place_of_supply,
      is_reverse_charge: item.is_reverse_charge || false,
      is_sez: item.is_sez || false,
      is_export: item.is_export || false,
      override_gst_rate: item.override_gst_rate,
      override_cess_rate: item.override_cess_rate,
      transaction_date: item.transaction_date
    }));

    const summary = await taxCalculationEngine.getTaxSummary(lineItems);

    return NextResponse.json({
      success: true,
      data: summary
    });
  } catch (error) {
    console.error('Bulk tax calculation error:', error);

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
