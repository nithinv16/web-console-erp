/**
 * WhatsApp Send Message API
 * 
 * Endpoint for sending WhatsApp messages
 */

import { NextRequest, NextResponse } from 'next/server';
import { whatsappAPI } from '@/lib/services/whatsapp/whatsapp-business-api';
import { getTemplate } from '@/lib/services/whatsapp/message-templates';
import { requireUser } from '@/lib/api/route-guard';
import { enforceRateLimit } from '@/lib/middleware/rate-limit';

export async function POST(request: NextRequest) {
  try {
    // Cookie-session auth. The previous check used the browser singleton client, which
    // has no session on the server, so every call returned 401.
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    // Outbound WhatsApp messages cost money and use the business sender: per-user limit.
    const limited = await enforceRateLimit('whatsapp-send', auth.context.userId, { capacity: 30 });
    if (limited) return limited;

    const body = await request.json();
    const { to, type, message, template, documentUrl, filename, caption } = body;

    if (!to || typeof to !== 'string' || !/^\+?[0-9]{10,15}$/.test(to.replace(/[\s-]/g, ''))) {
      return NextResponse.json(
        { error: 'A valid recipient phone number is required' },
        { status: 400 }
      );
    }
    if (message !== undefined && (typeof message !== 'string' || message.length > 4096)) {
      return NextResponse.json(
        { error: 'Message must be text of at most 4096 characters' },
        { status: 400 }
      );
    }

    let result;

    switch (type) {
      case 'text':
        if (!message) {
          return NextResponse.json(
            { error: 'Message text is required' },
            { status: 400 }
          );
        }
        result = await whatsappAPI.sendTextMessage(to, message);
        break;

      case 'template':
        if (!template || !template.name || !template.params) {
          return NextResponse.json(
            { error: 'Template name and params are required' },
            { status: 400 }
          );
        }
        const messageTemplate = getTemplate(
          template.name,
          template.language || 'en',
          template.params
        );
        if (!messageTemplate) {
          return NextResponse.json(
            { error: 'Template not found' },
            { status: 404 }
          );
        }
        result = await whatsappAPI.sendTemplateMessage(to, messageTemplate);
        break;

      case 'document':
        if (!documentUrl || !filename) {
          return NextResponse.json(
            { error: 'Document URL and filename are required' },
            { status: 400 }
          );
        }
        result = await whatsappAPI.sendDocument(to, documentUrl, filename, caption);
        break;

      default:
        return NextResponse.json(
          { error: 'Invalid message type' },
          { status: 400 }
        );
    }

    if (result.success) {
      return NextResponse.json({
        success: true,
        messageId: result.messageId,
        to: result.to,
      });
    } else {
      console.error('WhatsApp send failed:', result.error);
      return NextResponse.json(
        { error: 'Failed to send message', code: 'PROVIDER_ERROR' },
        { status: 502 }
      );
    }
  } catch (error) {
    console.error('Send message error:', error);
    return NextResponse.json(
      { error: 'Internal server error' },
      { status: 500 }
    );
  }
}
