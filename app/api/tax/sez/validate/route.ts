// @ts-nocheck
/**
 * SEZ Validation API
 * 
 * POST /api/tax/sez/validate - Validate if GSTIN belongs to SEZ
 * 
 * Requirements: 3.6
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();

    if (!body.gstin) {
      return NextResponse.json(
        { error: 'gstin is required' },
        { status: 400 }
      );
    }

    // Check if GSTIN is in SEZ list
    const { data: sezData, error: sezError } = await supabase
      .from('sez_units')
      .select('*')
      .eq('gstin', body.gstin)
      .eq('is_active', true)
      .single();

    if (sezError && sezError.code !== 'PGRST116') { // PGRST116 = no rows returned
      console.error('SEZ validation error:', sezError);
      return NextResponse.json(
        { error: 'Failed to validate SEZ status' },
        { status: 500 }
      );
    }

    const isSEZ = !!sezData;

    return NextResponse.json({
      success: true,
      data: {
        gstin: body.gstin,
        is_sez: isSEZ,
        sez_details: isSEZ ? {
          sez_name: sezData.sez_name,
          sez_code: sezData.sez_code,
          state: sezData.state,
          approval_date: sezData.approval_date,
          valid_upto: sezData.valid_upto
        } : null,
        tax_treatment: isSEZ ? 'zero_rated_supply' : 'normal',
        notes: isSEZ 
          ? ['Zero-rated supply applicable', 'No IGST/CGST/SGST', 'Export documentation required']
          : ['Normal tax treatment applicable']
      }
    });
  } catch (error) {
    console.error('SEZ validation error:', error);
    return NextResponse.json(
      { error: 'Failed to validate SEZ status' },
      { status: 500 }
    );
  }
}
