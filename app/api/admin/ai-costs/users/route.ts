// @ts-nocheck
/**
 * API Route: Cost Per User
 * 
 * Returns cost breakdown by user
 */

import { NextResponse } from 'next/server';
import { getCostMonitor } from '@/lib/services/aws/cost-monitor';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const startTime = searchParams.get('startTime') 
      ? parseInt(searchParams.get('startTime')!) 
      : undefined;
    const endTime = searchParams.get('endTime') 
      ? parseInt(searchParams.get('endTime')!) 
      : undefined;

    const costMonitor = getCostMonitor();
    const userCosts = costMonitor.getCostPerUser(startTime, endTime);

    return NextResponse.json(userCosts);
  } catch (error) {
    console.error('[API] Failed to get user costs:', error);
    return NextResponse.json(
      { error: 'Failed to retrieve user costs' },
      { status: 500 }
    );
  }
}
