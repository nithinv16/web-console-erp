// @ts-nocheck
/**
 * API Route: Get accuracy trend
 * 
 * GET /api/ocr/accuracy/trend
 * 
 * Task: 21.11 - Add accuracy metrics
 * Requirements: 22.10
 */

import { NextRequest, NextResponse } from 'next/server';
import { accuracyMetricsService } from '@/lib/services/ocr/accuracy-metrics';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const days = parseInt(searchParams.get('days') || '30');
    const vendorId = searchParams.get('vendorId');

    const trend = await accuracyMetricsService.getAccuracyTrend(
      days,
      vendorId || undefined
    );

    return NextResponse.json({
      days,
      vendorId: vendorId || 'all',
      trend,
    });
  } catch (error) {
    console.error('Error getting accuracy trend:', error);
    return NextResponse.json(
      { error: 'Failed to get accuracy trend' },
      { status: 500 }
    );
  }
}
