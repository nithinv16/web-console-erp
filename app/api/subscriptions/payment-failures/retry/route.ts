/**
 * API Route: Process Payment Retries
 * POST /api/subscriptions/payment-failures/retry
 * 
 * Processes scheduled payment retries for failed subscription payments
 * Should be called by cron job daily
 * 
 * Requirements: 18.5
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireCronSecret } from '@/lib/api/route-guard';
import { subscriptionPaymentFailureHandler } from '@/lib/services/subscription-payment-failure-handler';

export async function POST(request: NextRequest) {
  try {
    // Fails closed: 503 when CRON_SECRET is unset, 401 on a missing/wrong secret.
    const cronAuthError = requireCronSecret(request);
    if (cronAuthError) return cronAuthError;
    // Process scheduled retries
    const results = await subscriptionPaymentFailureHandler.processScheduledRetries();

    return NextResponse.json({
      success: true,
      message: 'Payment retries processed successfully',
      results
    });
  } catch (error) {
    console.error('Error processing payment retries:', error);
    return NextResponse.json(
      {
        error: 'Failed to process payment retries',
        details: undefined
      },
      { status: 500 }
    );
  }
}
