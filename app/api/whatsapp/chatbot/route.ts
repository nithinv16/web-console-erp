/**
 * WhatsApp Chatbot API
 * 
 * Handles incoming messages and generates automated responses
 */

import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/api/route-guard';
import { enforceRateLimit } from '@/lib/middleware/rate-limit';
import { whatsappChatbot } from '@/lib/services/whatsapp/whatsapp-chatbot';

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

    const response = await whatsappChatbot.processMessage({
      phoneNumber,
      message,
      customerId,
    });

    return NextResponse.json(response);
  } catch (error) {
    console.error('Error processing chatbot message:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

