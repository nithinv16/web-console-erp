// @ts-nocheck
/**
 * HSN Tax Rates API
 * 
 * GET /api/tax/hsn-rates - Get HSN tax rates
 * POST /api/tax/hsn-rates - Create new HSN tax rate
 * 
 * Requirements: 3.8
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const hsnCode = searchParams.get('hsn_code');
    const isActive = searchParams.get('is_active') !== 'false';

    let query = supabase
      .from('hsn_tax_rates')
      .select('*')
      .eq('is_active', isActive)
      .order('hsn_code', { ascending: true })
      .order('effective_from', { ascending: false });

    if (hsnCode) {
      query = query.eq('hsn_code', hsnCode);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json(
        { error: 'Failed to fetch HSN tax rates', details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: data || []
    });
  } catch (error) {
    console.error('HSN rates fetch error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch HSN tax rates' },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    // Validate required fields
    if (!body.hsn_code) {
      return NextResponse.json(
        { error: 'hsn_code is required' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from('hsn_tax_rates')
      .insert({
        hsn_code: body.hsn_code,
        description: body.description,
        cgst_rate: parseFloat(body.cgst_rate || 0),
        sgst_rate: parseFloat(body.sgst_rate || 0),
        igst_rate: parseFloat(body.igst_rate || 0),
        cess_rate: parseFloat(body.cess_rate || 0),
        effective_from: body.effective_from || new Date().toISOString().split('T')[0],
        effective_to: body.effective_to,
        is_active: body.is_active !== false
      })
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { error: 'Failed to create HSN tax rate', details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data
    }, { status: 201 });
  } catch (error) {
    console.error('HSN rate creation error:', error);
    return NextResponse.json(
      { error: 'Failed to create HSN tax rate' },
      { status: 500 }
    );
  }
}
