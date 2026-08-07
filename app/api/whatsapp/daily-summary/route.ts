// @ts-nocheck
/**
 * WhatsApp Daily Business Summary API
 */

import { NextRequest, NextResponse } from 'next/server';
import { dailySummaryService } from '@/lib/services/whatsapp/daily-summary';
import { createClient } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { companyId, ownerPhoneNumber, date } = body;

    if (!companyId || !ownerPhoneNumber) {
      return NextResponse.json(
        { error: 'Missing required fields: companyId, ownerPhoneNumber' },
        { status: 400 }
      );
    }

    const result = await dailySummaryService.sendDailySummary({
      companyId,
      ownerPhoneNumber,
      date,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error sending daily summary:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

// Scheduled endpoint (to be called by cron)
export async function GET(request: NextRequest) {
  try {
    await dailySummaryService.scheduleDailySummaries();
    return NextResponse.json({ success: true, message: 'Daily summaries scheduled' });
  } catch (error) {
    console.error('Error scheduling daily summaries:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

