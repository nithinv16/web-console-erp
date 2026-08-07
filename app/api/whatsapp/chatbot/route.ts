// @ts-nocheck
/**
 * WhatsApp Chatbot API
 * 
 * Handles incoming messages and generates automated responses
 */

import { NextRequest, NextResponse } from 'next/server';
import { whatsappChatbot } from '@/lib/services/whatsapp/whatsapp-chatbot';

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

