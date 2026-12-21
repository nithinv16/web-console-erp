/**
 * API Route: Process Subscription Payment Reminders
 * 
 * POST /api/subscriptions/payment-reminders/process
 * 
 * Processes all pending subscription payment reminders
 * Should be called by a cron job daily
 * 
 * Requirements: 18.3
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireCronSecret } from '@/lib/api/route-guard';
import { subscriptionPaymentRemindersService } from '@/lib/services/subscription-payment-reminders';

export async function POST(request: NextRequest) {
  try {
    // Fails closed: 503 when CRON_SECRET is unset, 401 on a missing/wrong secret.
    const cronAuthError = requireCronSecret(request);
    if (cronAuthError) return cronAuthError;
    // Process subscription payment reminders
    const result = await subscriptionPaymentRemindersService.processReminders();

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error processing subscription payment reminders:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to process reminders',
      },
      { status: 500 }
    );
  }
}
