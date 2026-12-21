/**
 * Payment Reminder API Routes
 * 
 * POST /api/invoices/b2b/[id]/reminders - Send payment reminder
 */

import { NextRequest, NextResponse } from 'next/server';
import { b2bInvoiceWorkflowService } from '@/lib/services/b2b-invoice-workflow';
import { ApiError } from '@/lib/utils/errors';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const body = await request.json();

    const reminderType = body.reminder_type || 'initial';
    const sendVia = body.send_via || 'email';

    // Validate reminder type
    if (!['initial', '3_days', '1_day', 'overdue'].includes(reminderType)) {
      return NextResponse.json(
        { error: 'Invalid reminder_type. Must be one of: initial, 3_days, 1_day, overdue' },
        { status: 400 }
      );
    }

    // Validate send via
    if (!['email', 'sms', 'whatsapp'].includes(sendVia)) {
      return NextResponse.json(
        { error: 'Invalid send_via. Must be one of: email, sms, whatsapp' },
        { status: 400 }
      );
    }

    const reminder = await b2bInvoiceWorkflowService.sendPaymentReminder(
      (await params).id,
      reminderType,
      sendVia
    );

    return NextResponse.json(reminder, { status: 201 });
  } catch (error) {
    console.error('Error sending payment reminder:', error);

    if (error instanceof ApiError) {
      return NextResponse.json(
        { error: publicErrorMessage(error, 'Request failed') },
        { status: error.message.includes('not found') ? 404 : 500 }
      );
    }

    return NextResponse.json(
      { error: 'Failed to send payment reminder' },
      { status: 500 }
    );
  }
}
