// @ts-nocheck
/**
 * Notification Service
 * 
 * Handles automated notifications across multiple channels (in-app, email, SMS, push)
 * Supports notification templates, preferences, scheduling, and delivery tracking.
 * 
 * Requirements: 20.1, 20.2, 20.3, 20.4, 20.7
 */

import { createClient } from '@/lib/api/client';
import { BaseService } from './base';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import toast from 'react-hot-toast';

const supabase = createClient();

export type NotificationType = 'email' | 'sms' | 'in_app' | 'push';
export type NotificationPriority = 'low' | 'normal' | 'high' | 'urgent';
export type DeliveryStatus = 'pending' | 'sent' | 'delivered' | 'failed' | 'cancelled';
export type NotificationFrequency = 'immediate' | 'hourly' | 'daily' | 'weekly' | 'never';

export interface NotificationTemplate {
  id: string;
  company_id: string;
  template_code: string;
  template_name: string;
  notification_type: NotificationType;
  subject?: string;
  body_template: string;
  variables: string[];
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: string;
  company_id: string;
  user_id: string;
  notification_type: NotificationType;
  priority: NotificationPriority;
  category?: string;
  title: string;
  message: string;
  data?: Record<string, any>;
  is_read: boolean;
  read_at?: string;
  sent_at?: string;
  delivery_status: DeliveryStatus;
  error_message?: string;
  retry_count: number;
  max_retries: number;
  scheduled_for?: string;
  expires_at?: string;
  reference_type?: string;
  reference_id?: string;
  created_at: string;
  updated_at: string;
}

export interface NotificationPreference {
  id: string;
  user_id: string;
  company_id: string;
  category: string;
  email_enabled: boolean;
  sms_enabled: boolean;
  in_app_enabled: boolean;
  push_enabled: boolean;
  frequency: NotificationFrequency;
  quiet_hours_start?: string;
  quiet_hours_end?: string;
  created_at: string;
  updated_at: string;
}

export interface NotificationSubscription {
  id: string;
  user_id: string;
  company_id: string;
  subscription_type: string;
  endpoint?: string;
  keys?: Record<string, any>;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateNotificationInput {
  company_id: string;
  user_id: string;
  notification_type: NotificationType;
  priority?: NotificationPriority;
  category?: string;
  title: string;
  message: string;
  data?: Record<string, any>;
  scheduled_for?: string;
  expires_at?: string;
  reference_type?: string;
  reference_id?: string;
}

export interface SendNotificationFromTemplateInput {
  company_id: string;
  user_id: string;
  template_code: string;
  variables: Record<string, any>;
  priority?: NotificationPriority;
  scheduled_for?: string;
  reference_type?: string;
  reference_id?: string;
}

export interface NotificationSummary {
  user_id: string;
  company_id: string;
  unread_count: number;
  urgent_count: number;
  today_count: number;
  last_notification_at?: string;
}

export class NotificationService extends BaseService<Notification> {
  constructor() {
    super(supabase, 'notifications');
  }

  /**
   * Create a notification
   * Requirement 20.1: Automated notifications
   */
  async createNotification(input: CreateNotificationInput): Promise<Notification> {
    try {
      // Check user preferences
      const preferences = await this.getUserPreferences(input.user_id, input.company_id, input.category);
      
      // Check if notification type is enabled
      const typeEnabled = this.isNotificationTypeEnabled(preferences, input.notification_type);
      if (!typeEnabled) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          `${input.notification_type} notifications are disabled for this user`
        );
      }

      // Check quiet hours
      if (preferences && !this.isWithinQuietHours(preferences)) {
        // Schedule for after quiet hours if immediate
        if (!input.scheduled_for) {
          input.scheduled_for = this.getNextAvailableTime(preferences);
        }
      }

      const notificationData = {
        ...input,
        priority: input.priority || 'normal',
        delivery_status: 'pending' as DeliveryStatus,
        retry_count: 0,
        max_retries: 3,
        is_read: false,
      };

      const notification = await this.create(notificationData);

      // Send immediately if not scheduled and in-app
      if (!input.scheduled_for && input.notification_type === 'in_app') {
        await this.deliverInAppNotification(notification);
      }

