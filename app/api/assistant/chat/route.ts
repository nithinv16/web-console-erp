// @ts-nocheck
/**
 * AI Assistant Chat API
 * 
 * Endpoint for conversational AI assistant interactions
 */

import { NextRequest, NextResponse } from 'next/server';
import { ConversationalAssistant, AssistantRequest } from '@/lib/services/aws/conversational-assistant';
import { BedrockClient } from '@/lib/services/aws/bedrock-client';
import { AICacheManager } from '@/lib/services/aws/ai-cache-manager';
import { AICostTracker } from '@/lib/services/aws/ai-cost-tracker';
import { requireUser } from '@/lib/api/route-guard';
import { enforceRateLimit } from '@/lib/middleware/rate-limit';

// Initialize services
const cache = new AICacheManager({
  tableName: process.env.DYNAMODB_CACHE_TABLE || 'erp-ai-cache',
  region: process.env.AWS_REGION || 'ap-south-1',
  ttl: 3600,
});

const costTracker = new AICostTracker({
  tableName: process.env.DYNAMODB_COST_TABLE || 'erp-ai-costs',
  region: process.env.AWS_REGION || 'ap-south-1',
});

const bedrockClient = new BedrockClient(
  {
    region: process.env.AWS_REGION || 'ap-south-1',
    modelId: 'anthropic.claude-v4-1',
  },
  cache,
  costTracker
);

const assistant = new ConversationalAssistant(bedrockClient, cache, costTracker);

export async function POST(request: NextRequest) {
  try {
    // Cookie-session auth. The previous check used the browser singleton client (no
    // session on the server, so always 401) and read profiles.company_id, which does
    // not exist. Tenant = seller = user id.
    const auth = await requireUser();
    if (!auth.ok) return auth.response;
    const limited = await enforceRateLimit('assistant-chat', auth.context.userId, { capacity: 20 });
    if (limited) return limited;
    const { supabase, userId } = auth.context;
    const user = { id: userId };

    const { data: profile } = await supabase
      .from('profiles')
      .select('role')
      .eq('id', userId)
      .maybeSingle();
    const companyId = userId;

    const body = await request.json();
    const { message, conversationId, context, stream } = body;

    if (!message || typeof message !== 'string') {
      return NextResponse.json(
        { error: 'Message is required' },
        { status: 400 }
      );
    }
    if (message.length > 4000) {
      return NextResponse.json(
        { error: 'Message must be at most 4000 characters' },
        { status: 400 }
      );
    }

    const assistantRequest: AssistantRequest = {
      message,
      conversationId,
      userId: user.id,
      companyId,
      context: {
        ...(context && typeof context === 'object' && !Array.isArray(context) ? context : {}),
        userRole: profile?.role ?? null,
      },
      stream: stream || false,
    };

    // Handle streaming response
    if (stream) {
      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          try {
            for await (const chunk of assistant.chatStream(assistantRequest)) {
              const data = `data: ${JSON.stringify({ chunk })}\n\n`;
              controller.enqueue(encoder.encode(data));
            }
            controller.enqueue(encoder.encode('data: [DONE]\n\n'));
            controller.close();
          } catch (error) {
            console.error('Streaming error:', error);
            controller.error(error);
          }
        },
      });

      return new Response(stream, {
        headers: {
          'Content-Type': 'text/event-stream',
          'Cache-Control': 'no-cache',
          'Connection': 'keep-alive',
        },
      });
    }

    // Handle regular response
    const response = await assistant.chat(assistantRequest);

    // Log conversation to database
    await supabase.from('ai_conversations').insert({
      conversation_id: response.conversationId,
      user_id: user.id,
      company_id: companyId,
      message_type: 'user',
      content: message,
      created_at: new Date().toISOString(),
    });

    await supabase.from('ai_conversations').insert({
      conversation_id: response.conversationId,
      user_id: user.id,
      company_id: companyId,
      message_type: 'assistant',
      content: response.message,
      metadata: response.metadata,
      created_at: new Date().toISOString(),
    });

    return NextResponse.json(response);
  } catch (error) {
    console.error('Assistant chat error:', error);
    return NextResponse.json(
      { error: 'Failed to process message', details: undefined },
      { status: 500 }
    );
  }
}
