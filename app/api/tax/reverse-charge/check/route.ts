// @ts-nocheck
/**
 * Reverse Charge Check API
 * 
 * POST /api/tax/reverse-charge/check - Check if reverse charge is applicable
 * 
 * Requirements: 3.5
 */

import { NextRequest, NextResponse } from 'next/server';
import { taxCalculationEngine } from '@/lib/services/tax-calculation-engine';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    if (!body.service_category) {
      return NextResponse.json(
        { error: 'service_category is required' },
        { status: 400 }
      );
    }

    const isApplicable = taxCalculationEngine.isReverseChargeApplicable(
      body.service_category,
      body.seller_registered !== false,
      body.buyer_registered !== false
    );

    return NextResponse.json({
      success: true,
      data: {
        is_reverse_charge_applicable: isApplicable,
        service_category: body.service_category,
        seller_registered: body.seller_registered !== false,
        buyer_registered: body.buyer_registered !== false,
        notes: isApplicable 
          ? ['Reverse charge mechanism applicable - tax liability on buyer']
          : ['Normal charge - tax liability on seller']
      }
    });
  } catch (error) {
    console.error('Reverse charge check error:', error);
    return NextResponse.json(
      { error: 'Failed to check reverse charge applicability' },
      { status: 500 }
    );
  }
}
