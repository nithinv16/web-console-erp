/**
 * API Route: Subscription Payment Reminder Statistics
 * 
 * GET /api/subscriptions/payment-reminders/stats
 * 
 * Returns statistics about subscription payment reminders sent
 * Requirements: 18.3
 */

import { NextRequest, NextResponse } from 'next/server';
import { subscriptionPaymentRemindersService } from '@/lib/services/subscription-payment-reminders';
import { subDays, format } from 'date-fns';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    // Default to last 30 days if not provided
    const end = endDate || format(new Date(), 'yyyy-MM-dd');
    const start = startDate || format(subDays(new Date(), 30), 'yyyy-MM-dd');

    const stats = await subscriptionPaymentRemindersService.getReminderStats(start, end);

    return NextResponse.json(stats);
  } catch (error) {
    console.error('Error getting subscription reminder stats:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Unknown error') },
      { status: 500 }
    );
  }
}
