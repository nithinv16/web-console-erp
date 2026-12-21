import { NextRequest, NextResponse } from 'next/server';
import { PriceListManager } from '@/lib/services/pricing-engine';
import { supabase } from '@/lib/supabase';

/**
 * GET /api/pricing/price-lists/[id]
 * Get a specific price list by ID
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const priceList = await PriceListManager.getPriceListById((await params).id);
    
    if (!priceList) {
      return NextResponse.json(
        { error: 'Price list not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(priceList);
  } catch (error) {
    console.error('Error fetching price list:', error);
    return NextResponse.json(
      { error: 'Failed to fetch price list' },
      { status: 500 }
    );
  }
}

/**
 * PUT /api/pricing/price-lists/[id]
 * Update a price list
 */
export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const body = await request.json();
    const { name, description, effective_from, effective_to, is_default } = body;

    // If setting as default, unset other defaults first
    if (is_default) {
      const priceList = await PriceListManager.getPriceListById((await params).id);
      if (priceList) {
        await supabase
          .from('price_lists')
          .update({ is_default: false })
          .eq('company_id', priceList.company_id)
          .eq('is_default', true)
          .neq('id', (await params).id);
      }
    }

    const updatedPriceList = await PriceListManager.updatePriceList((await params).id, {
      name,
      description,
      effective_from,
      effective_to,
      is_default,
    });

    return NextResponse.json(updatedPriceList);
  } catch (error) {
    console.error('Error updating price list:', error);
    return NextResponse.json(
      { error: 'Failed to update price list' },
      { status: 500 }
    );
  }
}

/**
 * DELETE /api/pricing/price-lists/[id]
 * Deactivate a price list
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await PriceListManager.deactivatePriceList((await params).id);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deactivating price list:', error);
    return NextResponse.json(
      { error: 'Failed to deactivate price list' },
      { status: 500 }
    );
  }
}
