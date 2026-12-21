/**
 * WhatsApp Conversations Service
 * 
 * Manages conversation tracking, context, and message history.
 * Provides the context needed for AI agent interactions.
 */

import { createClient } from '@/lib/supabase';
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';

// Conversation record
export interface Conversation {
    id: string;
    phoneNumber: string;
    userId?: string;
    companyId?: string;
    userRole?: 'retailer' | 'wholesaler' | 'manufacturer' | 'distributor' | 'admin' | 'customer';
    lastMessageAt: Date;
    lastMessageContent?: string;
    lastMessageDirection?: 'inbound' | 'outbound';
    context: ConversationContext;
    pendingAction?: string;
    pendingOrderId?: string;
    totalMessages: number;
    aiInteractions: number;
    languagePreference: string;
}

// Conversation context for AI
export interface ConversationContext {
    recentTopics?: string[];
    lastIntent?: string;
    lastOrderDiscussed?: string;
    customerName?: string;
    businessName?: string;
    preferredLanguage?: string;
    pendingQueries?: string[];
    lastSalesQuery?: any;
    lastCreditQuery?: any;
    sessionStartedAt?: string;
}

// Message record
export interface MessageRecord {
    id?: string;
    phoneNumber: string;
    direction: 'inbound' | 'outbound';
    messageType: 'text' | 'template' | 'media' | 'ai_response';
    content: string;
    templateKey?: string;
    templateVariables?: Record<string, string>;
    relatedOrderId?: string;
    relatedUserId?: string;
    aiIntent?: string;
    aiConfidence?: number;
    aiResponse?: string;
    language?: string;
    status?: 'pending' | 'sent' | 'delivered' | 'read' | 'failed' | 'processed';
    errorMessage?: string;
    authkeyMessageId?: string;
}

/**
 * WhatsApp Conversations Service
 */
class WhatsAppConversationsService {

    /**
     * Get or create conversation for a phone number
     */
    async getOrCreateConversation(phoneNumber: string, initialData?: Partial<Conversation>): Promise<Conversation> {
        const supabase = createClient();

        // Try to find existing conversation
        const { data: existing } = await supabase
            .from('whatsapp_conversations')
            .select('*')
            .eq('phone_number', phoneNumber)
            .single();

        if (existing) {
            return this.mapDbToConversation(existing);
        }

        // Create new conversation
        const newConv = {
            phone_number: phoneNumber,
            user_id: initialData?.userId,
            company_id: initialData?.companyId,
            user_role: initialData?.userRole || 'customer',
            context: initialData?.context || {},
            language_preference: initialData?.languagePreference || 'hinglish',
            total_messages: 0,
            ai_interactions: 0,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString()
        };

        const { data, error } = await supabase
            .from('whatsapp_conversations')
            .insert(newConv as any)
            .select()
            .single();

        if (error) {
            console.error('[WhatsAppConversations] Error creating conversation:', error);
            // Return a default conversation object
            return {
                id: '',
                phoneNumber,
                context: {},
                totalMessages: 0,
                aiInteractions: 0,
                languagePreference: 'hinglish',
                lastMessageAt: new Date()
            };
        }

        return this.mapDbToConversation(data);
    }

    /**
     * Update conversation after message
     */
    async updateConversation(
        phoneNumber: string,
        messageContent: string,
        direction: 'inbound' | 'outbound',
        additionalUpdates?: Partial<Conversation>
    ): Promise<void> {
        const supabase = createClient();

        const updates: Record<string, any> = {
            last_message_at: new Date().toISOString(),
            last_message_content: messageContent.substring(0, 500),
            last_message_direction: direction,
            updated_at: new Date().toISOString()
        };

        if (additionalUpdates?.context) {
            updates.context = additionalUpdates.context;
        }
        if (additionalUpdates?.pendingAction !== undefined) {
            updates.pending_action = additionalUpdates.pendingAction;
        }
        if (additionalUpdates?.pendingOrderId !== undefined) {
            updates.pending_order_id = additionalUpdates.pendingOrderId;
        }
        if (additionalUpdates?.userRole) {
            updates.user_role = additionalUpdates.userRole;
        }
        if (additionalUpdates?.userId) {
            updates.user_id = additionalUpdates.userId;
        }
        if (additionalUpdates?.companyId) {
            updates.company_id = additionalUpdates.companyId;
        }

        // Increment message count (function may not exist)
        try {
            await (supabase as any).rpc('increment_conversation_messages', {
                p_phone_number: phoneNumber,
                p_is_ai: direction === 'outbound'
            });
        } catch {
            // Function may not exist, just continue
        }

        await (supabase as any)
            .from('whatsapp_conversations')
            .update(updates)
            .eq('phone_number', phoneNumber);
    }

