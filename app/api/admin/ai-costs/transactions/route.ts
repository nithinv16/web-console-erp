// @ts-nocheck
/**
 * API Route: Cost Per Transaction
 * 
 * Returns cost breakdown by transaction type
 */

import { NextResponse } from 'next/server';
import { getCostMonitor } from '@/lib/services/aws/cost-monitor';

export async function GET() {
  try {
    const costMonitor = getCostMonitor();
    const transactionCosts = costMonitor.getCostPerTransaction();

    return NextResponse.json(transactionCosts);
  } catch (error) {
    console.error('[API] Failed to get transaction costs:', error);
    return NextResponse.json(
      { error: 'Failed to retrieve transaction costs' },
      { status: 500 }
    );
  }
}
