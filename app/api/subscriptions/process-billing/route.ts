// @ts-nocheck
/**
 * API Route: Process Subscription Billing
 * Generates invoices for subscriptions due for billing
 * Should be called daily via cron job
 * Requirements: 18.2
 */

import { NextRequest, NextResponse } from 'next/server';
import { subscriptionBillingService } from '@/lib/services/subscription-billing';

export async function POST(request: NextRequest) {
  try {
    // Verify cron secret to prevent unauthorized access
    const authHeader = request.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;

    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Generate invoices for all due subscriptions
    const results = await subscriptionBillingService.generateDueInvoices();

    // Retry failed payments
    const retryResults = await subscriptionBillingService.retryFailedPayments();

    return NextResponse.json({
      success: true,
      invoice_generation: {
        success: results.success,
        failed: results.failed,
        errors: results.errors
      },
      payment_retry: {
        success: retryResults.success,
        failed: retryResults.failed
      },
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Subscription billing error:', error);
    return NextResponse.json(
      {
        error: 'Failed to process subscription billing',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}

// Allow GET for manual testing
export async function GET(request: NextRequest) {
  try {
    const results = await subscriptionBillingService.generateDueInvoices();
    const retryResults = await subscriptionBillingService.retryFailedPayments();

    return NextResponse.json({
      success: true,
      invoice_generation: results,
      payment_retry: retryResults,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    console.error('Subscription billing error:', error);
    return NextResponse.json(
      {
        error: 'Failed to process subscription billing',
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
