// @ts-nocheck
/**
 * WhatsApp Business API Integration
 * 
 * This service provides integration with WhatsApp Business API for:
 * - Sending messages to customers
 * - Managing message templates
 * - Handling webhooks for incoming messages
 * - Tracking message delivery status
 * 
 * Provider: Meta WhatsApp Business Platform
 * Documentation: https://developers.facebook.com/docs/whatsapp/cloud-api
 */

import { createClient } from '@/lib/supabase';

// WhatsApp Business API Configuration
interface WhatsAppConfig {
  phoneNumberId: string;
  accessToken: string;
  webhookVerifyToken: string;
  businessAccountId: string;
  apiVersion: string;
}

// Message Types
export type MessageType = 'text' | 'template' | 'document' | 'image';

// Message Template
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

// Message Status
export type MessageStatus = 'sent' | 'delivered' | 'read' | 'failed';

// Webhook Event Types
export type WebhookEventType = 'message' | 'status' | 'error';

/**
 * WhatsApp Business API Service
 */
export class WhatsAppBusinessAPI {
  private config: WhatsAppConfig;
  private baseUrl: string;

  constructor(config?: Partial<WhatsAppConfig>) {
    this.config = {
      phoneNumberId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
      accessToken: process.env.WHATSAPP_ACCESS_TOKEN || '',
      webhookVerifyToken: process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN || '',
      businessAccountId: process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '',
      apiVersion: process.env.WHATSAPP_API_VERSION || 'v18.0',
      ...config,
    };

    this.baseUrl = `https://graph.facebook.com/${this.config.apiVersion}`;
  }

  /**
   * Send a text message
   */
  async sendTextMessage(to: string, message: string): Promise<SendMessageResult> {
    try {
      const response = await fetch(
        `${this.baseUrl}/${this.config.phoneNumberId}/messages`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.config.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: this.formatPhoneNumber(to),
            type: 'text',
            text: {
              preview_url: false,
              body: message,
            },
          }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(`WhatsApp API Error: ${error.error?.message || 'Unknown error'}`);
      }

      const data = await response.json();
      
      // Log message to database
      await this.logMessage({
        messageId: data.messages[0].id,
        to,
        type: 'text',
        content: message,
        status: 'sent',
      });

      return {
        success: true,
        messageId: data.messages[0].id,
        to,
      };
    } catch (error) {
      console.error('Error sending WhatsApp message:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Send a template message
   */
  async sendTemplateMessage(
    to: string,
    template: MessageTemplate
  ): Promise<SendMessageResult> {
    try {
      const response = await fetch(
        `${this.baseUrl}/${this.config.phoneNumberId}/messages`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.config.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: this.formatPhoneNumber(to),
            type: 'template',
            template: {
              name: template.name,
              language: {
                code: template.language,
              },
              components: template.components,
            },
          }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(`WhatsApp API Error: ${error.error?.message || 'Unknown error'}`);
      }

      const data = await response.json();
      
      // Log message to database
      await this.logMessage({
        messageId: data.messages[0].id,
        to,
        type: 'template',
        content: JSON.stringify(template),
        status: 'sent',
      });

      return {
        success: true,
        messageId: data.messages[0].id,
        to,
      };
    } catch (error) {
      console.error('Error sending WhatsApp template:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Send a document (PDF, Excel, etc.)
   */
  async sendDocument(
    to: string,
    documentUrl: string,
    filename: string,
    caption?: string
  ): Promise<SendMessageResult> {
    try {
      const response = await fetch(
        `${this.baseUrl}/${this.config.phoneNumberId}/messages`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.config.accessToken}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: this.formatPhoneNumber(to),
            type: 'document',
            document: {
              link: documentUrl,
              filename: filename,
              caption: caption,
            },
          }),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(`WhatsApp API Error: ${error.error?.message || 'Unknown error'}`);
      }

      const data = await response.json();
      
      // Log message to database
      await this.logMessage({
        messageId: data.messages[0].id,
        to,
        type: 'document',
        content: documentUrl,
        status: 'sent',
      });

      return {
        success: true,
        messageId: data.messages[0].id,
        to,
      };
    } catch (error) {
      console.error('Error sending WhatsApp document:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Verify webhook signature
   */
  verifyWebhook(mode: string, token: string, challenge: string): string | null {
    if (mode === 'subscribe' && token === this.config.webhookVerifyToken) {
      return challenge;
    }
    return null;
  }

  /**
   * Process incoming webhook
   */
  async processWebhook(body: any): Promise<void> {
    try {
      const entry = body.entry?.[0];
      const changes = entry?.changes?.[0];
      const value = changes?.value;

      if (!value) return;

      // Handle message status updates
      if (value.statuses) {
        for (const status of value.statuses) {
          await this.updateMessageStatus(status.id, status.status);
        }
      }

      // Handle incoming messages
      if (value.messages) {
        for (const message of value.messages) {
          await this.handleIncomingMessage(message);
        }
      }
    } catch (error) {
      console.error('Error processing webhook:', error);
    }
  }

  /**
   * Format phone number to E.164 format
   */
  private formatPhoneNumber(phone: string): string {
    // Remove all non-numeric characters
    let cleaned = phone.replace(/\D/g, '');
    
    // Add country code if not present (assuming India +91)
    if (!cleaned.startsWith('91') && cleaned.length === 10) {
      cleaned = '91' + cleaned;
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
      
      await supabase.from('whatsapp_messages').insert({
        message_id: data.messageId,
        recipient: data.to,
        message_type: data.type,
        content: data.content,
        status: data.status,
        sent_at: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Error logging message:', error);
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
      
      await supabase
        .from('whatsapp_messages')
        .update({
          status,
          updated_at: new Date().toISOString(),
        })
        .eq('message_id', messageId);
    } catch (error) {
      console.error('Error updating message status:', error);
    }
  }

  /**
   * Handle incoming message
   */
  private async handleIncomingMessage(message: any): Promise<void> {
    try {
      const supabase = createClient();
      
      await supabase.from('whatsapp_incoming_messages').insert({
        message_id: message.id,
        from: message.from,
        message_type: message.type,
        content: JSON.stringify(message),
        received_at: new Date(message.timestamp * 1000).toISOString(),
      });
    } catch (error) {
      console.error('Error handling incoming message:', error);
    }
  }
}

// Result types
export interface SendMessageResult {
  success: boolean;
  messageId?: string;
  to?: string;
  error?: string;
}

// Export singleton instance
export const whatsappAPI = new WhatsAppBusinessAPI();
