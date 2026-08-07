// @ts-nocheck
/**
 * WhatsApp Business API Integration Service
 * 
 * Provides comprehensive WhatsApp integration for:
 * - Sending invoices, quotations, and payment reminders
 * - Receiving and parsing customer orders
 * - Sending daily business summaries
 * - Sharing product catalogs
 * - Payment confirmations
 * 
 * Requirements: 22.1, 22.2, 22.3, 22.4, 22.5, 22.6, 22.7
 */

import { nlpEngine } from './nlp-engine';
import { LanguageManager } from './language-manager';

// WhatsApp message types
export interface WhatsAppMessage {
  to: string; // Phone number with country code (e.g., +919876543210)
  type: 'text' | 'document' | 'image' | 'template' | 'interactive';
  content: string | Buffer;
  templateName?: string;
  templateParams?: string[];
  caption?: string;
  filename?: string;
  mimeType?: string;
}

// Incoming message structure
export interface IncomingWhatsAppMessage {
  from: string;
  messageId: string;
  timestamp: Date;
  type: 'text' | 'image' | 'document' | 'audio';
  content: string;
  mediaUrl?: string;
}

// Parsed order from WhatsApp message
export interface WhatsAppOrder {
  customerId: string;
  customerPhone: string;
  originalMessage: string;
  products: Array<{
    productName: string;
    quantity: number;
    unit?: string;
  }>;
  parsedOrder?: any;
  confidence: number;
  language: 'hi' | 'en' | 'hinglish';
}

// Message delivery status
export interface MessageStatus {
  messageId: string;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  timestamp: Date;
  errorMessage?: string;
}

// WhatsApp template configuration
export interface WhatsAppTemplate {
  name: string;
  language: string;
  category: 'invoice' | 'payment_reminder' | 'payment_confirmation' | 'daily_summary' | 'order_confirmation' | 'catalog';
  components: Array<{
    type: 'header' | 'body' | 'footer' | 'button';
    parameters?: string[];
  }>;
}

// Business summary data
export interface BusinessSummary {
  date: Date;
  totalSales: number;
  totalCollections: number;
  pendingPayments: number;
  lowStockItems: number;
  deliveriesToday: number;
  meetingsToday: number;
  gstDeadlines: Array<{
    type: string;
    dueDate: Date;
    daysRemaining: number;
  }>;
}

/**
 * WhatsApp Business API Integration Service
 */
export class WhatsAppIntegration {
  private apiUrl: string;
  private apiKey: string;
  private phoneNumberId: string;
  private businessAccountId: string;
  private languageManager: LanguageManager;
  private messageQueue: Map<string, WhatsAppMessage[]>;
  private deliveryStatus: Map<string, MessageStatus>;

  constructor() {
    // Initialize from environment variables
    this.apiUrl = process.env.WHATSAPP_API_URL || 'https://graph.facebook.com/v18.0';
    this.apiKey = process.env.WHATSAPP_API_KEY || '';
    this.phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID || '';
    this.businessAccountId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || '';
    
    this.languageManager = new LanguageManager();
    this.messageQueue = new Map();
    this.deliveryStatus = new Map();
  }

  /**
   * Log message
   */
  protected log(message: string): void {
    console.log(`[WhatsAppIntegration] ${message}`);
  }

  /**
   * Handle error
   */
  protected handleError(error: any, context: string): void {
    console.error(`[WhatsAppIntegration] ${context}:`, error);
  }

  /**
   * Initialize WhatsApp service and verify credentials
   */
  async initialize(): Promise<void> {
    try {
      await this.verifyCredentials();
      await this.registerWebhook();
      this.log('WhatsApp service initialized successfully');
    } catch (error) {
      this.handleError(error, 'Failed to initialize WhatsApp service');
      throw error;
    }
  }

