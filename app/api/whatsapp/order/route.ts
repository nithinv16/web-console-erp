// @ts-nocheck
/**
 * WhatsApp Order Placement API
 * 
 * Handles order placement requests from WhatsApp messages
 */

import { NextRequest, NextResponse } from 'next/server';
import { orderPlacementService } from '@/lib/services/whatsapp/order-placement';
import { createClient } from '@/lib/supabase';

export async function POST(request: NextRequest) {
  try {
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

