/**
 * WhatsApp Daily Business Summary API
 */

import { NextRequest, NextResponse } from 'next/server';
import { dailySummaryService } from '@/lib/services/whatsapp/daily-summary';
import { requireAdmin, requireUser } from '@/lib/api/route-guard';
import { enforceRateLimit } from '@/lib/middleware/rate-limit';

export async function POST(request: NextRequest) {
  try {
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    // Outbound WhatsApp messages cost money and use the business sender: per-user limit.
    const limited = await enforceRateLimit('whatsapp-send', auth.context.userId, { capacity: 30 });
    if (limited) return limited;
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

// Schedules summaries for every business, so it is restricted to administrators.
export async function GET(_request: NextRequest) {
  try {
    const admin = await requireAdmin();
    if (!admin.ok) return admin.response;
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

