// @ts-nocheck
/**
 * API Route: AI Cost Metrics
 * 
 * Returns comprehensive cost metrics for the admin dashboard
 */

import { NextResponse } from 'next/server';
import { getCostMonitor } from '@/lib/services/aws/cost-monitor';

export async function GET() {
  try {
    const costMonitor = getCostMonitor();
    const metrics = costMonitor.getCostMetrics();

    return NextResponse.json(metrics);
  } catch (error) {
    console.error('[API] Failed to get cost metrics:', error);
    return NextResponse.json(
      { error: 'Failed to retrieve cost metrics' },
      { status: 500 }
    );
  }
}
