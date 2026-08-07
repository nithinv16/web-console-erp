// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server';
import { PriceListManager } from '@/lib/services/pricing-engine';
import { supabase } from '@/lib/supabase';

/**
 * GET /api/pricing/price-lists
 * Get all price lists for the current company
 */
export async function GET(request: NextRequest) {
  try {
    // Get company_id from session or query params
    // For now, we'll get it from query params
    const searchParams = request.nextUrl.searchParams;
    const companyId = searchParams.get('company_id');

    if (!companyId) {
      return NextResponse.json(
        { error: 'company_id is required' },
        { status: 400 }
      );
    }

    const priceLists = await PriceListManager.getPriceLists(companyId, false);
    return NextResponse.json(priceLists);
  } catch (error) {
    console.error('Error fetching price lists:', error);
    return NextResponse.json(
      { error: 'Failed to fetch price lists' },
      { status: 500 }
    );
  }
}

/**
 * POST /api/pricing/price-lists
 * Create a new price list
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { company_id, name, description, effective_from, effective_to, is_default } = body;

    if (!company_id || !name) {
      return NextResponse.json(
        { error: 'company_id and name are required' },
        { status: 400 }
      );
    }

    // If setting as default, unset other defaults first
    if (is_default) {
      await supabase
        .from('price_lists')
        .update({ is_default: false })
        .eq('company_id', company_id)
        .eq('is_default', true);
    }

    const priceList = await PriceListManager.createPriceList({
      company_id,
      name,
      description,
      effective_from,
      effective_to,
      is_default,
    });

    return NextResponse.json(priceList, { status: 201 });
  } catch (error) {
    console.error('Error creating price list:', error);
    return NextResponse.json(
      { error: 'Failed to create price list' },
      { status: 500 }
    );
  }
}
