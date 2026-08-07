// @ts-nocheck
/**
 * API Route: Budget Alerts
 * 
 * Manage budget alerts and notifications
 */

import { NextResponse } from 'next/server';
import { getBudgetAlertManager } from '@/lib/services/aws/budget-alerts';

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const since = searchParams.get('since') 
      ? parseInt(searchParams.get('since')!) 
      : undefined;

    const alertManager = getBudgetAlertManager();
    const alerts = alertManager.getAlertHistory(since);

    return NextResponse.json(alerts);
  } catch (error) {
    console.error('[API] Failed to get alerts:', error);
    return NextResponse.json(
      { error: 'Failed to retrieve alerts' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const { action, alertId, acknowledgedBy } = body;

    const alertManager = getBudgetAlertManager();

    if (action === 'acknowledge' && alertId && acknowledgedBy) {
      const success = alertManager.acknowledgeAlert(alertId, acknowledgedBy);
      return NextResponse.json({ success });
    }

    if (action === 'check') {
      await alertManager.checkAndAlert();
      return NextResponse.json({ success: true });
    }

    return NextResponse.json(
      { error: 'Invalid action' },
      { status: 400 }
    );
  } catch (error) {
    console.error('[API] Failed to process alert action:', error);
    return NextResponse.json(
      { error: 'Failed to process alert action' },
      { status: 500 }
    );
  }
}
