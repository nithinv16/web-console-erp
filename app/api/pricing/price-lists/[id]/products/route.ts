import { NextRequest, NextResponse } from 'next/server';
import { PriceListManager } from '@/lib/services/pricing-engine';
import { supabase } from '@/lib/supabase';

/**
 * GET /api/pricing/price-lists/[id]/products
 * Get all product prices for a price list
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const productPrices = await PriceListManager.getProductPrices((await params).id);
    
    // Fetch product details for each price
    const productIds = productPrices.map(pp => pp.product_id);
    const { data: products } = await supabase
      .from('erp_products')
      .select('id, name, sku, selling_price')
      .in('id', productIds);

    // Merge product details with prices
    const enrichedPrices = productPrices.map(price => ({
      ...price,
      product: products?.find(p => p.id === price.product_id),
    }));

    return NextResponse.json(enrichedPrices);
  } catch (error) {
    console.error('Error fetching product prices:', error);
    return NextResponse.json(
      { error: 'Failed to fetch product prices' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/pricing/price-lists/[id]/products
 * Add a product price to a price list
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const body = await request.json();
    const {
      product_id,
      price,
      min_quantity,
      max_quantity,
      effective_from,
      effective_to,
    } = body;

    if (!product_id || price === undefined) {
      return NextResponse.json(
        { error: 'product_id and price are required' },
        { status: 400 }
      );
    }

    // Get company_id from price list
    const priceList = await PriceListManager.getPriceListById((await params).id);
    if (!priceList) {
      return NextResponse.json(
        { error: 'Price list not found' },
        { status: 404 }
      );
    }

    const productPrice = await PriceListManager.addProductPrice({
      company_id: priceList.company_id,
      product_id,
      price_list_id: (await params).id,
      price,
      min_quantity,
      max_quantity,
      effective_from,
      effective_to,
    });

    return NextResponse.json(productPrice, { status: 201 });
  } catch (error) {
    console.error('Error adding product price:', error);
    return NextResponse.json(
      { error: 'Failed to add product price' },
      { status: 500 }
    );
  }
}
