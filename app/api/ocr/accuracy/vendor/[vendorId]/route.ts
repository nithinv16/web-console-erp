/**
 * API Route: Get vendor accuracy metrics
 * 
 * GET /api/ocr/accuracy/vendor/[vendorId]
 * 
 * Task: 21.11 - Add accuracy metrics
 * Requirements: 22.10
 */

import { NextRequest, NextResponse } from 'next/server';
import { accuracyMetricsService } from '@/lib/services/ocr/accuracy-metrics';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ vendorId: string }> }
) {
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

    const metrics = await accuracyMetricsService.calculateVendorAccuracy(
      (await params).vendorId,
      new Date(startDate),
      new Date(endDate)
    );

    if (!metrics) {
      return NextResponse.json(
        { error: 'Vendor not found' },
        { status: 404 }
      );
    }

    return NextResponse.json(metrics);
  } catch (error) {
    console.error('Error getting vendor accuracy:', error);
    return NextResponse.json(
      { error: 'Failed to get vendor accuracy metrics' },
      { status: 500 }
    );
  }
}
