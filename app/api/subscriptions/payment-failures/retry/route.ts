// @ts-nocheck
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
import { subscriptionPaymentFailureHandler } from '@/lib/services/subscription-payment-failure-handler';

export async function POST(request: NextRequest) {
  try {
    // Verify cron secret for security
    const authHeader = request.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;

    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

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
        details: error instanceof Error ? error.message : 'Unknown error'
      },
      { status: 500 }
    );
  }
}