    /**
     * Update conversation context for AI
     */
    async updateContext(phoneNumber: string, contextUpdates: Partial<ConversationContext>): Promise<void> {
        const supabase = createClient();

        // Get current context
        const { data } = await (supabase as any)
            .from('whatsapp_conversations')
            .select('context')
            .eq('phone_number', phoneNumber)
            .single();

        const currentContext = (data?.context as ConversationContext) || {};
        const newContext = { ...currentContext, ...contextUpdates };

        await (supabase as any)
            .from('whatsapp_conversations')
            .update({
                context: newContext,
                updated_at: new Date().toISOString()
            })
            .eq('phone_number', phoneNumber);
    }

    /**
     * Log a message
     */
    async logMessage(message: MessageRecord): Promise<string | null> {
        const supabase = createClient();

        const record = {
            phone_number: message.phoneNumber,
            direction: message.direction,
            message_type: message.messageType,
            content: message.content,
            template_key: message.templateKey,
            template_variables: message.templateVariables,
            related_order_id: message.relatedOrderId,
            related_user_id: message.relatedUserId,
            ai_intent: message.aiIntent,
            ai_confidence: message.aiConfidence,
            ai_response: message.aiResponse,
            language: message.language || 'en',
            status: message.status || 'pending',
            error_message: message.errorMessage,
            authkey_message_id: message.authkeyMessageId,
            created_at: new Date().toISOString()
        };

        const { data, error } = await (supabase as any)
            .from('whatsapp_messages')
            .insert(record as any)
            .select('id')
            .single();

        if (error) {
            console.error('[WhatsAppConversations] Error logging message:', error);
            return null;
        }

        return data?.id || null;
    }

    /**
     * Get message history for a phone number
     */
    async getMessageHistory(phoneNumber: string, limit: number = 50): Promise<MessageRecord[]> {
        const supabase = createClient();

        const { data, error } = await (supabase as any)
            .from('whatsapp_messages')
            .select('*')
            .eq('phone_number', phoneNumber)
            .order('created_at', { ascending: false })
            .limit(limit);

        if (error) {
            console.error('[WhatsAppConversations] Error fetching history:', error);
            return [];
        }

        return (data || []).map((row: any) => ({
            id: row.id,
            phoneNumber: row.phone_number,
            direction: row.direction,
            messageType: row.message_type,
            content: row.content,
            templateKey: row.template_key,
            templateVariables: row.template_variables,
            relatedOrderId: row.related_order_id,
            relatedUserId: row.related_user_id,
            aiIntent: row.ai_intent,
            aiConfidence: row.ai_confidence,
            aiResponse: row.ai_response,
            language: row.language,
            status: row.status,
            errorMessage: row.error_message,
            authkeyMessageId: row.authkey_message_id
        }));
    }

    /**
     * Get active conversations (last 24 hours)
     */
    async getActiveConversations(hours: number = 24): Promise<Conversation[]> {
        const supabase = createClient();

        const cutoff = new Date(Date.now() - hours * 60 * 60 * 1000).toISOString();

        const { data, error } = await supabase
            .from('whatsapp_conversations')
            .select('*')
            .gte('last_message_at', cutoff)
            .order('last_message_at', { ascending: false });

        if (error) {
            console.error('[WhatsAppConversations] Error fetching active:', error);
            return [];
        }

        return (data || []).map(this.mapDbToConversation);
    }

    /**
     * Search conversations
     */
    async searchConversations(query: string): Promise<Conversation[]> {
        const supabase = createClient();
        const safeQuery = sanitizePostgRestFilterValue(query);

        const { data, error } = await supabase
            .from('whatsapp_conversations')
            .select('*')
            .or(`phone_number.ilike.%${safeQuery}%,last_message_content.ilike.%${safeQuery}%`)
            .order('last_message_at', { ascending: false })
            .limit(50);

        if (error) {
            console.error('[WhatsAppConversations] Error searching:', error);
            return [];
        }

        return (data || []).map(this.mapDbToConversation);
    }

    /**
     * Get conversation context for AI
     */
    async getContextForAI(phoneNumber: string): Promise<ConversationContext & { recentMessages: string[] }> {
        const conversation = await this.getOrCreateConversation(phoneNumber);
        const history = await this.getMessageHistory(phoneNumber, 10);

        return {
            ...conversation.context,
            recentMessages: history.slice(0, 5).map(m =>
                `${m.direction === 'inbound' ? 'User' : 'AI'}: ${m.content?.substring(0, 200)}`
            )
        };
    }

    /**
     * Map database record to Conversation
     */
    private mapDbToConversation(row: any): Conversation {
        return {
            id: row.id,
            phoneNumber: row.phone_number,
            userId: row.user_id,
            companyId: row.company_id,
            userRole: row.user_role,
            lastMessageAt: new Date(row.last_message_at),
            lastMessageContent: row.last_message_content,
            lastMessageDirection: row.last_message_direction,
            context: row.context || {},
            pendingAction: row.pending_action,
            pendingOrderId: row.pending_order_id,
            totalMessages: row.total_messages || 0,
            aiInteractions: row.ai_interactions || 0,
            languagePreference: row.language_preference || 'hinglish'
        };
    }
}

// Export singleton instance
export const whatsappConversations = new WhatsAppConversationsService();

export default whatsappConversations;
