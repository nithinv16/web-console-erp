/**
 * Delivery Notifications API
 * 
 * Handles sending SMS and WhatsApp notifications for delivery updates
 */

import { NextRequest, NextResponse } from 'next/server';
import { createServerClient } from '@/lib/supabase-server';

// SMS/WhatsApp service integration (placeholder - integrate with actual service)
async function sendSMS(phone: string, message: string): Promise<boolean> {
  // TODO: Integrate with SMS gateway (e.g., Twilio, MSG91, etc.)
  console.log(`SMS to ${phone}: ${message}`);
  return true;
}

async function sendWhatsApp(phone: string, message: string): Promise<boolean> {
  // TODO: Integrate with WhatsApp Business API
  console.log(`WhatsApp to ${phone}: ${message}`);
  return true;
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createServerClient();
    const orderId = (await params).id;
    const body = await request.json();

    const {
      status,
      message,
      estimated_delivery_time,
      customer_phone,
      sms_enabled = true,
      whatsapp_enabled = true,
      current_lat,
      current_lng,
    } = body;

    // Validate required fields
    if (!status || !message || !customer_phone) {
      return NextResponse.json(
        { error: 'Missing required fields' },
        { status: 400 }
      );
    }

    // Get order details
    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select('*, customers(*)')
      .eq('id', orderId)
      .single();

    if (orderError || !order) {
      return NextResponse.json(
        { error: 'Order not found' },
        { status: 404 }
      );
    }

    // Send notifications
    const notifications: any[] = [];

    if (sms_enabled) {
      const smsSent = await sendSMS(customer_phone, message);
      notifications.push({
        type: 'sms',
        sent: smsSent,
        timestamp: new Date().toISOString(),
      });
    }

    if (whatsapp_enabled) {
      const whatsappSent = await sendWhatsApp(customer_phone, message);
      notifications.push({
        type: 'whatsapp',
        sent: whatsappSent,
        timestamp: new Date().toISOString(),
      });
    }

    // Save notification record
    const { data: notification, error: notificationError } = await supabase
      .from('delivery_notifications')
      .insert({
        order_id: orderId,
        status,
        message,
        estimated_delivery_time,
        current_lat,
        current_lng,
        notification_type: sms_enabled && whatsapp_enabled ? 'both' : sms_enabled ? 'sms' : 'whatsapp',
        sent_at: new Date().toISOString(),
      })
      .select()
      .single();

    if (notificationError) {
      console.error('Error saving notification:', notificationError);
    }

    return NextResponse.json({
      success: true,
      notifications,
      notification_id: notification?.id,
    });
  } catch (error) {
    console.error('Error sending delivery notification:', error);
    return NextResponse.json(
      { error: 'Failed to send notification' },
      { status: 500 }
    );
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createServerClient();
    const orderId = (await params).id;

    // Get notification history for the order
    const { data: notifications, error } = await supabase
      .from('delivery_notifications')
      .select('*')
      .eq('order_id', orderId)
      .order('sent_at', { ascending: false });

    if (error) {
      throw error;
    }

    return NextResponse.json({
      notifications: notifications || [],
    });
  } catch (error) {
    console.error('Error fetching notification history:', error);
    return NextResponse.json(
      { error: 'Failed to fetch notifications' },
      { status: 500 }
    );
  }
}
