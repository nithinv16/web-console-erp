// @ts-nocheck
/**
 * API Route: Get vendors needing manual review
 * 
 * GET /api/ocr/accuracy/needs-review
 * 
 * Task: 21.11 - Add accuracy metrics
 * Requirements: 22.10
 */

import { NextRequest, NextResponse } from 'next/server';
import { accuracyMetricsService } from '@/lib/services/ocr/accuracy-metrics';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    if (!startDate || !endDate) {
      return NextResponse.json(
        { error: 'startDate and endDate are required' },
        { status: 400 }
      );
    }

    const vendors = await accuracyMetricsService.getVendorsNeedingReview(
      new Date(startDate),
      new Date(endDate)
    );

    return NextResponse.json({
      count: vendors.length,
      vendors,
    });
  } catch (error) {
    console.error('Error getting vendors needing review:', error);
    return NextResponse.json(
      { error: 'Failed to get vendors needing review' },
      { status: 500 }
    );
  }
}
