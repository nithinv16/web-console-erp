// @ts-nocheck
/**
 * Automated Reminder Processing API Route
 * 
 * POST /api/invoices/b2b/reminders/process - Process all automated reminders
 * 
 * This endpoint should be called by a cron job or scheduled task
 */

import { NextRequest, NextResponse } from 'next/server';
import { b2bInvoiceWorkflowService } from '@/lib/services/b2b-invoice-workflow';
import { ApiError } from '@/lib/utils/errors';

export async function POST(request: NextRequest) {
  try {
    // Optional: Add authentication check for cron job
    const authHeader = request.headers.get('authorization');
    const cronSecret = process.env.CRON_SECRET;

    if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    const result = await b2bInvoiceWorkflowService.processAutomatedReminders();

    return NextResponse.json({
      success: true,
      ...result,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error processing automated reminders:', error);

    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to process automated reminders' },
      { status: 500 }
    );
  }
}
