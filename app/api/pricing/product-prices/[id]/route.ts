import { NextRequest, NextResponse } from 'next/server';
import { PriceListManager } from '@/lib/services/pricing-engine';
import { createClient } from '@/lib/supabase';
import { publicErrorMessage } from '@/lib/middleware/error-response';

const supabase = createClient();

/**
 * GET /api/pricing/product-prices/[id]
 * Get a specific product price by ID
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    // Use direct query since there's no getProductPriceById method
    const { data, error } = await supabase
      .from('product_prices')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      if (error.code === 'PGRST116') {
        return NextResponse.json(
          { error: 'Product price not found' },
          { status: 404 }
        );
      }
      throw error;
    }

    return NextResponse.json(data);
  } catch (error) {
    console.error('Error fetching product price:', error);
    return NextResponse.json(
      { error: 'Failed to fetch product price' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/pricing/product-prices/[id]
 * Update a product price
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const body = await request.json();

    // Validate price if provided
    if (body.price !== undefined && body.price < 0) {
      return NextResponse.json(
        { error: 'Price must be a positive number' },
        { status: 400 }
      );
    }

    const productPrice = await PriceListManager.updateProductPrice(id, body);
    return NextResponse.json(productPrice);
  } catch (error: any) {
    console.error('Error updating product price:', error);
    
    if (error.code === 'PGRST116') {
      return NextResponse.json(
        { error: 'Product price not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to update product price') },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/pricing/product-prices/[id]
 * Delete a product price
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;

    await PriceListManager.deleteProductPrice(id);

    return NextResponse.json(
      { message: 'Product price deleted successfully' },
      { status: 200 }
    );
  } catch (error) {
    console.error('Error deleting product price:', error);
    return NextResponse.json(
      { error: 'Failed to delete product price' },
      { status: 500 }
    );
  }
}