  /**
   * Verify WhatsApp Business API credentials
   */
  private async verifyCredentials(): Promise<boolean> {
    if (!this.apiKey || !this.phoneNumberId) {
      throw new Error('WhatsApp API credentials not configured');
    }

    try {
      const response = await fetch(
        `${this.apiUrl}/${this.phoneNumberId}`,
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error(`Credential verification failed: ${response.statusText}`);
      }

      return true;
    } catch (error) {
      this.handleError(error, 'Credential verification failed');
      return false;
    }
  }

  /**
   * Register webhook for incoming messages
   */
  private async registerWebhook(): Promise<void> {
    // Webhook registration logic
    // This would typically be done through the WhatsApp Business API dashboard
    this.log('Webhook registration should be configured in WhatsApp Business API dashboard');
  }

  /**
   * Send a WhatsApp message
   */
  async sendMessage(message: WhatsAppMessage): Promise<string> {
    try {
      const payload = this.buildMessagePayload(message);
      
      const response = await fetch(
        `${this.apiUrl}/${this.phoneNumberId}/messages`,
        {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        }
      );

      if (!response.ok) {
        const error = await response.json();
        throw new Error(`Failed to send message: ${JSON.stringify(error)}`);
      }

      const result = await response.json();
      const messageId = result.messages[0].id;

      // Track message status
      this.deliveryStatus.set(messageId, {
        messageId,
        status: 'sent',
        timestamp: new Date(),
      });

      this.log(`Message sent successfully: ${messageId}`);
      return messageId;
    } catch (error) {
      this.handleError(error, 'Failed to send WhatsApp message');
      throw error;
    }
  }

  /**
   * Build message payload based on message type
   */
  private buildMessagePayload(message: WhatsAppMessage): any {
    const basePayload = {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: message.to,
    };

    switch (message.type) {
      case 'text':
        return {
          ...basePayload,
          type: 'text',
          text: { body: message.content as string },
        };

      case 'document':
        return {
          ...basePayload,
          type: 'document',
          document: {
            link: message.content as string, // URL or base64
            filename: message.filename || 'document.pdf',
            caption: message.caption,
          },
        };

      case 'image':
        return {
          ...basePayload,
          type: 'image',
          image: {
            link: message.content as string,
            caption: message.caption,
          },
        };

      case 'template':
        return {
          ...basePayload,
          type: 'template',
          template: {
            name: message.templateName,
            language: { code: 'en' },
            components: message.templateParams ? [
              {
                type: 'body',
                parameters: message.templateParams.map(param => ({
                  type: 'text',
                  text: param,
                })),
              },
            ] : [],
          },
        };

      default:
        throw new Error(`Unsupported message type: ${message.type}`);
    }
  }

  /**
   * Handle incoming WhatsApp message
   */
  async handleIncomingMessage(message: IncomingWhatsAppMessage): Promise<void> {
    try {
      this.log(`Received message from ${message.from}: ${message.content}`);

      // Check if it's an order message
      if (this.isOrderMessage(message.content)) {
        await this.processOrderMessage(message);
      } else {
        // Handle as general query
        await this.processGeneralQuery(message);
      }
    } catch (error) {
      this.handleError(error, 'Failed to handle incoming message');
      
      // Send error message to user
      await this.sendMessage({
        to: message.from,
        type: 'text',
        content: 'Sorry, I could not process your message. Please try again or contact support.',
      });
    }
  }

  /**
   * Check if message is an order
   */
  private isOrderMessage(content: string): boolean {
    const orderKeywords = [
      'order', 'मंगाना', 'mangana', 'chahiye', 'चाहिए',
      'send', 'भेजो', 'bhejo', 'deliver', 'डिलीवर'
    ];
    
    const lowerContent = content.toLowerCase();
    return orderKeywords.some(keyword => lowerContent.includes(keyword));
  }

  /**
   * Process order message
   */
  private async processOrderMessage(message: IncomingWhatsAppMessage): Promise<void> {
    try {
      // Import order taking service dynamically to avoid circular dependency
      const { whatsappOrderTaking } = await import('./whatsapp-order-taking');
      await whatsappOrderTaking.processOrderMessage(message);
    } catch (error) {
      this.handleError(error, 'Failed to process order message');
      throw error;
    }
  }

