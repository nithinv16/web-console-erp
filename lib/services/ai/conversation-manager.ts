// @ts-nocheck
/**
 * Conversation Manager
 * 
 * Multi-turn conversation tracking and context management
 */

import { createClient } from '@/lib/supabase/server';

export interface ConversationMessage {
    role: 'user' | 'assistant' | 'system';
    content: string;
    timestamp: Date;
}

export class ConversationManager {
    /**
     * Create new conversation session
     */
    static async createSession(params: {
        organizationId: string;
        userId: string;
        title?: string;
    }): Promise<string> {
        const supabase = await createClient();

        const { data, error } = await supabase
            .from('conversation_sessions')
            .insert({
                organization_id: params.organizationId,
                user_id: params.userId,
                title: params.title || 'New Conversation',
                context: [],
                is_active: true,
            })
            .select()
            .single();

        if (error) throw error;

        return data.id;
    }

    /**
     * Add message to conversation
     */
    static async addMessage(params: {
        sessionId: string;
        role: 'user' | 'assistant';
        content: string;
        intent?: string;
        entities?: any;
        confidenceScore?: number;
        citations?: any[];
    }): Promise<string> {
        const supabase = await createClient();

        // Add message
        const { data: message, error } = await supabase
            .from('conversation_messages')
            .insert({
                session_id: params.sessionId,
                role: params.role,
                content: params.content,
                intent: params.intent,
                entities: params.entities,
                confidence_score: params.confidenceScore,
                citations: params.citations,
            })
            .select()
            .single();

        if (error) throw error;

        // Update session context (keep last 10 messages)
        await this.updateSessionContext(params.sessionId);

        // Update session timestamp
        await supabase
            .from('conversation_sessions')
            .update({ last_message_at: new Date().toISOString() })
            .eq('id', params.sessionId);

        return message.id;
    }

    /**
     * Get conversation context (last 10 messages)
     */
    static async getContext(sessionId: string): Promise<ConversationMessage[]> {
        const supabase = await createClient();

        const { data: messages } = await supabase
            .from('conversation_messages')
            .select('role, content, created_at')
            .eq('session_id', sessionId)
            .order('created_at', { ascending: false })
            .limit(10);

        if (!messages) return [];

        return messages.reverse().map(msg => ({
            role: msg.role,
            content: msg.content,
            timestamp: new Date(msg.created_at),
        }));
    }

    /**
     * Update session context in database
     */
    private static async updateSessionContext(sessionId: string): Promise<void> {
        const context = await this.getContext(sessionId);

        const supabase = await createClient();

        await supabase
            .from('conversation_sessions')
            .update({ context: context.slice(-10) }) // Keep last 10
            .eq('id', sessionId);
    }

    /**
     * Get or create active session for user
     */
    static async getOrCreateActiveSession(params: {
        organizationId: string;
        userId: string;
    }): Promise<string> {
        const supabase = await createClient();

        // Check for active session
        const { data: activeSession } = await supabase
            .from('conversation_sessions')
            .select('id')
            .eq('organization_id', params.organizationId)
            .eq('user_id', params.userId)
            .eq('is_active', true)
            .order('last_message_at', { ascending: false })
            .limit(1)
            .single();

        if (activeSession) {
            return activeSession.id;
        }

        // Create new session
        return await this.createSession(params);
    }

    /**
     * End conversation session
     */
    static async endSession(sessionId: string): Promise<void> {
        const supabase = await createClient();

        await supabase
            .from('conversation_sessions')
            .update({ is_active: false })
            .eq('id', sessionId);
    }

    /**
     * Get session history
     */
    static async getSessionHistory(params: {
        organizationId: string;
        userId: string;
        limit?: number;
    }): Promise<any[]> {
        const supabase = await createClient();

        const { data } = await supabase
            .from('conversation_sessions')
            .select('id, title, started_at, last_message_at')
            .eq('organization_id', params.organizationId)
            .eq('user_id', params.userId)
            .order('last_message_at', { ascending: false })
            .limit(params.limit || 20);

        return data || [];
    }
}
