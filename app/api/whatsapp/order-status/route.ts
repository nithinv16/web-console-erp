// @ts-nocheck
/**
 * WhatsApp Order Status Query API
 */

import { NextRequest, NextResponse } from 'next/server';
import { orderStatusService } from '@/lib/services/whatsapp/order-status';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { phoneNumber, message, customerId } = body;

    if (!phoneNumber || !message) {
      return NextResponse.json(
        { error: 'Missing required fields: phoneNumber, message' },
        { status: 400 }
      );
    }

    const result = await orderStatusService.processStatusQuery({
      phoneNumber,
      message,
      customerId,
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error('Error processing order status query:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

