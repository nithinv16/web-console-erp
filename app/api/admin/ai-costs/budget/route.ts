// @ts-nocheck
/**
 * API Route: Budget Status
 * 
 * Returns current budget status and alerts
 */

import { NextResponse } from 'next/server';
import { getCostMonitor } from '@/lib/services/aws/cost-monitor';

export async function GET() {
  try {
    const costMonitor = getCostMonitor();
    const budgetStatus = costMonitor.getBudgetStatus();

    return NextResponse.json(budgetStatus);
  } catch (error) {
    console.error('[API] Failed to get budget status:', error);
    return NextResponse.json(
      { error: 'Failed to retrieve budget status' },
      { status: 500 }
    );
  }
}
