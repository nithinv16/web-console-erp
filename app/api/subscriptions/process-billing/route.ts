/**
 * API Route: Process Subscription Billing
 * Generates invoices for subscriptions due for billing
 * Should be called daily via cron job
 * Requirements: 18.2
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireCronSecret } from '@/lib/api/route-guard';
import { subscriptionBillingService } from '@/lib/services/subscription-billing';

export async function POST(request: NextRequest) {
  try {
    // Fails closed: 503 when CRON_SECRET is unset, 401 on a missing/wrong secret.
    const cronAuthError = requireCronSecret(request);
    if (cronAuthError) return cronAuthError;
    // Generate invoices for all due subscriptions
    const results = await subscriptionBillingService.generateDueInvoices();

    // Retry failed payments
    const retryResults = await subscriptionBillingService.retryFailedPayments();

    return NextResponse.json({
      success: true,
      invoice_generation: {
        success: results.success,
        failed: results.failed,
        // Per-item error strings stay in the server log; only the count is returned.
        errors: Array.isArray(results.errors) ? results.errors.length : 0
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
        details: undefined
      },
      { status: 500 }
    );
  }
}