  /**
   * Process general query
   */
  private async processGeneralQuery(message: IncomingWhatsAppMessage): Promise<void> {
    try {
      // Use NLP engine to understand query
      const response = await nlpEngine.processQuery({
        text: message.content,
        language: 'hinglish',
      });

      // Send response
      await this.sendMessage({
        to: message.from,
        type: 'text',
        content: response.response,
      });
    } catch (error) {
      this.handleError(error, 'Failed to process general query');
    }
  }

  /**
   * Get message delivery status
   */
  async getMessageStatus(messageId: string): Promise<MessageStatus | null> {
    return this.deliveryStatus.get(messageId) || null;
  }

  /**
   * Update message status (called by webhook)
   */
  async updateMessageStatus(messageId: string, status: MessageStatus['status']): Promise<void> {
    const currentStatus = this.deliveryStatus.get(messageId);
    if (currentStatus) {
      currentStatus.status = status;
      currentStatus.timestamp = new Date();
      this.deliveryStatus.set(messageId, currentStatus);
      
      this.log(`Message ${messageId} status updated to ${status}`);
    }
  }

  /**
   * Send bulk messages with rate limiting
   */
  async sendBulkMessages(messages: WhatsAppMessage[]): Promise<string[]> {
    const messageIds: string[] = [];
    const batchSize = 10; // WhatsApp rate limit
    const delayMs = 1000; // 1 second between batches

    for (let i = 0; i < messages.length; i += batchSize) {
      const batch = messages.slice(i, i + batchSize);
      
      const batchPromises = batch.map(msg => this.sendMessage(msg));
      const batchIds = await Promise.all(batchPromises);
      messageIds.push(...batchIds);

      // Wait before next batch
      if (i + batchSize < messages.length) {
        await new Promise(resolve => setTimeout(resolve, delayMs));
      }
    }

    return messageIds;
  }

  /**
   * Format phone number to WhatsApp format
   */
  formatPhoneNumber(phone: string): string {
    // Remove all non-numeric characters
    let cleaned = phone.replace(/\D/g, '');
    
    // Add country code if not present
    if (!cleaned.startsWith('91') && cleaned.length === 10) {
      cleaned = '91' + cleaned;
    }
    
    return '+' + cleaned;
  }

  /**
   * Validate phone number
   */
  isValidPhoneNumber(phone: string): boolean {
    const formatted = this.formatPhoneNumber(phone);
    // Indian phone numbers: +91 followed by 10 digits
    return /^\+91\d{10}$/.test(formatted);
  }

  /**
   * Get WhatsApp templates
   */
  async getTemplates(): Promise<WhatsAppTemplate[]> {
    try {
      const response = await fetch(
        `${this.apiUrl}/${this.businessAccountId}/message_templates`,
        {
          headers: {
            'Authorization': `Bearer ${this.apiKey}`,
          },
        }
      );

      if (!response.ok) {
        throw new Error('Failed to fetch templates');
      }

      const data = await response.json();
      return data.data || [];
    } catch (error) {
      this.handleError(error, 'Failed to get WhatsApp templates');
      return [];
    }
  }

  /**
   * Check if WhatsApp service is configured
   */
  isConfigured(): boolean {
    return !!(this.apiKey && this.phoneNumberId && this.businessAccountId);
  }

  /**
   * Get service health status
   */
  async getHealthStatus(): Promise<{
    configured: boolean;
    connected: boolean;
    messagesSent: number;
    messagesDelivered: number;
    messagesFailed: number;
  }> {
    const statuses = Array.from(this.deliveryStatus.values());
    
    return {
      configured: this.isConfigured(),
      connected: await this.verifyCredentials().catch(() => false),
      messagesSent: statuses.length,
      messagesDelivered: statuses.filter(s => s.status === 'delivered' || s.status === 'read').length,
      messagesFailed: statuses.filter(s => s.status === 'failed').length,
    };
  }
}

// Export singleton instance
export const whatsappIntegration = new WhatsAppIntegration();
