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
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
import { verifyHmacSignature } from '@/lib/api/route-guard';

// Determine which WhatsApp provider to use
const WHATSAPP_PROVIDER = process.env.WHATSAPP_PROVIDER || 'authkey';

/** Reject oversized inbound payloads before parsing. */
const MAX_WEBHOOK_BYTES = 256 * 1024;

/** Replay window for provider-supplied event ids. */
const REPLAY_WINDOW_MS = 10 * 60 * 1000;
const seenEventIds = new Map<string, number>();

/**
 * Verify that the request really came from the configured provider.
 *
 * Meta signs the raw body with the app secret (X-Hub-Signature-256).
 * Authkey does not sign, so a shared secret header is required instead.
 * Fails closed: when no verification material is configured the endpoint is
 * refused rather than accepting anonymous payloads.
 */
async function verifyWebhookAuthenticity(
  request: NextRequest,
  rawBody: string
): Promise<{ ok: boolean; reason?: string }> {
  if (WHATSAPP_PROVIDER === 'authkey') {
    const expected = process.env.WHATSAPP_WEBHOOK_SECRET || process.env.AUTHKEY_WEBHOOK_SECRET;

    if (!expected) {
      return { ok: false, reason: 'WHATSAPP_WEBHOOK_SECRET is not configured' };
    }

    const provided =
      request.headers.get('x-webhook-secret') ||
      request.headers.get('x-authkey-secret') ||
      request.nextUrl.searchParams.get('token');

    if (!provided) return { ok: false, reason: 'Missing webhook secret header' };

    // Constant-time comparison over equal-length inputs.
    const { timingSafeEqual } = await import('crypto');
    const a = Buffer.from(provided);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return { ok: false, reason: 'Webhook secret mismatch' };
    }
    return { ok: true };
  }

  // Meta / WhatsApp Cloud API
  const appSecret = process.env.WHATSAPP_APP_SECRET || process.env.META_APP_SECRET;
  if (!appSecret) {
    return { ok: false, reason: 'WHATSAPP_APP_SECRET is not configured' };
  }

  const signature = request.headers.get('x-hub-signature-256');
  if (!signature) return { ok: false, reason: 'Missing X-Hub-Signature-256' };

  const valid = await verifyHmacSignature(rawBody, signature, appSecret, 'sha256');
  return valid ? { ok: true } : { ok: false, reason: 'Signature mismatch' };
}

/** Pull a stable provider event id for replay suppression. */
function extractEventId(body: any): string | null {
  const metaId =
    body?.entry?.[0]?.changes?.[0]?.value?.messages?.[0]?.id ||
    body?.entry?.[0]?.changes?.[0]?.value?.statuses?.[0]?.id ||
    body?.entry?.[0]?.id;

  return metaId || body?.message_id || body?.id || null;
}

function isDuplicateEvent(eventId: string): boolean {
  const now = Date.now();

  // Drop expired entries so the map cannot grow without bound.
  for (const [id, seenAt] of seenEventIds) {
    if (now - seenAt > REPLAY_WINDOW_MS) seenEventIds.delete(id);
  }

  if (seenEventIds.has(eventId)) return true;
  seenEventIds.set(eventId, now);
  return false;
}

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
    // SECURITY: the payload phone number drives tenant resolution, AI processing
    // and outbound messaging, so an unauthenticated body let anyone impersonate a
    // provider callback. Read the body once as raw text and verify the provider
    // signature over those exact bytes before parsing.
    const rawBody = await request.text();

    if (rawBody.length > MAX_WEBHOOK_BYTES) {
      return NextResponse.json({ error: 'Payload too large' }, { status: 413 });
    }

    const verification = await verifyWebhookAuthenticity(request, rawBody);
    if (!verification.ok) {
      console.warn('[WhatsApp Webhook] Rejected:', verification.reason);
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 });
    }

    let body: any;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    // Drop duplicate provider retries so a replayed payload cannot re-trigger AI
    // processing and outbound messages.
    const eventId = extractEventId(body);
    if (eventId && isDuplicateEvent(eventId)) {
      return NextResponse.json({ success: true, duplicate: true }, { status: 200 });
    }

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

    // phoneNumber arrives from the inbound webhook payload, i.e. it is fully
    // untrusted. It is interpolated into PostgREST `.or()` filters below, so an
    // injected `,` could append extra OR conditions and resolve to an unrelated
    // tenant's company_id. Strip filter-grammar characters before use.
    const safePhone = sanitizePostgRestFilterValue(phoneNumber);

    // First check if this is a registered business owner
    const { data: user } = await supabase
      .from('users')
      .select('id, company_id')
      .or(`phone.eq.${safePhone},phone.eq.+91${safePhone}`)
      .limit(1)
      .single();

    if ((user as any)?.company_id) {
      return (user as any).company_id;
    }

    // Check if this is a registered customer
    const { data: customer } = await supabase
      .from('customers')
      .select('company_id')
      .or(`phone.eq.${safePhone},phone.eq.+91${safePhone}`)
      .limit(1)
      .single();

    if ((customer as any)?.company_id) {
      return (customer as any).company_id;
    }

    // Demo fallback: never in production, otherwise any unknown phone number
    // would be silently mapped into a real tenant's data.
    const demoCompanyId = process.env.DEMO_COMPANY_ID;
    if (demoCompanyId && process.env.NODE_ENV !== 'production') {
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
