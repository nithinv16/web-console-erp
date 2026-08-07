// @ts-nocheck
/**
 * State Tax Rules API
 * 
 * GET /api/tax/state-rules - Get state tax rules
 * 
 * Requirements: 3.1, 3.4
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
    const stateCode = searchParams.get('state_code');
    const isActive = searchParams.get('is_active') !== 'false';

    let query = supabase
      .from('state_tax_rules')
      .select('*')
      .eq('is_active', isActive)
      .order('state_name', { ascending: true });

    if (stateCode) {
      query = query.eq('state_code', stateCode);
    }

    const { data, error } = await query;

    if (error) {
      return NextResponse.json(
        { error: 'Failed to fetch state tax rules', details: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      data: data || []
    });
  } catch (error) {
    console.error('State rules fetch error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch state tax rules' },
      { status: 500 }
    );
  }
}
