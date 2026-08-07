// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server';
import { SchemeManager } from '@/lib/services/scheme-engine';

/**
 * GET /api/schemes/expiring
 * Get schemes expiring soon
 * 
 * Query parameters:
 * - company_id (required): Company ID
 * - days (optional): Number of days to look ahead (default: 7)
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const companyId = searchParams.get('company_id');
    const days = parseInt(searchParams.get('days') || '7');

    if (!companyId) {
      return NextResponse.json(
        { error: 'company_id is required' },
        { status: 400 }
      );
    }

    if (days < 1 || days > 365) {
      return NextResponse.json(
        { error: 'days must be between 1 and 365' },
        { status: 400 }
      );
    }

    const schemes = await SchemeManager.getExpiringSoon(companyId, days);

    return NextResponse.json({
      schemes,
      count: schemes.length,
      days_ahead: days,
    });
  } catch (error) {
    console.error('Error fetching expiring schemes:', error);
    return NextResponse.json(
      { error: 'Failed to fetch expiring schemes' },
      { status: 500 }
    );
  }
}
