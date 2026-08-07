// @ts-nocheck
/**
 * HSN Tax Rate Detail API
 * 
 * GET /api/tax/hsn-rates/[id] - Get specific HSN tax rate
 * PUT /api/tax/hsn-rates/[id] - Update HSN tax rate
 * DELETE /api/tax/hsn-rates/[id] - Delete HSN tax rate
 * 
 * Requirements: 3.8
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export async function GET(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const { data, error } = await supabase
      .from('hsn_tax_rates')
      .select('*')
      .eq('id', params.id)
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: 'HSN tax rate not found' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      success: true,
      data
    });
  } catch (error) {
    console.error('HSN rate fetch error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch HSN tax rate' },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    const body = await request.json();

    const { data, error } = await supabase
      .from('hsn_tax_rates')
      .update({
        description: body.description,
        cgst_rate: body.cgst_rate !== undefined ? parseFloat(body.cgst_rate) : undefined,
        sgst_rate: body.sgst_rate !== undefined ? parseFloat(body.sgst_rate) : undefined,
        igst_rate: body.igst_rate !== undefined ? parseFloat(body.igst_rate) : undefined,
        cess_rate: body.cess_rate !== undefined ? parseFloat(body.cess_rate) : undefined,
        effective_from: body.effective_from,
        effective_to: body.effective_to,
        is_active: body.is_active,
        updated_at: new Date().toISOString()
      })
      .eq('id', params.id)
      .select()
      .single();

    if (error) {
      return NextResponse.json(
        { error: 'Failed to update HSN tax rate', details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data
    });
  } catch (error) {
    console.error('HSN rate update error:', error);
    return NextResponse.json(
      { error: 'Failed to update HSN tax rate' },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: { id: string } }
) {
  try {
    // Soft delete by setting is_active to false
    const { error } = await supabase
      .from('hsn_tax_rates')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('id', params.id);

    if (error) {
      return NextResponse.json(
        { error: 'Failed to delete HSN tax rate', details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: 'HSN tax rate deleted successfully'
    });
  } catch (error) {
    console.error('HSN rate deletion error:', error);
    return NextResponse.json(
      { error: 'Failed to delete HSN tax rate' },
      { status: 500 }
    );
  }
}
