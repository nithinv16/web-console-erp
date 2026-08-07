// @ts-nocheck
/**
 * Webhook Service
 * 
 * Manages webhook registrations, event triggers, delivery queue, and retry logic.
 * Supports signature verification for secure webhook delivery.
 * 
 * Requirements: 14.3
 */

import { createClient } from '@/lib/api/client';
import { BaseService } from './base';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import crypto from 'crypto';

const supabase = createClient();

export type WebhookStatus = 'pending' | 'sent' | 'failed' | 'cancelled';
export type WebhookEventCategory = 
  | 'order' 
  | 'inventory' 
  | 'customer' 
  | 'payment' 
  | 'purchase' 
  | 'production' 
  | 'shipment';

export interface WebhookRegistration {
  id: string;
  company_id: string;
  name: string;
  url: string;
  secret_key: string;
  events: string[];
  is_active: boolean;
  headers?: Record<string, string>;
  retry_config: {
    max_retries: number;
    retry_delay_seconds: number;
  };
  timeout_seconds: number;
  description?: string;
  created_by?: string;
  created_at: string;
  updated_at: string;
  last_triggered_at?: string;
}

export interface WebhookEvent {
  id: string;
  webhook_registration_id: string;
  company_id: string;
  event_type: string;
  event_data: Record<string, any>;
  status: WebhookStatus;
  http_status_code?: number;
  response_body?: string;
  error_message?: string;
  retry_count: number;
  next_retry_at?: string;
  sent_at?: string;
  created_at: string;
  updated_at: string;
}

export interface WebhookEventType {
  id: string;
  event_type: string;
  category: WebhookEventCategory;
  description?: string;
  payload_schema?: Record<string, any>;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateWebhookInput {
  company_id: string;
  name: string;
  url: string;
  events: string[];
  description?: string;
  headers?: Record<string, string>;
  retry_config?: {
    max_retries: number;
    retry_delay_seconds: number;
  };
  timeout_seconds?: number;
  created_by?: string;
}

export interface UpdateWebhookInput {
  name?: string;
  url?: string;
  events?: string[];
  is_active?: boolean;
  description?: string;
  headers?: Record<string, string>;
  retry_config?: {
    max_retries: number;
    retry_delay_seconds: number;
  };
  timeout_seconds?: number;
}

export interface TriggerWebhookInput {
  company_id: string;
  event_type: string;
  event_data: Record<string, any>;
}

export interface WebhookDeliveryResult {
  success: boolean;
  status_code?: number;
  response_body?: string;
  error?: string;
}

export interface WebhookStatistics {
  total_events: number;
  successful_events: number;
  failed_events: number;
  pending_events: number;
  success_rate: number;
  average_retry_count: number;
}

export class WebhookService extends BaseService<WebhookRegistration> {
  constructor() {
    super(supabase, 'webhook_registrations');
  }

  /**
   * Register a new webhook
   * Requirement 14.3: Webhook registration
   */
  async registerWebhook(input: CreateWebhookInput): Promise<WebhookRegistration> {
    try {
      // Validate URL
      this.validateWebhookUrl(input.url);

      // Validate events
      await this.validateEvents(input.events);

      // Generate secret key for signature verification
      const secret_key = this.generateSecretKey();

      const webhookData = {
        ...input,
        secret_key,
        retry_config: input.retry_config || {
          max_retries: 3,
          retry_delay_seconds: 60,
        },
        timeout_seconds: input.timeout_seconds || 30,
        is_active: true,
      };

      const webhook = await this.create(webhookData);

      return webhook;
    } catch (error) {
      console.error('Error registering webhook:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to register webhook',
        { error }
      );
    }
  }

  /**
   * Update webhook registration
   */
  async updateWebhook(
    webhookId: string,
    input: UpdateWebhookInput
  ): Promise<WebhookRegistration> {
    try {
      // Validate URL if provided
      if (input.url) {
        this.validateWebhookUrl(input.url);
      }

      // Validate events if provided
      if (input.events) {
        await this.validateEvents(input.events);
      }

      const webhook = await this.update(webhookId, input as Partial<WebhookRegistration>);

      return webhook;
    } catch (error) {
      console.error('Error updating webhook:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to update webhook',
        { error }
      );
    }
  }

  /**
   * Delete webhook registration
   */
  async deleteWebhook(webhookId: string): Promise<void> {
    try {
      await this.delete(webhookId);
    } catch (error) {
      console.error('Error deleting webhook:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete webhook',
        { error }
      );
    }
  }

  /**
   * Get webhook by ID
   */
  async getWebhook(webhookId: string): Promise<WebhookRegistration | null> {
    try {
      return await this.getById(webhookId);
    } catch (error) {
      console.error('Error fetching webhook:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch webhook',
        { error }
      );
    }
  }

