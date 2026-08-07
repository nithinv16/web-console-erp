// @ts-nocheck
/**
 * Place of Supply API
 * 
 * POST /api/tax/place-of-supply - Determine place of supply
 * 
 * Requirements: 3.7
 */

import { NextRequest, NextResponse } from 'next/server';
import { taxCalculationEngine } from '@/lib/services/tax-calculation-engine';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    if (!body.transaction_type) {
      return NextResponse.json(
        { error: 'transaction_type is required (goods or services)' },
        { status: 400 }
      );
    }

    if (!body.seller_state) {
      return NextResponse.json(
        { error: 'seller_state is required' },
        { status: 400 }
      );
    }

    if (!body.buyer_state) {
      return NextResponse.json(
        { error: 'buyer_state is required' },
        { status: 400 }
      );
    }

    const result = await taxCalculationEngine.determinePlaceOfSupply(
      body.transaction_type,
      body.seller_state,
      body.buyer_state,
      body.buyer_location
    );

    return NextResponse.json({
      success: true,
      data: result
    });
  } catch (error) {
    console.error('Place of supply determination error:', error);
    return NextResponse.json(
      { error: 'Failed to determine place of supply' },
      { status: 500 }
    );
  }
}
