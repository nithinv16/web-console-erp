import { NextRequest, NextResponse } from 'next/server';
import { PriceListManager } from '@/lib/services/pricing-engine';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/pricing/product-prices
 * Get product prices for a price list
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const priceListId = searchParams.get('price_list_id');

    if (!priceListId) {
      return NextResponse.json(
        { error: 'price_list_id is required' },
        { status: 400 }
      );
    }

    const productPrices = await PriceListManager.getProductPrices(priceListId);
    return NextResponse.json(productPrices);
  } catch (error) {
    console.error('Error fetching product prices:', error);
    return NextResponse.json(
      { error: 'Failed to fetch product prices' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/pricing/product-prices
 * Create a new product price
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      company_id,
      price_list_id,
      product_id,
      price,
      min_quantity,
      max_quantity,
      effective_from,
      effective_to,
    } = body;

    if (!company_id || !price_list_id || !product_id || price === undefined) {
      return NextResponse.json(
        { error: 'company_id, price_list_id, product_id, and price are required' },
        { status: 400 }
      );
    }

    // Validate price is positive
    if (price < 0) {
      return NextResponse.json(
        { error: 'Price must be a positive number' },
        { status: 400 }
      );
    }

    const productPrice = await PriceListManager.addProductPrice({
      company_id,
      price_list_id,
      product_id,
      price,
      min_quantity,
      max_quantity,
      effective_from,
      effective_to,
    });

    return NextResponse.json(productPrice, { status: 201 });
  } catch (error: any) {
    console.error('Error creating product price:', error);
    
    // Handle duplicate error
    if (error.code === '23505') {
      return NextResponse.json(
        { error: 'Product price already exists for this combination' },
        { status: 409 }
      );
    }

    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to create product price') },
      { status: 500 }
    );
  }
}
