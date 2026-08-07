// @ts-nocheck
/**
 * WhatsApp Webhook Endpoint
 * 
 * Handles incoming webhooks from WhatsApp Business API
 * - Webhook verification (GET)
 * - Message status updates (POST)
 * - Incoming messages (POST) - Now routes to Kirana AI Agent
 */

import { NextRequest, NextResponse } from 'next/server';
import { whatsappAPI } from '@/lib/services/whatsapp/whatsapp-business-api';
import { authkeyWhatsApp } from '@/lib/services/whatsapp/authkey-adapter';
import { kiranaAgent } from '@/lib/services/agents/kirana-agent';
import { whatsappChatbot } from '@/lib/services/whatsapp/whatsapp-chatbot';
import { createClient } from '@/lib/supabase';

// Determine which WhatsApp provider to use
const WHATSAPP_PROVIDER = process.env.WHATSAPP_PROVIDER || 'authkey';

/**
 * GET - Webhook verification
 * WhatsApp will send a GET request to verify the webhook
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const mode = searchParams.get('hub.mode');
    const token = searchParams.get('hub.verify_token');
    const challenge = searchParams.get('hub.challenge');

    // For authkey.io, token might be different
    const authkeyToken = searchParams.get('token');

    if (authkeyToken) {
      // Authkey verification
      if (authkeyWhatsApp.verifyWebhook(authkeyToken)) {
        return new NextResponse('OK', { status: 200 });
      }
      return NextResponse.json({ error: 'Invalid token' }, { status: 403 });
    }

    if (!mode || !token || !challenge) {
      return NextResponse.json(
        { error: 'Missing required parameters' },
        { status: 400 }
      );
    }

    // Meta WhatsApp verification
    const verifiedChallenge = whatsappAPI.verifyWebhook(mode, token, challenge);

    if (verifiedChallenge) {
      return new NextResponse(verifiedChallenge, {
        status: 200,
        headers: { 'Content-Type': 'text/plain' },
      });
    }

    return NextResponse.json(
      { error: 'Verification failed' },
      { status: 403 }
    );
  } catch (error) {
    console.error('Webhook verification error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}

/**
 * POST - Process incoming webhooks
 * Handles message status updates and incoming messages
 * Routes messages to Kirana AI Agent for intelligent processing
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    console.log('[WhatsApp Webhook] Received:', JSON.stringify(body).slice(0, 200));

    // Handle different webhook formats based on provider
    if (WHATSAPP_PROVIDER === 'authkey') {
      await processAuthkeyWebhook(body);
    } else {
      await processMetaWebhook(body);
    }

    // WhatsApp expects a 200 OK response
    return NextResponse.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error('Webhook processing error:', error);

    // Still return 200 to prevent retries
    return NextResponse.json({ success: false }, { status: 200 });
  }
}

/**
 * Process Authkey.io webhook format
 */
async function processAuthkeyWebhook(body: any) {
  // Authkey incoming message format
  if (body.message_type === 'incoming' || body.type === 'message') {
    const from = body.from || body.sender;
    const message = body.message || body.text || body.content;

    if (from && message) {
      await handleIncomingMessage(from, message);
    }
  }

  // Delivery status update
  if (body.message_id && body.status) {
    await authkeyWhatsApp.processWebhook(body);
  }
}

/**
 * Process Meta WhatsApp webhook format
 */
async function processMetaWebhook(body: any) {
  const entry = body.entry?.[0];
  const changes = entry?.changes?.[0];
  const value = changes?.value;

  if (!value) return;

  // Handle incoming messages
  if (value.messages) {
    for (const msg of value.messages) {
      const from = msg.from;
      let messageText = '';

      if (msg.type === 'text') {
        messageText = msg.text?.body || '';
      } else if (msg.type === 'interactive') {
        messageText = msg.interactive?.button_reply?.title ||
          msg.interactive?.list_reply?.title || '';
      }

      if (from && messageText) {
        await handleIncomingMessage(from, messageText);
      }
    }
  }

  // Handle status updates
  if (value.statuses) {
    await whatsappAPI.processWebhook(body);
  }
}

/**
 * Handle incoming message - route to AI Agent
 */
async function handleIncomingMessage(phoneNumber: string, message: string) {
  try {
    console.log(`[WhatsApp] Incoming from ${phoneNumber}: ${message}`);

    // Get company ID for this phone number (or use default/demo)
    const companyId = await getCompanyIdForPhone(phoneNumber);

    if (!companyId) {
      // Send onboarding message if not registered
      await sendMessage(phoneNumber,
        'Welcome! Please register your business at our website to use AI assistant.'
      );
      return;
    }

    // Process with Kirana AI Agent
    const response = await kiranaAgent.processMessage(
      message,
      `wa_${phoneNumber}`,
      companyId,
      { phoneNumber, language: 'hinglish' }
    );

    // Send response back to user
    await sendMessage(phoneNumber, response.message);

    // If there are suggestions, send them as a follow-up
    if (response.suggestions && response.suggestions.length > 0) {
      const suggestionsText = '\n\n💡 Try asking:\n' +
        response.suggestions.map(s => `• ${s}`).join('\n');

      // Only send if message isn't too long
      if (response.message.length + suggestionsText.length < 1000) {
        // Suggestions already included
      } else {
        // Send suggestions separately after a short delay
        setTimeout(() => {
          sendMessage(phoneNumber, suggestionsText);
        }, 1000);
      }
    }

  } catch (error) {
    console.error('[WhatsApp] Error handling message:', error);

    // Send error message to user
    await sendMessage(phoneNumber,
      'Sorry, kuch problem ho gayi. Please thodi der baad try karein. 🙏'
    );
  }
}

/**
 * Get company ID for a phone number
 */
async function getCompanyIdForPhone(phoneNumber: string): Promise<string | null> {
  try {
    const supabase = createClient();

    // First check if this is a registered business owner
    const { data: user } = await supabase
      .from('users')
      .select('id, company_id')
      .or(`phone.eq.${phoneNumber},phone.eq.+91${phoneNumber}`)
      .limit(1)
      .single();

    if ((user as any)?.company_id) {
      return (user as any).company_id;
    }

    // Check if this is a registered customer
    const { data: customer } = await supabase
      .from('customers')
      .select('company_id')
      .or(`phone.eq.${phoneNumber},phone.eq.+91${phoneNumber}`)
      .limit(1)
      .single();

    if ((customer as any)?.company_id) {
      return (customer as any).company_id;
    }

    // For demo purposes, return a default company if configured
    const demoCompanyId = process.env.DEMO_COMPANY_ID;
    if (demoCompanyId) {
      return demoCompanyId;
    }

    return null;
  } catch (error) {
    console.error('[WhatsApp] Error getting company:', error);
    return null;
  }
}

/**
 * Send message using configured provider
 */
async function sendMessage(to: string, message: string): Promise<void> {
  if (WHATSAPP_PROVIDER === 'authkey') {
    await authkeyWhatsApp.sendTextMessage(to, message);
  } else {
    await whatsappAPI.sendTextMessage(to, message);
  }
}
