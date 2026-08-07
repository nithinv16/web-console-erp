// @ts-nocheck
/**
 * WhatsApp Services Index
 * 
 * Exports all WhatsApp-related services for easy importing.
 */

// Core services
export { authkeyWhatsApp, AuthkeyWhatsAppAPI } from './authkey-adapter';
export type { SendMessageResult, MessageTemplate, MessageType, MessageStatus } from './authkey-adapter';

// Template management
export { whatsappTemplates } from './whatsapp-templates';
export type { TemplateConfig, RateLimitResult, TemplateSendRecord } from './whatsapp-templates';

// Conversation tracking
export { whatsappConversations } from './whatsapp-conversations';
export type {
    Conversation,
    ConversationContext,
    MessageRecord
} from './whatsapp-conversations';

// Existing services (if they exist)
export { dailySummaryService } from './daily-summary';
export { paymentRemindersService } from './payment-reminders';

/**
 * Convenience function to send a template message with rate limiting
 */
import { authkeyWhatsApp } from './authkey-adapter';
import { whatsappTemplates } from './whatsapp-templates';
import { whatsappConversations } from './whatsapp-conversations';

export async function sendTemplateMessage(
    phoneNumber: string,
    templateKey: string,
    variables: Record<string, string>,
    options?: {
        companyId?: string;
        userId?: string;
        orderId?: string;
        skipRateLimit?: boolean;
    }
): Promise<{ success: boolean; error?: string; messageId?: string }> {
    try {
        // Get template config
        const template = await whatsappTemplates.getTemplate(templateKey);
        if (!template) {
            return { success: false, error: `Template not found: ${templateKey}` };
        }

        if (!template.isEnabled) {
            return { success: false, error: `Template disabled: ${templateKey}` };
        }

        // Check rate limit
        if (!options?.skipRateLimit) {
            const rateLimit = await whatsappTemplates.checkRateLimit(phoneNumber, templateKey);
            if (!rateLimit.allowed) {
                return { success: false, error: rateLimit.reason || 'Rate limit exceeded' };
            }
        }

        // Build message from variables
        const message = Object.values(variables).join(' | ');

        // Send via authkey
        const result = await authkeyWhatsApp.sendTextMessage(phoneNumber, message);

        // Log the send
        await whatsappTemplates.logTemplateSend({
            templateKey,
            phoneNumber,
            userId: options?.userId,
            companyId: options?.companyId,
            relatedOrderId: options?.orderId,
            variablesUsed: variables,
            languageUsed: 'hinglish',
            status: result.success ? 'sent' : 'failed',
            authkeyResponse: result,
            errorMessage: result.error
        });

        // Update conversation
        await whatsappConversations.updateConversation(
            phoneNumber,
            message,
            'outbound'
        );

        // Log message
        await whatsappConversations.logMessage({
            phoneNumber,
            direction: 'outbound',
            messageType: 'template',
            content: message,
            templateKey,
            templateVariables: variables,
            relatedUserId: options?.userId,
            relatedOrderId: options?.orderId,
            status: result.success ? 'sent' : 'failed',
            authkeyMessageId: result.messageId,
            errorMessage: result.error
        });

        return result;

    } catch (error) {
        console.error('[WhatsApp] Error sending template:', error);
        return {
            success: false,
            error: error instanceof Error ? error.message : 'Unknown error'
        };
    }
}

/**
 * Process incoming WhatsApp message
 */
export async function processIncomingMessage(
    phoneNumber: string,
    messageContent: string,
    messageId?: string
): Promise<{ processed: boolean; response?: string }> {
    try {
        // Get or create conversation
        const conversation = await whatsappConversations.getOrCreateConversation(phoneNumber);

        // Log incoming message
        await whatsappConversations.logMessage({
            phoneNumber,
            direction: 'inbound',
            messageType: 'text',
            content: messageContent,
            relatedUserId: conversation.userId,
            authkeyMessageId: messageId,
            status: 'processed'
        });

        // Update conversation
        await whatsappConversations.updateConversation(
            phoneNumber,
            messageContent,
            'inbound'
        );

        // The AI agent will be called separately by the webhook handler
        return { processed: true };

    } catch (error) {
        console.error('[WhatsApp] Error processing incoming:', error);
        return { processed: false };
    }
}
