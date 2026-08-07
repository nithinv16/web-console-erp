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
import { createClient } from '@/lib/supabase';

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
    const supabase = createClient();
    
    // Get authenticated user
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    
    if (authError || !user) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      );
    }

    // Get user's company
    const { data: profile } = await supabase
      .from('profiles')
      .select('company_id, role')
      .eq('id', user.id)
      .single();

    if (!profile?.company_id) {
      return NextResponse.json(
        { error: 'Company not found' },
        { status: 400 }
      );
    }

    const body = await request.json();
    const { message, conversationId, context, stream } = body;

    if (!message || typeof message !== 'string') {
      return NextResponse.json(
        { error: 'Message is required' },
        { status: 400 }
      );
    }

    const assistantRequest: AssistantRequest = {
      message,
      conversationId,
      userId: user.id,
      companyId: profile.company_id,
      context: {
        ...context,
        userRole: profile.role,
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
      company_id: profile.company_id,
      message_type: 'user',
      content: message,
      created_at: new Date().toISOString(),
    });

    await supabase.from('ai_conversations').insert({
      conversation_id: response.conversationId,
      user_id: user.id,
      company_id: profile.company_id,
      message_type: 'assistant',
      content: response.message,
      metadata: response.metadata,
      created_at: new Date().toISOString(),
    });

    return NextResponse.json(response);
  } catch (error) {
    console.error('Assistant chat error:', error);
    return NextResponse.json(
      { error: 'Failed to process message', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
