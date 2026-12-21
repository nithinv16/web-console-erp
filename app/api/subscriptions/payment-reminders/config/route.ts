/**
 * API Route: Subscription Payment Reminder Configuration
 * 
 * GET /api/subscriptions/payment-reminders/config - Get current configuration
 * PUT /api/subscriptions/payment-reminders/config - Update configuration
 * 
 * Manages subscription payment reminder settings
 * Requirements: 18.3
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';
import { subscriptionPaymentRemindersService } from '@/lib/services/subscription-payment-reminders';
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(request: NextRequest) {
  try {
    const supabase = createClient();

    const { data, error } = await supabase
      .from('subscription_config')
      .select('payment_reminders_config')
      .single();

    if (error || !data) {
      // Return default config if not found
      return NextResponse.json({
        enabled: true,
        sevenDaysBefore: true,
        onBillingDate: true,
        sendTime: '09:00',
        includePaymentLink: true,
      });
    }

    return NextResponse.json((data as any).payment_reminders_config || {
      enabled: true,
      sevenDaysBefore: true,
      onBillingDate: true,
      sendTime: '09:00',
      includePaymentLink: true,
    });
  } catch (error) {
    console.error('Error getting subscription reminder config:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Unknown error') },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    const body = await request.json();

    const success = await subscriptionPaymentRemindersService.updateReminderConfig(body);

    if (success) {
      return NextResponse.json({ success: true });
    } else {
      return NextResponse.json(
        { error: 'Failed to update configuration' },
        { status: 500 }
      );
    }
  } catch (error) {
    console.error('Error updating subscription reminder config:', error);
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Unknown error') },
      { status: 500 }
    );
  }
}