      return notification;
    } catch (error) {
      console.error('Error creating notification:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to create notification',
        { error }
      );
    }
  }

  /**
   * Send notification from template
   * Requirement 20.1: Email notification templates
   */
  async sendNotificationFromTemplate(
    input: SendNotificationFromTemplateInput
  ): Promise<Notification[]> {
    try {
      // Get template
      const template = await this.getTemplate(input.company_id, input.template_code);
      if (!template) {
        throw new ApiError(
          ErrorCode.NOT_FOUND,
          `Template ${input.template_code} not found`
        );
      }

      // Render template
      const rendered = this.renderTemplate(template, input.variables);

      // Create notification for each enabled type
      const notifications: Notification[] = [];
      const preferences = await this.getUserPreferences(
        input.user_id,
        input.company_id,
        input.template_code
      );

      // Determine which notification types to send
      const typesToSend: NotificationType[] = [];
      if (this.isNotificationTypeEnabled(preferences, 'in_app')) {
        typesToSend.push('in_app');
      }
      if (this.isNotificationTypeEnabled(preferences, 'email')) {
        typesToSend.push('email');
      }
      if (this.isNotificationTypeEnabled(preferences, 'sms')) {
        typesToSend.push('sms');
      }
      if (this.isNotificationTypeEnabled(preferences, 'push')) {
        typesToSend.push('push');
      }

      for (const type of typesToSend) {
        const notification = await this.createNotification({
          company_id: input.company_id,
          user_id: input.user_id,
          notification_type: type,
          priority: input.priority,
          category: input.template_code,
          title: rendered.subject || template.template_name,
          message: rendered.body,
          data: input.variables,
          scheduled_for: input.scheduled_for,
          reference_type: input.reference_type,
          reference_id: input.reference_id,
        });
        notifications.push(notification);
      }

      return notifications;
    } catch (error) {
      console.error('Error sending notification from template:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to send notification from template',
        { error }
      );
    }
  }

  /**
   * Get notifications for a user
   */
  async getUserNotifications(
    userId: string,
    companyId: string,
    options?: {
      unreadOnly?: boolean;
      category?: string;
      limit?: number;
      offset?: number;
    }
  ): Promise<Notification[]> {
    try {
      let query = supabase
        .from('notifications')
        .select('*')
        .eq('user_id', userId)
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });

      if (options?.unreadOnly) {
        query = query.eq('is_read', false);
      }

      if (options?.category) {
        query = query.eq('category', options.category);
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

      return data as Notification[];
    } catch (error) {
      console.error('Error fetching user notifications:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch user notifications',
        { error }
      );
    }
  }

  /**
   * Mark notification as read
   */
  async markAsRead(notificationId: string): Promise<void> {
    try {
      const { error } = await supabase.rpc('mark_notification_read', {
        notification_id: notificationId,
      });

      if (error) throw error;
    } catch (error) {
      console.error('Error marking notification as read:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to mark notification as read',
        { error }
      );
    }
  }

  /**
   * Mark all notifications as read
   */
  async markAllAsRead(userId: string, companyId: string): Promise<number> {
    try {
      const { data, error } = await supabase.rpc('mark_all_notifications_read', {
        p_user_id: userId,
        p_company_id: companyId,
      });

      if (error) throw error;

      return data as number;
    } catch (error) {
      console.error('Error marking all notifications as read:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to mark all notifications as read',
        { error }
      );
    }
  }

  /**
   * Get unread notification count
   */
  async getUnreadCount(userId: string, companyId: string): Promise<number> {
    try {
      const { data, error } = await supabase.rpc('get_unread_notification_count', {
        p_user_id: userId,
        p_company_id: companyId,
      });

      if (error) throw error;

      return data as number;
    } catch (error) {
      console.error('Error fetching unread count:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch unread count',
        { error }
      );
    }
  }

  /**
   * Get notification summary
   */
  async getNotificationSummary(
    userId: string,
    companyId: string
  ): Promise<NotificationSummary | null> {
    try {
      const { data, error } = await supabase
        .from('notification_summary')
        .select('*')
        .eq('user_id', userId)
        .eq('company_id', companyId)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null;
        throw error;
      }

      return data as NotificationSummary;
    } catch (error) {
      console.error('Error fetching notification summary:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch notification summary',
        { error }
      );
    }
  }

  /**
   * Delete notification
   */
  async deleteNotification(notificationId: string): Promise<void> {
    try {
      await this.delete(notificationId);
    } catch (error) {
      console.error('Error deleting notification:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to delete notification',
        { error }
      );
    }
  }

  /**
   * Get user preferences
   * Requirement 20.7: Notification preferences
   */
  async getUserPreferences(
    userId: string,
    companyId: string,
    category?: string
  ): Promise<NotificationPreference | null> {
    try {
      let query = supabase
        .from('notification_preferences')
        .select('*')
        .eq('user_id', userId)
        .eq('company_id', companyId);

      if (category) {
        query = query.eq('category', category);
      }

      const { data, error } = await query.maybeSingle();

      if (error) throw error;

      return data as NotificationPreference | null;
    } catch (error) {
      console.error('Error fetching user preferences:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch user preferences',
        { error }
      );
    }
  }

  /**
   * Save user preferences
   */
  async saveUserPreferences(
    preferences: Omit<NotificationPreference, 'id' | 'created_at' | 'updated_at'>
  ): Promise<NotificationPreference> {
    try {
      const { data, error } = await supabase
        .from('notification_preferences')
        .upsert(preferences, {
          onConflict: 'user_id,company_id,category',
        })
        .select()
        .single();

      if (error) throw error;

      return data as NotificationPreference;
    } catch (error) {
      console.error('Error saving user preferences:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to save user preferences',
        { error }
      );
    }
  }

  /**
   * Get all preferences for a user
   */
  async getAllUserPreferences(
    userId: string,
    companyId: string
  ): Promise<NotificationPreference[]> {
    try {
      const { data, error } = await supabase
        .from('notification_preferences')
        .select('*')
        .eq('user_id', userId)
        .eq('company_id', companyId)
        .order('category', { ascending: true });

      if (error) throw error;

      return data as NotificationPreference[];
    } catch (error) {
      console.error('Error fetching all user preferences:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch all user preferences',
        { error }
      );
    }
  }

  /**
   * Get notification template
   */
  async getTemplate(
    companyId: string,
    templateCode: string,
    notificationType?: NotificationType
  ): Promise<NotificationTemplate | null> {
    try {
      let query = supabase
        .from('notification_templates')
        .select('*')
        .eq('company_id', companyId)
        .eq('template_code', templateCode)
        .eq('is_active', true);

      if (notificationType) {
        query = query.eq('notification_type', notificationType);
      }

      const { data, error } = await query.maybeSingle();

      if (error) throw error;

      return data as NotificationTemplate | null;
    } catch (error) {
      console.error('Error fetching template:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch template',
        { error }
      );
    }
  }

  /**
   * Get all templates for a company
   */
  async getTemplates(companyId: string): Promise<NotificationTemplate[]> {
    try {
      const { data, error } = await supabase
        .from('notification_templates')
        .select('*')
        .eq('company_id', companyId)
        .eq('is_active', true)
        .order('template_name', { ascending: true });

      if (error) throw error;

      return data as NotificationTemplate[];
    } catch (error) {
      console.error('Error fetching templates:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch templates',
        { error }
      );
    }
  }

  /**
   * Save notification template
   */
  async saveTemplate(
    template: Omit<NotificationTemplate, 'id' | 'created_at' | 'updated_at'> & { id?: string }
  ): Promise<NotificationTemplate> {
    try {
      if (template.id) {
        const { data, error } = await supabase
          .from('notification_templates')
          .update(template)
          .eq('id', template.id)
          .select()
          .single();

        if (error) throw error;
        return data as NotificationTemplate;
      } else {
        const { data, error } = await supabase
          .from('notification_templates')
          .insert(template)
          .select()
          .single();

        if (error) throw error;
        return data as NotificationTemplate;
      }
    } catch (error) {
      console.error('Error saving template:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to save template',
        { error }
      );
    }
  }

  /**
   * Process scheduled notifications
   * This should be called by a cron job or background worker
   */
  async processScheduledNotifications(): Promise<number> {
    try {
      const { data: scheduled, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('delivery_status', 'pending')
        .lte('scheduled_for', new Date().toISOString())
        .limit(100);

      if (error) throw error;

      let processed = 0;
      for (const notification of scheduled || []) {
        try {
          await this.deliverNotification(notification);
          processed++;
        } catch (error) {
          console.error(`Error delivering notification ${notification.id}:`, error);
        }
      }

      return processed;
    } catch (error) {
      console.error('Error processing scheduled notifications:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to process scheduled notifications',
        { error }
      );
    }
  }

  /**
   * Deliver notification based on type
   */
  private async deliverNotification(notification: Notification): Promise<void> {
    try {
      switch (notification.notification_type) {
        case 'in_app':
          await this.deliverInAppNotification(notification);
          break;
        case 'email':
          await this.deliverEmailNotification(notification);
          break;
        case 'sms':
          await this.deliverSMSNotification(notification);
          break;
        case 'push':
          await this.deliverPushNotification(notification);
          break;
      }

      // Update delivery status
      await this.update(notification.id, {
        delivery_status: 'sent',
        sent_at: new Date().toISOString(),
      } as Partial<Notification>);
    } catch (error) {
      console.error(`Error delivering notification ${notification.id}:`, error);
      
      // Update retry count
      const newRetryCount = notification.retry_count + 1;
      const status = newRetryCount >= notification.max_retries ? 'failed' : 'pending';

      await this.update(notification.id, {
        retry_count: newRetryCount,
        delivery_status: status,
        error_message: error instanceof Error ? error.message : 'Unknown error',
      } as Partial<Notification>);

      throw error;
    }
  }

  /**
   * Deliver in-app notification
   */
  private async deliverInAppNotification(notification: Notification): Promise<void> {
    // In-app notifications are already stored in the database
    // This method can be used to trigger real-time updates via Supabase Realtime
    // or to show a toast notification
    if (typeof window !== 'undefined') {
      // Show toast notification
      const toastOptions = {
        duration: 5000,
        icon: this.getPriorityIcon(notification.priority),
      };

      switch (notification.priority) {
        case 'urgent':
          toast.error(notification.title, toastOptions);
          break;
        case 'high':
          toast(notification.title, { ...toastOptions, icon: '⚠️' });
          break;
        default:
          toast.success(notification.title, toastOptions);
      }
    }
  }

  /**
   * Deliver email notification
   * Requirement 20.1: Email notifications
   */
  private async deliverEmailNotification(notification: Notification): Promise<void> {
    // TODO: Integrate with email service (SendGrid, AWS SES, etc.)
    // For now, just log
    console.log('Email notification:', {
      to: notification.user_id,
      subject: notification.title,
      body: notification.message,
    });
  }

  /**
   * Deliver SMS notification
   * Requirement 20.1: SMS notifications
   */
  private async deliverSMSNotification(notification: Notification): Promise<void> {
    // TODO: Integrate with SMS service (Twilio, AWS SNS, etc.)
    // For now, just log
    console.log('SMS notification:', {
      to: notification.user_id,
      message: notification.message,
    });
  }

  /**
   * Deliver push notification
   * Requirement 13.7: Push notification delivery
   */
  private async deliverPushNotification(notification: Notification): Promise<void> {
    try {
      // Get user's push subscriptions
      const { data: subscriptions, error } = await supabase
        .from('push_subscriptions')
        .select('*')
        .eq('user_id', notification.user_id)
        .eq('company_id', notification.company_id)
        .eq('is_active', true);

      if (error) throw error;

      if (!subscriptions || subscriptions.length === 0) {
        console.log('[Notification] No active push subscriptions for user');
        return;
      }

      // Prepare push payload
      const pushPayload = {
        title: notification.title,
        body: notification.message,
        icon: '/icons/icon-192x192.png',
        badge: '/icons/icon-72x72.png',
        data: {
          notification_id: notification.id,
          reference_type: notification.reference_type,
          reference_id: notification.reference_id,
          category: notification.category,
          priority: notification.priority,
          ...notification.data,
        },
        actions: this.getNotificationActions(notification),
        tag: notification.category || 'default',
        requireInteraction: notification.priority === 'urgent',
        vibrate: this.getVibrationPattern(notification.priority),
      };

      // Send to all active subscriptions
      // In production, this should be done via a backend service
      // For now, we'll use the Web Push API directly
      console.log('[Notification] Push notification prepared:', {
        to: notification.user_id,
        subscriptions: subscriptions.length,
        payload: pushPayload,
      });

      // Note: Actual push delivery requires a backend service with VAPID keys
      // This is a placeholder for the integration point
      // You would typically call your backend API here to send the push notification
      
    } catch (error) {
      console.error('[Notification] Failed to deliver push notification:', error);
      throw error;
    }
  }

  /**
   * Get notification actions based on notification type
   */
  private getNotificationActions(notification: Notification): Array<{ action: string; title: string }> {
    const actions: Array<{ action: string; title: string }> = [];

    // Add view action for most notifications
    if (notification.reference_type && notification.reference_id) {
      actions.push({
        action: 'view',
        title: 'View',
      });
    }

    // Add dismiss action
    actions.push({
      action: 'dismiss',
      title: 'Dismiss',
    });

    return actions;
  }

  /**
   * Get vibration pattern based on priority
   */
  private getVibrationPattern(priority: NotificationPriority): number[] {
    switch (priority) {
      case 'urgent':
        return [200, 100, 200, 100, 200]; // More intense
      case 'high':
        return [200, 100, 200]; // Standard
      case 'normal':
        return [200]; // Single vibration
      case 'low':
        return []; // No vibration
      default:
        return [200];
    }
  }

  /**
   * Render template with variables
   */
  private renderTemplate(
    template: NotificationTemplate,
    variables: Record<string, any>
  ): { subject?: string; body: string } {
    let subject = template.subject;
    let body = template.body_template;

    // Replace variables in template
    Object.entries(variables).forEach(([key, value]) => {
      const placeholder = `{{${key}}}`;
      if (subject) {
        subject = subject.replace(new RegExp(placeholder, 'g'), String(value));
      }
      body = body.replace(new RegExp(placeholder, 'g'), String(value));
    });

    return { subject, body };
  }

  /**
   * Check if notification type is enabled for user
   */
  private isNotificationTypeEnabled(
    preferences: NotificationPreference | null,
    type: NotificationType
  ): boolean {
    if (!preferences) return true; // Default to enabled if no preferences

    switch (type) {
      case 'email':
        return preferences.email_enabled;
      case 'sms':
        return preferences.sms_enabled;
      case 'in_app':
        return preferences.in_app_enabled;
      case 'push':
        return preferences.push_enabled;
      default:
        return true;
    }
  }

  /**
   * Check if current time is within quiet hours
   */
  private isWithinQuietHours(preferences: NotificationPreference): boolean {
    if (!preferences.quiet_hours_start || !preferences.quiet_hours_end) {
      return false;
    }

    const now = new Date();
    const currentTime = now.getHours() * 60 + now.getMinutes();

    const [startHour, startMin] = preferences.quiet_hours_start.split(':').map(Number);
    const [endHour, endMin] = preferences.quiet_hours_end.split(':').map(Number);

    const startTime = startHour * 60 + startMin;
    const endTime = endHour * 60 + endMin;

    if (startTime < endTime) {
      return currentTime >= startTime && currentTime <= endTime;
    } else {
      // Quiet hours span midnight
      return currentTime >= startTime || currentTime <= endTime;
    }
  }

  /**
   * Get next available time after quiet hours
   */
  private getNextAvailableTime(preferences: NotificationPreference): string {
    if (!preferences.quiet_hours_end) {
      return new Date().toISOString();
    }

    const now = new Date();
    const [endHour, endMin] = preferences.quiet_hours_end.split(':').map(Number);

    const nextAvailable = new Date(now);
    nextAvailable.setHours(endHour, endMin, 0, 0);

    // If end time is before current time, schedule for tomorrow
    if (nextAvailable <= now) {
      nextAvailable.setDate(nextAvailable.getDate() + 1);
    }

    return nextAvailable.toISOString();
  }

  /**
   * Get priority icon for toast notifications
   */
  private getPriorityIcon(priority: NotificationPriority): string {
    switch (priority) {
      case 'urgent':
        return '🚨';
      case 'high':
        return '⚠️';
      case 'normal':
        return 'ℹ️';
      case 'low':
        return '📝';
      default:
        return 'ℹ️';
    }
  }

  /**
   * Clean up old notifications
   */
  async cleanupOldNotifications(daysToKeep: number = 90): Promise<number> {
    try {
      const { data, error } = await supabase.rpc('cleanup_old_notifications', {
        days_to_keep: daysToKeep,
      });

      if (error) throw error;

      return data as number;
    } catch (error) {
      console.error('Error cleaning up old notifications:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to cleanup old notifications',
        { error }
      );
    }
  }
}

// Export singleton instance
export const notificationService = new NotificationService();
