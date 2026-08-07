// @ts-nocheck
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
import { subscriptionPaymentRemindersService } from '@/lib/services/subscription-payment-reminders';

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

    // Process subscription payment reminders
    const result = await subscriptionPaymentRemindersService.processReminders();

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error processing subscription payment reminders:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
