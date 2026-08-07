// @ts-nocheck
/**
 * AI Assistant Conversations List API
 * 
 * Endpoint for listing user's conversations
 */

import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase';

export async function GET(request: NextRequest) {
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

    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get('limit') || '20');
    const offset = parseInt(searchParams.get('offset') || '0');

    // Get unique conversations with latest message
    const { data: conversations, error } = await supabase
      .from('ai_conversations')
      .select('conversation_id, content, created_at, metadata')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) {
      throw error;
    }

    // Group by conversation_id and get latest message
    const conversationMap = new Map();
    
    conversations?.forEach((msg) => {
      if (!conversationMap.has(msg.conversation_id)) {
        conversationMap.set(msg.conversation_id, {
          conversationId: msg.conversation_id,
          lastMessage: msg.content,
          lastMessageAt: msg.created_at,
          metadata: msg.metadata,
        });
      }
    });

    const result = Array.from(conversationMap.values());

    return NextResponse.json({ conversations: result });
  } catch (error) {
    console.error('Get conversations error:', error);
    return NextResponse.json(
      { error: 'Failed to retrieve conversations', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    );
  }
}
