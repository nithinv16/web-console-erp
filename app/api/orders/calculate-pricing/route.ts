import { NextRequest, NextResponse } from 'next/server';
import { orderPricingService } from '@/lib/services/order-pricing';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    
    if (!body.customer_id || !body.line_items || !Array.isArray(body.line_items)) {
      return NextResponse.json(
        { error: 'customer_id and line_items are required' },
        { status: 400 }
      );
    }

    const result = await orderPricingService.applyAutomaticPricing(body);

    return NextResponse.json(result);
  } catch (error: any) {
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to calculate pricing') },
      { status: 500 }
    );
  }
}
