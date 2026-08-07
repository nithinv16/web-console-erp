// @ts-nocheck
/**
 * Authkey.io WhatsApp API Adapter
 * 
 * WhatsApp Business API integration using authkey.io provider.
 * Documentation: https://authkey.io/docs
 */

import { createClient } from '@/lib/supabase';

// Authkey Configuration
interface AuthkeyConfig {
    authkey: string;
    senderId: string;  // WhatsApp phone number ID
    baseUrl: string;
}

// Re-export compatible types
export type MessageType = 'text' | 'template' | 'document' | 'image';
export type MessageStatus = 'sent' | 'delivered' | 'read' | 'failed';

export interface SendMessageResult {
    success: boolean;
    messageId?: string;
    to?: string;
    error?: string;
}

export interface MessageTemplate {
    name: string;
    language: string;
    components: TemplateComponent[];
}

export interface TemplateComponent {
    type: 'header' | 'body' | 'footer' | 'button';
    parameters?: TemplateParameter[];
}

export interface TemplateParameter {
    type: 'text' | 'currency' | 'date_time' | 'image' | 'document';
    text?: string;
    currency?: { fallback_value: string; code: string; amount_1000: number };
    date_time?: { fallback_value: string };
    image?: { link: string };
    document?: { link: string; filename: string };
}

/**
 * Authkey.io WhatsApp API Service
 */
export class AuthkeyWhatsAppAPI {
    private config: AuthkeyConfig;

    constructor(config?: Partial<AuthkeyConfig>) {
        this.config = {
            authkey: process.env.AUTHKEY_API_KEY || '',
            senderId: process.env.AUTHKEY_WHATSAPP_SENDER_ID || '',
            // Correct endpoint for authkey.io WhatsApp API
            baseUrl: 'https://console.authkey.io/restapi',
            ...config,
        };

        if (!this.config.authkey) {
            console.warn('[AuthkeyWhatsApp] Missing AUTHKEY_API_KEY environment variable');
        }
    }

    /**
     * Send a text message using default AI_RESPONSE template
     */
    async sendTextMessage(to: string, message: string): Promise<SendMessageResult> {
        // For simple text messages, use the AI_RESPONSE template
        return this.sendWithTemplate(to, 'AI_RESPONSE', { var1: message });
    }

