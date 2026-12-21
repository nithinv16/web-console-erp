/**
 * WhatsApp Order Placement API
 * 
 * Handles order placement requests from WhatsApp messages
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';
import { enforceRateLimit } from '@/lib/middleware/rate-limit';
import { orderPlacementService } from '@/lib/services/whatsapp/order-placement';
import { createClient } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  try {
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    // Outbound WhatsApp messages cost money and use the business sender: per-user limit.
    const limited = await enforceRateLimit('whatsapp-send', auth.context.userId, { capacity: 30 });
    if (limited) return limited;
    const body = await request.json();
    const { phoneNumber, customerId, message, imageUrl } = body;

    if (!phoneNumber || !customerId || !message) {
      return NextResponse.json(
        { error: 'Missing required fields: phoneNumber, customerId, message' },
        { status: 400 }
      );
    }

    const result = await orderPlacementService.processOrderPlacement({
      phoneNumber,
      customerId,
      message,
      imageUrl,
    });

    if (result.success) {
      return NextResponse.json(result);
    }

    return NextResponse.json(result, { status: 400 });
  } catch (error) {
    console.error('Error processing order placement:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

