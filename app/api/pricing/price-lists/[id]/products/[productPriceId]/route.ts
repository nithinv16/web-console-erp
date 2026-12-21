import { NextRequest, NextResponse } from 'next/server';
import { PriceListManager } from '@/lib/services/pricing-engine';

/**
 * PUT /api/pricing/price-lists/[id]/products/[productPriceId]
 * Update a product price
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; productPriceId: string }> }
) {
  try {
    const body = await request.json();
    const {
      price,
      min_quantity,
      max_quantity,
      effective_from,
      effective_to,
    } = body;

    const updatedPrice = await PriceListManager.updateProductPrice(
      (await params).productPriceId,
      {
        price,
        min_quantity,
        max_quantity,
        effective_from,
        effective_to,
      }
    );

    return NextResponse.json(updatedPrice);
  } catch (error) {
    console.error('Error updating product price:', error);
    return NextResponse.json(
      { error: 'Failed to update product price' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/pricing/price-lists/[id]/products/[productPriceId]
 * Delete a product price
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string; productPriceId: string }> }
) {
  try {
    await PriceListManager.deleteProductPrice((await params).productPriceId);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting product price:', error);
    return NextResponse.json(
      { error: 'Failed to delete product price' },
      { status: 500 }
    );
  }
}