  /**
   * Get all webhooks for a company
   */
  async getWebhooks(companyId: string): Promise<WebhookRegistration[]> {
    try {
      const { data, error } = await supabase
        .from('webhook_registrations')
        .select('*')
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return data as WebhookRegistration[];
    } catch (error) {
      console.error('Error fetching webhooks:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch webhooks',
        { error }
      );
    }
  }

  /**
   * Get active webhooks for a specific event type
   */
  async getWebhooksForEvent(
    companyId: string,
    eventType: string
  ): Promise<WebhookRegistration[]> {
    try {
      const { data, error } = await supabase
        .from('webhook_registrations')
        .select('*')
        .eq('company_id', companyId)
        .eq('is_active', true)
        .contains('events', [eventType]);

      if (error) throw error;

      return data as WebhookRegistration[];
    } catch (error) {
      console.error('Error fetching webhooks for event:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch webhooks for event',
        { error }
      );
    }
  }

  /**
   * Trigger webhook event
   * Requirement 14.3: Webhook event triggers
   */
  async triggerEvent(input: TriggerWebhookInput): Promise<WebhookEvent[]> {
    try {
      // Get all active webhooks subscribed to this event
      const webhooks = await this.getWebhooksForEvent(
        input.company_id,
        input.event_type
      );

      if (webhooks.length === 0) {
        console.log(`No webhooks registered for event: ${input.event_type}`);
        return [];
      }

      // Create webhook events for each registered webhook
      const events: WebhookEvent[] = [];

      for (const webhook of webhooks) {
        const eventData = {
          webhook_registration_id: webhook.id,
          company_id: input.company_id,
          event_type: input.event_type,
          event_data: input.event_data,
          status: 'pending' as WebhookStatus,
          retry_count: 0,
        };

        const { data, error } = await supabase
          .from('webhook_events')
          .insert(eventData)
          .select()
          .single();

        if (error) {
          console.error('Error creating webhook event:', error);
          continue;
        }

        events.push(data as WebhookEvent);

        // Update last_triggered_at
        await this.update(webhook.id, {
          last_triggered_at: new Date().toISOString(),
        } as Partial<WebhookRegistration>);
      }

      // Process events immediately (in production, this would be done by a background worker)
      // For now, we'll process them asynchronously
      this.processWebhookEvents(events).catch(error => {
        console.error('Error processing webhook events:', error);
      });

      return events;
    } catch (error) {
      console.error('Error triggering webhook event:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to trigger webhook event',
        { error }
      );
    }
  }

  /**
   * Process webhook events (delivery queue)
   * Requirement 14.3: Webhook delivery queue
   */
  async processWebhookEvents(events?: WebhookEvent[]): Promise<number> {
    try {
      let eventsToProcess: WebhookEvent[];

      if (events) {
        eventsToProcess = events;
      } else {
        // Get pending events from database
        const { data, error } = await supabase.rpc('get_pending_webhook_events', {
          p_limit: 100,
        });

        if (error) throw error;
        eventsToProcess = data as any[];
      }

      let processed = 0;

      for (const event of eventsToProcess) {
        try {
          await this.deliverWebhook(event);
          processed++;
        } catch (error) {
          console.error(`Error delivering webhook event ${event.id}:`, error);
        }
      }

      return processed;
    } catch (error) {
      console.error('Error processing webhook events:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to process webhook events',
        { error }
      );
    }
  }

  /**
   * Deliver webhook to endpoint
   * Requirement 14.3: Webhook delivery with retry logic
   */
  private async deliverWebhook(event: any): Promise<void> {
    try {
      // Get webhook registration details
      const webhook = await this.getWebhook(event.webhook_registration_id);
      if (!webhook || !webhook.is_active) {
        await this.updateEventStatus(event.id, 'cancelled', undefined, undefined, 'Webhook is inactive');
        return;
      }

      // Prepare payload
      const payload = {
        event_id: event.id,
        event_type: event.event_type,
        timestamp: new Date().toISOString(),
        data: event.event_data,
      };

      // Generate signature
      const signature = this.generateSignature(payload, webhook.secret_key);

      // Prepare headers
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Webhook-Signature': signature,
        'X-Webhook-Event': event.event_type,
        'X-Webhook-ID': event.id,
        'User-Agent': 'DukaaOn-Webhook/1.0',
        ...webhook.headers,
      };

      // Deliver webhook
      const result = await this.sendWebhookRequest(
        webhook.url,
        payload,
        headers,
        webhook.timeout_seconds
      );

      if (result.success) {
        // Update event status to sent
        await this.updateEventStatus(
          event.id,
          'sent',
          result.status_code,
          result.response_body
        );
      } else {
        // Handle failure with retry logic
        await this.handleWebhookFailure(event, webhook, result);
      }
    } catch (error) {
      console.error(`Error delivering webhook ${event.id}:`, error);
      
      // Handle failure
      const webhook = await this.getWebhook(event.webhook_registration_id);
      if (webhook) {
        await this.handleWebhookFailure(event, webhook, {
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }
  }

  /**
   * Send HTTP request to webhook endpoint
   */
  private async sendWebhookRequest(
    url: string,
    payload: any,
    headers: Record<string, string>,
    timeoutSeconds: number
  ): Promise<WebhookDeliveryResult> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), timeoutSeconds * 1000);

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      clearTimeout(timeout);

