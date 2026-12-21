/**
 * API Route: Process Payment Reminders
 * 
 * POST /api/whatsapp/payment-reminders/process
 * 
 * Processes all pending payment reminders
 * Should be called by a cron job daily
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireCronSecret } from '@/lib/api/route-guard';
import { paymentRemindersService } from '@/lib/services/whatsapp/payment-reminders';

export async function POST(request: NextRequest) {
  try {
    // Fails closed: 503 when CRON_SECRET is unset, 401 on a missing/wrong secret.
    const cronAuthError = requireCronSecret(request);
    if (cronAuthError) return cronAuthError;
    // Process reminders
    const result = await paymentRemindersService.processReminders();

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error processing payment reminders:', error);
    return NextResponse.json(
      {
        success: false,
        error: 'Failed to process reminders',
      },
      { status: 500 }
    );
  }
}
