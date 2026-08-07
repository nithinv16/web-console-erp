// @ts-nocheck
/**
 * Error Monitoring API
 * 
 * Fetches error groups for dashboard
 * Requirements: 12.4, 12.5
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient();
    const searchParams = request.nextUrl.searchParams;
    
    const severity = searchParams.get('severity');
    const status = searchParams.get('status');
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    let query = supabase
      .from('error_groups')
      .select('*')
      .order('last_occurred', { ascending: false })
      .limit(100);

    if (severity && severity !== 'ALL') {
      query = query.eq('severity', severity);
    }

    if (status && status !== 'ALL') {
      query = query.eq('resolution_status', status);
    }

    if (startDate) {
      query = query.gte('first_occurred', startDate);
    }

    if (endDate) {
      query = query.lte('last_occurred', endDate);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Failed to fetch error groups:', error);
      return NextResponse.json(
        { error: 'Failed to fetch error groups' },
        { status: 500 }
      );
    }

    return NextResponse.json({ errorGroups: data || [] });
  } catch (error) {
    console.error('Error in error monitoring API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
