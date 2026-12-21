/**
 * WhatsApp Order Status Query API
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';
import { enforceRateLimit } from '@/lib/middleware/rate-limit';
import { orderStatusService } from '@/lib/services/whatsapp/order-status';

export async function POST(request: NextRequest) {
  try {
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    // Outbound WhatsApp messages cost money and use the business sender: per-user limit.
    const limited = await enforceRateLimit('whatsapp-send', auth.context.userId, { capacity: 30 });
    if (limited) return limited;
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

