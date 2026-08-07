// @ts-nocheck
/**
 * Update Error Status API
 * 
 * Updates resolution status of error groups
 * Requirements: 12.4
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  try {
    const supabase = createClient();
    const body = await request.json();
    
    const { errorHash, status } = body;

    if (!errorHash || !status) {
      return NextResponse.json(
        { error: 'Missing required fields: errorHash, status' },
        { status: 400 }
      );
    }

    // Validate status
    const validStatuses = ['OPEN', 'IN_PROGRESS', 'RESOLVED', 'IGNORED'];
    if (!validStatuses.includes(status)) {
      return NextResponse.json(
        { error: 'Invalid status value' },
        { status: 400 }
      );
    }

    // Get current user
    const { data: { user } } = await supabase.auth.getUser();

    // Update error group
    const { error } = await supabase
      .from('error_groups')
      .update({
        resolution_status: status,
        resolved_by: status === 'RESOLVED' ? user?.id : null,
        resolved_at: status === 'RESOLVED' ? new Date().toISOString() : null,
        updated_at: new Date().toISOString(),
      })
      .eq('error_hash', errorHash);

    if (error) {
      console.error('Failed to update error status:', error);
      return NextResponse.json(
        { error: 'Failed to update status' },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error in update status API:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
