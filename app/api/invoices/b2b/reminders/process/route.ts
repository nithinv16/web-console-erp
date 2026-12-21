/**
 * Automated Reminder Processing API Route
 * 
 * POST /api/invoices/b2b/reminders/process - Process all automated reminders
 * 
 * This endpoint should be called by a cron job or scheduled task
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireCronSecret } from '@/lib/api/route-guard';
import { b2bInvoiceWorkflowService } from '@/lib/services/b2b-invoice-workflow';

export async function POST(request: NextRequest) {
  try {
    // Fails closed: 503 when CRON_SECRET is unset, 401 on a missing/wrong secret.
    const cronAuthError = requireCronSecret(request);
    if (cronAuthError) return cronAuthError;
    const result = await b2bInvoiceWorkflowService.processAutomatedReminders();

    return NextResponse.json({
      success: true,
      ...result,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error processing automated reminders:', error);

    return NextResponse.json(
      { error: 'Failed to process automated reminders' },
      { status: 500 }
    );
  }
}
