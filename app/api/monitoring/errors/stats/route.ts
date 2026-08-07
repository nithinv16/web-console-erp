// @ts-nocheck
/**
 * Error Statistics API
 * 
 * Fetches error statistics for dashboard
 * Requirements: 12.4
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient();

    // Get error counts by severity
    const { data: errorGroups, error: groupsError } = await supabase
      .from('error_groups')
      .select('severity, resolution_status');

    if (groupsError) {
      console.error('Failed to fetch error groups:', groupsError);
      return NextResponse.json(
        { error: 'Failed to fetch statistics' },
        { status: 500 }
      );
    }

    // Calculate stats
    const stats = {
      total: errorGroups?.length || 0,
      critical: errorGroups?.filter(g => g.severity === 'CRITICAL').length || 0,
      high: errorGroups?.filter(g => g.severity === 'HIGH').length || 0,
      medium: errorGroups?.filter(g => g.severity === 'MEDIUM').length || 0,
      low: errorGroups?.filter(g => g.severity === 'LOW').length || 0,
      resolved: errorGroups?.filter(g => g.resolution_status === 'RESOLVED').length || 0,
      open: errorGroups?.filter(g => g.resolution_status === 'OPEN').length || 0,
    };

    return NextResponse.json({ stats });
  } catch (error) {
    console.error('Error in error stats API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
