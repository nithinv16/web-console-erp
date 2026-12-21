/**
 * API Route: Payment Reminder Statistics
 * 
 * GET /api/whatsapp/payment-reminders/stats?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
 * 
 * Returns statistics about payment reminders sent
 */

import { NextRequest, NextResponse } from 'next/server';
import { paymentRemindersService } from '@/lib/services/whatsapp/payment-reminders';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const startDate = searchParams.get('startDate');
    const endDate = searchParams.get('endDate');

    // Default to last 30 days if not provided
    const end = endDate || new Date().toISOString().split('T')[0];
    const start = startDate || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const stats = await paymentRemindersService.getReminderStats(start, end);

    return NextResponse.json(stats);
  } catch (error) {
    console.error('Error getting reminder stats:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Unknown error') },
      { status: 500 }
    );
  }
}
