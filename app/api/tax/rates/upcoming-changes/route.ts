/**
 * Upcoming Tax Rate Changes API
 * 
 * Retrieves tax rates that will change in the future
 * 
 * Requirements: 3.8
 */

import { NextRequest, NextResponse } from 'next/server';
import { taxRateManager } from '@/lib/services/tax-rate-manager';
import { ApiError } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/tax/rates/upcoming-changes
 * Get upcoming tax rate changes
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const fromDate = searchParams.get('from_date') || undefined;

    const upcomingChanges = await taxRateManager.getUpcomingRateChanges(fromDate);

    return NextResponse.json({
      success: true,
      data: upcomingChanges,
      count: upcomingChanges.length,
    });
  } catch (error) {
    console.error('Error fetching upcoming rate changes:', error);
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        { success: false, error: publicErrorMessage(error, 'Request failed') },
        { status: error.statusCode }
      );
    }

    return NextResponse.json(
      { success: false, error: 'Failed to fetch upcoming rate changes' },
      { status: 500 }
    );
  }
}
