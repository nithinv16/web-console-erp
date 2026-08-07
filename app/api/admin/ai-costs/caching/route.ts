// @ts-nocheck
/**
 * API Route: Caching Metrics
 * 
 * Returns caching effectiveness metrics
 */

import { NextResponse } from 'next/server';
import { getCostMonitor } from '@/lib/services/aws/cost-monitor';

export async function GET() {
  try {
    const costMonitor = getCostMonitor();
    const cachingMetrics = costMonitor.getCachingMetrics();

    return NextResponse.json(cachingMetrics);
  } catch (error) {
    console.error('[API] Failed to get caching metrics:', error);
    return NextResponse.json(
      { error: 'Failed to retrieve caching metrics' },
      { status: 500 }
    );
  }
}