      const responseBody = await response.text();

      return {
        success: response.ok,
        status_code: response.status,
        response_body: responseBody.substring(0, 1000), // Limit response body size
      };
    } catch (error) {
      if (error instanceof Error) {
        if (error.name === 'AbortError') {
          return {
            success: false,
            error: 'Request timeout',
          };
        }
        return {
          success: false,
          error: error.message,
        };
      }
      return {
        success: false,
        error: 'Unknown error',
      };
    }
  }

  /**
   * Handle webhook delivery failure with retry logic
   * Requirement 14.3: Webhook retry logic
   */
  private async handleWebhookFailure(
    event: WebhookEvent | any,
    webhook: WebhookRegistration,
    result: WebhookDeliveryResult
  ): Promise<void> {
    try {
      // Increment retry count
      const { data: newRetryCount, error: retryError } = await supabase.rpc(
        'increment_webhook_retry_count',
        { p_event_id: event.id }
      );

      if (retryError) throw retryError;

      const retryCount = newRetryCount as number;
      const maxRetries = webhook.retry_config.max_retries;

      if (retryCount >= maxRetries) {
        // Max retries reached, mark as failed
        await this.updateEventStatus(
          event.id,
          'failed',
          result.status_code,
          result.response_body,
          result.error || 'Max retries exceeded'
        );
      } else {
        // Schedule next retry with exponential backoff
        const delaySeconds = webhook.retry_config.retry_delay_seconds * Math.pow(2, retryCount - 1);
        const nextRetryAt = new Date(Date.now() + delaySeconds * 1000).toISOString();

        await this.updateEventStatus(
          event.id,
          'pending',
          result.status_code,
          result.response_body,
          result.error,
          nextRetryAt
        );
      }
    } catch (error) {
      console.error('Error handling webhook failure:', error);
    }
  }

  /**
   * Update webhook event status
   */
  private async updateEventStatus(
    eventId: string,
    status: WebhookStatus,
    httpStatusCode?: number,
    responseBody?: string,
    errorMessage?: string,
    nextRetryAt?: string
  ): Promise<void> {
    try {
      const { error } = await supabase.rpc('update_webhook_event_status', {
        p_event_id: eventId,
        p_status: status,
        p_http_status_code: httpStatusCode,
        p_response_body: responseBody,
        p_error_message: errorMessage,
        p_next_retry_at: nextRetryAt,
      });

      if (error) throw error;
    } catch (error) {
      console.error('Error updating webhook event status:', error);
      throw error;
    }
  }

  /**
   * Get webhook events
   */
  async getWebhookEvents(
    webhookId: string,
    options?: {
      status?: WebhookStatus;
      limit?: number;
      offset?: number;
    }
  ): Promise<WebhookEvent[]> {
    try {
      let query = supabase
        .from('webhook_events')
        .select('*')
        .eq('webhook_registration_id', webhookId)
        .order('created_at', { ascending: false });

      if (options?.status) {
        query = query.eq('status', options.status);
      }

      if (options?.limit) {
        query = query.limit(options.limit);
      }

      if (options?.offset) {
        query = query.range(
          options.offset,
          options.offset + (options.limit || 50) - 1
        );
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as WebhookEvent[];
    } catch (error) {
      console.error('Error fetching webhook events:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch webhook events',
        { error }
      );
    }
  }

  /**
   * Get webhook statistics
   */
  async getWebhookStatistics(
    companyId: string,
    webhookId?: string,
    days: number = 30
  ): Promise<WebhookStatistics> {
    try {
      const { data, error } = await supabase.rpc('get_webhook_statistics', {
        p_company_id: companyId,
        p_webhook_id: webhookId,
        p_days: days,
      });

      if (error) throw error;

      return (data as any[])[0] as WebhookStatistics;
    } catch (error) {
      console.error('Error fetching webhook statistics:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch webhook statistics',
        { error }
      );
    }
  }

  /**
   * Get available event types
   */
  async getEventTypes(category?: WebhookEventCategory): Promise<WebhookEventType[]> {
    try {
      let query = supabase
        .from('webhook_event_types')
        .select('*')
        .eq('is_active', true)
        .order('category', { ascending: true })
        .order('event_type', { ascending: true });

      if (category) {
        query = query.eq('category', category);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as WebhookEventType[];
    } catch (error) {
      console.error('Error fetching event types:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch event types',
        { error }
      );
    }
  }

  /**
   * Test webhook endpoint
   */
  async testWebhook(webhookId: string): Promise<WebhookDeliveryResult> {
    try {
      const webhook = await this.getWebhook(webhookId);
      if (!webhook) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Webhook not found');
      }

      // Create test payload
      const payload = {
        event_id: 'test',
        event_type: 'test.webhook',
        timestamp: new Date().toISOString(),
        data: {
          message: 'This is a test webhook',
          webhook_id: webhookId,
        },
      };

      // Generate signature
      const signature = this.generateSignature(payload, webhook.secret_key);

      // Prepare headers
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Webhook-Signature': signature,
        'X-Webhook-Event': 'test.webhook',
        'X-Webhook-ID': 'test',
        'User-Agent': 'DukaaOn-Webhook/1.0',
        ...webhook.headers,
      };

      // Send test request
      const result = await this.sendWebhookRequest(
        webhook.url,
        payload,
        headers,
        webhook.timeout_seconds
      );

      return result;
    } catch (error) {
      console.error('Error testing webhook:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to test webhook',
        { error }
      );
    }
  }

  /**
   * Generate HMAC signature for webhook verification
   * Requirement 14.3: Webhook signature verification
   */
  generateSignature(payload: any, secretKey: string): string {
    const payloadString = JSON.stringify(payload);
    const hmac = crypto.createHmac('sha256', secretKey);
    hmac.update(payloadString);
    return hmac.digest('hex');
  }

  /**
   * Verify webhook signature
   * Requirement 14.3: Webhook signature verification
   */
  verifySignature(payload: any, signature: string, secretKey: string): boolean {
    const expectedSignature = this.generateSignature(payload, secretKey);
    return crypto.timingSafeEqual(
      Buffer.from(signature),
      Buffer.from(expectedSignature)
    );
  }

  /**
   * Generate secret key for webhook
   */
  private generateSecretKey(): string {
    return crypto.randomBytes(32).toString('hex');
  }

  /**
   * Validate webhook URL
   */
  private validateWebhookUrl(url: string): void {
    try {
      const parsedUrl = new URL(url);
      
      // Only allow HTTPS in production
      if (process.env.NODE_ENV === 'production' && parsedUrl.protocol !== 'https:') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Webhook URL must use HTTPS in production'
        );
      }

      // Disallow localhost/private IPs in production
      if (process.env.NODE_ENV === 'production') {
        const hostname = parsedUrl.hostname;
        if (
          hostname === 'localhost' ||
          hostname === '127.0.0.1' ||
          hostname.startsWith('192.168.') ||
          hostname.startsWith('10.') ||
          hostname.startsWith('172.')
        ) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            'Webhook URL cannot point to private/local addresses'
          );
        }
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Invalid webhook URL format'
      );
    }
  }

  /**
   * Validate event types
   */
  private async validateEvents(events: string[]): Promise<void> {
    if (!events || events.length === 0) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'At least one event type must be specified'
      );
    }

    // Get all valid event types
    const validEventTypes = await this.getEventTypes();
    const validEventTypeNames = validEventTypes.map(et => et.event_type);

    // Check if all provided events are valid
    const invalidEvents = events.filter(e => !validEventTypeNames.includes(e));
    if (invalidEvents.length > 0) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        `Invalid event types: ${invalidEvents.join(', ')}`
      );
    }
  }

  /**
   * Cleanup old webhook events
   */
  async cleanupOldEvents(daysToKeep: number = 90): Promise<number> {
    try {
      const { data, error } = await supabase.rpc('cleanup_old_webhook_events', {
        p_days_to_keep: daysToKeep,
      });

      if (error) throw error;

      return data as number;
    } catch (error) {
      console.error('Error cleaning up old webhook events:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to cleanup old webhook events',
        { error }
      );
    }
  }

  /**
   * Retry failed webhook event
   */
  async retryWebhookEvent(eventId: string): Promise<void> {
    try {
      // Get event details
      const { data: event, error } = await supabase
        .from('webhook_events')
        .select('*')
        .eq('id', eventId)
        .single();

      if (error) throw error;
      if (!event) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Webhook event not found');
      }

      // Reset status to pending
      await this.updateEventStatus(eventId, 'pending');

      // Process the event
      await this.deliverWebhook(event);
    } catch (error) {
      console.error('Error retrying webhook event:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to retry webhook event',
        { error }
      );
    }
  }
}

// Export singleton instance
export const webhookService = new WebhookService();
