// @ts-nocheck
/**
 * API Route: Process Payment Reminders
 * 
 * POST /api/whatsapp/payment-reminders/process
 * 
 * Processes all pending payment reminders
 * Should be called by a cron job daily
 */

import { NextRequest, NextResponse } from 'next/server';
import { paymentRemindersService } from '@/lib/services/whatsapp/payment-reminders';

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

    // Process reminders
    const result = await paymentRemindersService.processReminders();

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error processing payment reminders:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 }
    );
  }
}