    /**
     * Send message using a specific template from database
     */
    async sendWithTemplate(
        to: string,
        templateKey: string,
        variables: Record<string, string>
    ): Promise<SendMessageResult> {
        try {
            const formattedPhone = this.formatPhoneNumber(to);

            // Get template config from database
            const templateId = await this.getTemplateId(templateKey);

            if (!templateId) {
                console.error(`[AuthkeyWhatsApp] Template not configured: ${templateKey}`);
                return {
                    success: false,
                    error: `Template '${templateKey}' not configured. Please add authkey_template_id in whatsapp_template_config.`
                };
            }

            console.log(`[AuthkeyWhatsApp] Sending ${templateKey} (wid: ${templateId}) to ${formattedPhone}`);

            // Build URL with query parameters
            const params = new URLSearchParams({
                authkey: this.config.authkey,
                mobile: formattedPhone,
                country_code: '91',
                wid: templateId,
                ...variables  // var1, var2, var3, etc.
            });

            const url = `${this.config.baseUrl}/request.php?${params.toString()}`;

            const response = await fetch(url, { method: 'GET' });
            const data = await response.json();

            if (!response.ok || (data.Message && data.Message !== 'Submitted Successfully')) {
                console.error('[AuthkeyWhatsApp] API Error:', JSON.stringify(data));
                return {
                    success: false,
                    error: data.Message || JSON.stringify(data)
                };
            }

            const messageId = data.message_id || `authkey_${Date.now()}`;

            // Log to database
            await this.logMessage({
                messageId,
                to: formattedPhone,
                type: 'template',
                content: JSON.stringify(variables),
                status: 'sent',
            });

            return {
                success: true,
                messageId,
                to: formattedPhone,
            };
        } catch (error) {
            console.error('[AuthkeyWhatsApp] Error sending message:', error);
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            };
        }
    }

    /**
     * Get template ID from database
     */
    private async getTemplateId(templateKey: string): Promise<string | null> {
        try {
            const supabase = createClient();

            // Cast to any since whatsapp_template_config table types aren't generated yet
            const { data, error } = await (supabase as any)
                .from('whatsapp_template_config')
                .select('authkey_template_id, is_enabled')
                .eq('template_key', templateKey)
                .single();

            if (error || !data) {
                console.warn(`[AuthkeyWhatsApp] Template config not found: ${templateKey}`);
                return null;
            }

            if (!data.is_enabled) {
                console.warn(`[AuthkeyWhatsApp] Template disabled: ${templateKey}`);
                return null;
            }

            return data.authkey_template_id || null;
        } catch (error) {
            console.error('[AuthkeyWhatsApp] Error fetching template:', error);
            return null;
        }
    }

    /**
     * Send a template message
     * Note: Authkey uses pre-approved templates, parameters are passed separately
     */
    async sendTemplateMessage(
        to: string,
        template: MessageTemplate
    ): Promise<SendMessageResult> {
        try {
            const formattedPhone = this.formatPhoneNumber(to);

            // Extract body parameters from template
            const bodyParams = template.components
                .find(c => c.type === 'body')
                ?.parameters?.filter(p => p.type === 'text')
                .map(p => p.text) || [];

            const response = await fetch(
                `${this.config.baseUrl}/request`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        authkey: this.config.authkey,
                        mobile: formattedPhone,
                        country_code: '91',
                        template_name: template.name,
                        template_language: template.language || 'en',
                        template_params: bodyParams,
                        sender: this.config.senderId,
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok || data.status !== 'success') {
                throw new Error(`Authkey API Error: ${data.message || 'Unknown error'}`);
            }

            const messageId = data.message_id || `authkey_${Date.now()}`;

            await this.logMessage({
                messageId,
                to: formattedPhone,
                type: 'template',
                content: JSON.stringify(template),
                status: 'sent',
            });

            return {
                success: true,
                messageId,
                to: formattedPhone,
            };
        } catch (error) {
            console.error('[AuthkeyWhatsApp] Error sending template:', error);
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            };
        }
    }

    /**
     * Send a document (PDF, etc.)
     */
    async sendDocument(
        to: string,
        documentUrl: string,
        filename: string,
        caption?: string
    ): Promise<SendMessageResult> {
        try {
            const formattedPhone = this.formatPhoneNumber(to);

            const response = await fetch(
                `${this.config.baseUrl}/request`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        authkey: this.config.authkey,
                        mobile: formattedPhone,
                        country_code: '91',
                        message: caption || filename,
                        sender: this.config.senderId,
                        media: {
                            type: 'document',
                            url: documentUrl,
                            filename: filename,
                        },
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok || data.status !== 'success') {
                throw new Error(`Authkey API Error: ${data.message || 'Unknown error'}`);
            }

            const messageId = data.message_id || `authkey_${Date.now()}`;

            await this.logMessage({
                messageId,
                to: formattedPhone,
                type: 'document',
                content: documentUrl,
                status: 'sent',
            });

            return {
                success: true,
                messageId,
                to: formattedPhone,
            };
        } catch (error) {
            console.error('[AuthkeyWhatsApp] Error sending document:', error);
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            };
        }
    }

    /**
     * Send an image
     */
    async sendImage(
        to: string,
        imageUrl: string,
        caption?: string
    ): Promise<SendMessageResult> {
        try {
            const formattedPhone = this.formatPhoneNumber(to);

            const response = await fetch(
                `${this.config.baseUrl}/request`,
                {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({
                        authkey: this.config.authkey,
                        mobile: formattedPhone,
                        country_code: '91',
                        message: caption || '',
                        sender: this.config.senderId,
                        media: {
                            type: 'image',
                            url: imageUrl,
                        },
                    }),
                }
            );

            const data = await response.json();

            if (!response.ok || data.status !== 'success') {
                throw new Error(`Authkey API Error: ${data.message || 'Unknown error'}`);
            }

            const messageId = data.message_id || `authkey_${Date.now()}`;

            await this.logMessage({
                messageId,
                to: formattedPhone,
                type: 'image',
                content: imageUrl,
                status: 'sent',
            });

            return {
                success: true,
                messageId,
                to: formattedPhone,
            };
        } catch (error) {
            console.error('[AuthkeyWhatsApp] Error sending image:', error);
            return {
                success: false,
                error: error instanceof Error ? error.message : 'Unknown error',
            };
        }
    }

    /**
     * Verify webhook (for Authkey delivery reports)
     */
    verifyWebhook(token: string): boolean {
        return token === process.env.AUTHKEY_WEBHOOK_TOKEN;
    }

    /**
     * Process incoming webhook (delivery reports)
     */
    async processWebhook(body: any): Promise<void> {
        try {
            // Authkey delivery report format
            if (body.message_id && body.status) {
                await this.updateMessageStatus(body.message_id, body.status);
            }

            // Handle incoming message if present
            if (body.from && body.message) {
                await this.handleIncomingMessage(body);
            }
        } catch (error) {
            console.error('[AuthkeyWhatsApp] Error processing webhook:', error);
        }
    }

    /**
     * Format phone number for India
     */
    private formatPhoneNumber(phone: string): string {
        let cleaned = phone.replace(/\D/g, '');

        // Remove leading 91 if present (we'll add country_code separately)
        if (cleaned.startsWith('91') && cleaned.length > 10) {
            cleaned = cleaned.slice(2);
        }

        // Ensure 10 digits
        if (cleaned.length === 10) {
            return cleaned;
        }

        return cleaned;
    }

    /**
     * Log message to database
     */
    private async logMessage(data: {
        messageId: string;
        to: string;
        type: string;
        content: string;
        status: string;
    }): Promise<void> {
        try {
            const supabase = createClient();

            // Cast to any since whatsapp_messages table types aren't generated yet
            await (supabase as any).from('whatsapp_messages').insert({
                message_id: data.messageId,
                recipient: data.to,
                message_type: data.type,
                content: data.content,
                status: data.status,
                provider: 'authkey',
                sent_at: new Date().toISOString(),
            });
        } catch (error) {
            console.error('[AuthkeyWhatsApp] Error logging message:', error);
        }
    }

    /**
     * Update message status
     */
    private async updateMessageStatus(
        messageId: string,
        status: string
    ): Promise<void> {
        try {
            const supabase = createClient();

            await (supabase as any)
                .from('whatsapp_messages')
                .update({
                    status,
                    updated_at: new Date().toISOString(),
                })
                .eq('message_id', messageId);
        } catch (error) {
            console.error('[AuthkeyWhatsApp] Error updating status:', error);
        }
    }

    /**
     * Handle incoming message
     */
    private async handleIncomingMessage(message: any): Promise<void> {
        try {
            const supabase = createClient();

            await (supabase as any).from('whatsapp_incoming_messages').insert({
                message_id: message.message_id || `incoming_${Date.now()}`,
                from: message.from,
                message_type: message.type || 'text',
                content: JSON.stringify(message),
                received_at: new Date().toISOString(),
            });
        } catch (error) {
            console.error('[AuthkeyWhatsApp] Error handling incoming:', error);
        }
    }

    /**
     * Check if API is configured
     */
    isConfigured(): boolean {
        return !!(this.config.authkey && this.config.senderId);
    }
}

// Export singleton instance
export const authkeyWhatsApp = new AuthkeyWhatsAppAPI();

// Default export for backward compatibility
export default authkeyWhatsApp;
