/**
 * API Route: Payment Reminder Configuration
 * 
 * GET /api/whatsapp/payment-reminders/config - Get current configuration
 * PUT /api/whatsapp/payment-reminders/config - Update configuration
 * 
 * Manages payment reminder settings
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';
import { paymentRemindersService } from '@/lib/services/whatsapp/payment-reminders';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient();

    const { data, error } = await supabase
      .from('whatsapp_config')
      .select('payment_reminders_config')
      .single();

    if (error) {
      // Return default config if not found
      return NextResponse.json({
        enabled: true,
        threeDaysBefore: true,
        oneDayBefore: true,
        onDueDate: true,
        sendTime: '09:00',
      });
    }

    return NextResponse.json(data.payment_reminders_config || {
      enabled: true,
      threeDaysBefore: true,
      oneDayBefore: true,
      onDueDate: true,
      sendTime: '09:00',
    });
  } catch (error) {
    console.error('Error getting reminder config:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Unknown error') },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();

    const success = await paymentRemindersService.updateReminderConfig(body);

    if (success) {
      return NextResponse.json({ success: true });
    } else {
      return NextResponse.json(
        { error: 'Failed to update configuration' },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error('Error updating reminder config:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Unknown error') },
      { status: 500 }
    );
  }
}
