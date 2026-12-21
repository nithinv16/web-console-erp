import { NextRequest, NextResponse } from 'next/server';
import { PriceListManager } from '@/lib/services/pricing-engine';
import { supabase } from '@/lib/supabase';

/**
 * POST /api/pricing/price-lists/[id]/products/bulk-update
 * Bulk update all product prices in a price list
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const body = await request.json();
    const { adjustment_type, adjustment_value } = body;

    if (!adjustment_type || adjustment_value === undefined) {
      return NextResponse.json(
        { error: 'adjustment_type and adjustment_value are required' },
        { status: 400 }
      );
    }

    // Get all product prices for this price list
    const productPrices = await PriceListManager.getProductPrices((await params).id);

    // Update each price
    const updates = productPrices.map(async (pp) => {
      let newPrice = pp.price;

      if (adjustment_type === 'percentage') {
        // Apply percentage adjustment
        newPrice = pp.price * (1 + adjustment_value / 100);
      } else if (adjustment_type === 'fixed') {
        // Apply fixed amount adjustment
        newPrice = pp.price + adjustment_value;
      }

      // Ensure price doesn't go negative
      newPrice = Math.max(0, newPrice);

      return PriceListManager.updateProductPrice(pp.id, {
        price: newPrice,
      });
    });

    await Promise.all(updates);

    return NextResponse.json({
      success: true,
      updated_count: productPrices.length,
    });
  } catch (error) {
    console.error('Error bulk updating prices:', error);
    return NextResponse.json(
      { error: 'Failed to bulk update prices' },
      { status: 500 }
    );
  }
}
