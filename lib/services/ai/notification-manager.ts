// @ts-nocheck
/**
 * Notification Manager Service
 * 
 * Implements intelligent notification system with multi-channel support,
 * notification grouping, quiet hours, and user preferences.
 * 
 * Requirements: 24.1, 24.6, 24.7
 */
import { NotConfiguredError } from '@/lib/utils/errors';

export interface SmartNotification {
  id: string;
  type: 'alert' | 'reminder' | 'insight' | 'action_required';
  priority: 'critical' | 'high' | 'medium' | 'low';
  category: 'inventory' | 'payments' | 'gst' | 'insights' | 'unusual_activity' | 'general';
  title: string;
  message: string;
  actionLabel?: string;
  actionUrl?: string;
  channels: ('app' | 'sms' | 'whatsapp' | 'email')[];
  scheduledTime?: Date;
  language: string;
  userId: string;
  metadata?: Record<string, any>;
  createdAt: Date;
  sentAt?: Date;
  readAt?: Date;
  snoozedUntil?: Date;
  markedDone?: boolean;
}

export interface NotificationPreferences {
  userId: string;
  channels: {
    app: boolean;
    sms: boolean;
    whatsapp: boolean;
    email: boolean;
  };
  quietHours: {
    enabled: boolean;
    start: string; // HH:mm format
    end: string;   // HH:mm format
  };
  categories: {
    inventory: boolean;
    payments: boolean;
    gst: boolean;
    insights: boolean;
    unusual_activity: boolean;
    general: boolean;
  };
  frequency: {
    inventory: 'realtime' | 'hourly' | 'daily';
    payments: 'realtime' | 'hourly' | 'daily';
    gst: 'realtime' | 'daily';
    insights: 'daily' | 'weekly';
    unusual_activity: 'realtime';
    general: 'realtime' | 'daily';
  };
}

export interface NotificationGroup {
  category: string;
  notifications: SmartNotification[];
  summary: string;
  priority: 'critical' | 'high' | 'medium' | 'low';
}

// Notification templates in Hindi and English
const NOTIFICATION_TEMPLATES = {
  low_stock: {
    hi: {
      title: 'Stock Kam Hai',
      message: '{{product}} ka stock kam hai - {{quantity}} {{unit}} bacha hai. Order karein.',
      actionLabel: 'Order Karein'
    },
    en: {
      title: 'Low Stock Alert',
      message: '{{product}} stock is low - {{quantity}} {{unit}} remaining. Place order.',
      actionLabel: 'Place Order'
    }
  },
  payment_due: {
    hi: {
      title: 'Payment Due',
      message: '{{customer}} ka payment due hai - ₹{{amount}}. {{days}} din ho gaye.',
      actionLabel: 'Reminder Bhejein'
    },
    en: {
      title: 'Payment Due',
      message: 'Payment due from {{customer}} - ₹{{amount}}. {{days}} days overdue.',
      actionLabel: 'Send Reminder'
    }
  },
  gst_deadline: {
    hi: {
      title: 'GST Return Deadline',
      message: 'GST return {{period}} {{days}} din mein bharna hai.',
      actionLabel: 'Return Taiyar Karein'
    },
    en: {
      title: 'GST Return Deadline',
      message: 'GST return for {{period}} due in {{days}} days.',
      actionLabel: 'Prepare Return'
    }
  },
  large_order: {
    hi: {
      title: 'Bada Order',
      message: '{{customer}} ne ₹{{amount}} ka order diya hai.',
      actionLabel: 'Order Dekhein'
    },
    en: {
      title: 'Large Order',
      message: '{{customer}} placed an order worth ₹{{amount}}.',
      actionLabel: 'View Order'
    }
  },
  unusual_discount: {
    hi: {
      title: 'Asadharan Discount',
      message: '{{employee}} ne {{product}} par {{discount}}% discount diya - ₹{{amount}}',
      actionLabel: 'Details Dekhein'
    },
    en: {
      title: 'Unusual Discount',
      message: '{{employee}} gave {{discount}}% discount on {{product}} - ₹{{amount}}',
      actionLabel: 'View Details'
    }
  },
  inventory_discrepancy: {
    hi: {
      title: 'Inventory Mismatch',
      message: '{{warehouse}} mein {{product}} ka stock match nahi ho raha - {{difference}} {{unit}} kami',
      actionLabel: 'Check Karein'
    },
    en: {
      title: 'Inventory Discrepancy',
      message: 'Stock mismatch for {{product}} at {{warehouse}} - {{difference}} {{unit}} short',
      actionLabel: 'Investigate'
    }
  }
};

export class NotificationManager {
  private notificationQueue: SmartNotification[] = [];
  private userPreferences: Map<string, NotificationPreferences> = new Map();
  private groupingWindow = 5 * 60 * 1000; // 5 minutes for grouping similar notifications

  /**
   * Send a notification through appropriate channels
   */
  async sendNotification(notification: SmartNotification): Promise<void> {
    try {
      const preferences = await this.getUserPreferences(notification.userId);
      
      // Check if notification should be sent now
      if (!this.shouldSendNow(notification, preferences)) {
        await this.scheduleNotification(notification, this.getNextAvailableTime(preferences));
        return;
      }

      // Check if category is enabled
      if (!preferences.categories[notification.category]) {
        console.log(`Notification category ${notification.category} disabled for this user`);
        return;
      }

      // Send through enabled channels
      const enabledChannels = notification.channels.filter(
        channel => preferences.channels[channel]
      );

      const failedChannels: string[] = [];
      let delivered = 0;
      for (const channel of enabledChannels) {
        try {
          await this.sendThroughChannel(notification, channel);
          delivered++;
        } catch (channelError) {
          failedChannels.push(channel);
          console.warn(
            `Notification ${notification.id} not delivered via ${channel}:`,
            channelError instanceof Error ? channelError.message : channelError
          );
        }
      }

      // Only mark as sent if some channel actually delivered it.
      if (delivered > 0) {
        notification.sentAt = new Date();
        await this.saveNotification(notification);
      }
      if (failedChannels.length > 0 && delivered === 0) {
        throw new NotConfiguredError(
          `Notification not delivered: ${failedChannels.join(', ')} not configured`,
          { notificationId: notification.id, channels: failedChannels }
        );
      }

    } catch (error) {
      console.error('Error sending notification:', error);
      throw error;
    }
  }

  /**
   * Schedule a notification for later delivery
   */
  async scheduleNotification(notification: SmartNotification, time: Date): Promise<void> {
    notification.scheduledTime = time;
    this.notificationQueue.push(notification);
    await this.saveNotification(notification);
  }

  /**
   * Group similar notifications to prevent notification fatigue
   */
  async groupNotifications(notifications: SmartNotification[]): Promise<NotificationGroup[]> {
    const groups = new Map<string, SmartNotification[]>();

    // Group by category and time window
    for (const notification of notifications) {
      const key = `${notification.category}_${notification.priority}`;
      if (!groups.has(key)) {
        groups.set(key, []);
      }
      groups.get(key)!.push(notification);
    }

    // Create notification groups
    const notificationGroups: NotificationGroup[] = [];
    for (const [key, groupNotifications] of groups) {
      if (groupNotifications.length > 1) {
        const [category] = key.split('_');
        notificationGroups.push({
          category,
          notifications: groupNotifications,
          summary: this.generateGroupSummary(groupNotifications),
          priority: this.getHighestPriority(groupNotifications)
        });
      } else {
        // Single notification, don't group
        notificationGroups.push({
          category: groupNotifications[0].category,
          notifications: groupNotifications,
          summary: groupNotifications[0].message,
          priority: groupNotifications[0].priority
        });
      }
    }

    return notificationGroups;
  }

  /**
   * Generate morning summary notification
   */
  async generateMorningSummary(userId: string): Promise<SmartNotification> {
    const language = await this.getUserLanguage(userId);
    const today = new Date();
    
    // Fetch today's agenda items
    const deliveries = await this.getTodayDeliveries(userId);
    const collections = await this.getTodayCollections(userId);
    const meetings = await this.getTodayMeetings(userId);
    const gstDeadlines = await this.getUpcomingGSTDeadlines(userId);

    const summary = this.formatMorningSummary({
      deliveries,
      collections,
      meetings,
      gstDeadlines,
      language
    });

    return {
      id: `morning_summary_${userId}_${today.toISOString().split('T')[0]}`,
      type: 'insight',
      priority: 'medium',
      category: 'general',
      title: language === 'hi' ? 'Aaj Ka Agenda' : 'Today\'s Agenda',
      message: summary,
      channels: ['app', 'whatsapp'],
      language,
      userId,
      createdAt: new Date(),
      scheduledTime: this.getMorningSummaryTime(userId) // Default 8 AM
    };
  }

  /**
   * Send critical alert immediately
   */
  async sendCriticalAlert(
    type: string,
    data: Record<string, any>,
    userId: string
  ): Promise<void> {
    const language = await this.getUserLanguage(userId);
    const template = this.getTemplate(type, language);
    
    const notification: SmartNotification = {
      id: `alert_${type}_${Date.now()}`,
      type: 'alert',
      priority: 'critical',
      category: this.getCategoryFromType(type),
      title: this.interpolate(template.title, data),
      message: this.interpolate(template.message, data),
      actionLabel: template.actionLabel,
      actionUrl: this.getActionUrl(type, data),
      channels: ['app', 'sms', 'whatsapp'], // All channels for critical alerts
      language,
      userId,
      createdAt: new Date()
    };

    await this.sendNotification(notification);
  }

  /**
   * Update user notification preferences
   */
  async updatePreferences(
    userId: string,
    preferences: Partial<NotificationPreferences>
  ): Promise<void> {
    const current = await this.getUserPreferences(userId);
    const updated = { ...current, ...preferences };
    this.userPreferences.set(userId, updated);
    await this.savePreferences(userId, updated);
  }

  /**
   * Snooze a notification
   */
  async snoozeNotification(notificationId: string, duration: number): Promise<void> {
    const notification = await this.getNotification(notificationId);
    if (notification) {
      notification.snoozedUntil = new Date(Date.now() + duration);
      await this.saveNotification(notification);
    }
  }

  /**
   * Mark notification as done
   */
  async markAsDone(notificationId: string): Promise<void> {
    const notification = await this.getNotification(notificationId);
    if (notification) {
      notification.markedDone = true;
      await this.saveNotification(notification);
    }
  }

  /**
   * Get pending notifications for a user
   */
  async getPendingNotifications(userId: string): Promise<SmartNotification[]> {
    // In production, fetch from database
    return this.notificationQueue.filter(
      n => n.userId === userId && !n.sentAt && !n.markedDone
    );
  }

  // Private helper methods

  private shouldSendNow(
    notification: SmartNotification,
    preferences: NotificationPreferences
  ): boolean {
    // Critical alerts always sent immediately
    if (notification.priority === 'critical') {
      return true;
    }

    // Check if snoozed
    if (notification.snoozedUntil && notification.snoozedUntil > new Date()) {
      return false;
    }

    // Check quiet hours
    if (preferences.quietHours.enabled) {
      const now = new Date();
      const currentTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
      
      if (this.isInQuietHours(currentTime, preferences.quietHours)) {
        return false;
      }
    }

    // Check frequency settings
    const frequency = preferences.frequency[notification.category];
    if (frequency === 'daily') {
      // Only send once per day
      return this.shouldSendDaily(notification);
    }

    return true;
  }

  private isInQuietHours(
    currentTime: string,
    quietHours: { start: string; end: string }
  ): boolean {
    const { start, end } = quietHours;
    
    // Handle overnight quiet hours (e.g., 22:00 to 07:00)
    if (start > end) {
      return currentTime >= start || currentTime <= end;
    }
    
    return currentTime >= start && currentTime <= end;
  }

  private getNextAvailableTime(preferences: NotificationPreferences): Date {
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    
    if (preferences.quietHours.enabled) {
      const [endHour, endMinute] = preferences.quietHours.end.split(':').map(Number);
      tomorrow.setHours(endHour, endMinute, 0, 0);
    } else {
      tomorrow.setHours(8, 0, 0, 0); // Default to 8 AM
    }
    
    return tomorrow;
  }

  private async sendThroughChannel(
    notification: SmartNotification,
    channel: 'app' | 'sms' | 'whatsapp' | 'email'
  ): Promise<void> {
    switch (channel) {
      case 'app':
        await this.sendAppNotification(notification);
        break;
      case 'sms':
        await this.sendSMSNotification(notification);
        break;
      case 'whatsapp':
        await this.sendWhatsAppNotification(notification);
        break;
      case 'email':
        await this.sendEmailNotification(notification);
        break;
    }
  }

  private async sendAppNotification(notification: SmartNotification): Promise<void> {
    // In-app notifications are stored and read by the client.
    
    // Store in database for in-app notification center
    await this.saveNotification(notification);
  }

  // No SMS / WhatsApp / email provider is wired into this manager. These
  // used to console.log the whole notification (incl. recipient data) and
  // pretend delivery; they now fail so the caller knows nothing was sent.
  private async sendSMSNotification(_notification: SmartNotification): Promise<void> {
    throw new NotConfiguredError('SMS delivery is not configured', { channel: 'sms' });
  }
  private async sendWhatsAppNotification(_notification: SmartNotification): Promise<void> {
    throw new NotConfiguredError('WhatsApp delivery is not configured for smart notifications', { channel: 'whatsapp' });
  }
  private async sendEmailNotification(_notification: SmartNotification): Promise<void> {
    throw new NotConfiguredError('Email delivery is not configured for smart notifications', { channel: 'email' });
  }
  private generateGroupSummary(notifications: SmartNotification[]): string {
    const count = notifications.length;
    const category = notifications[0].category;
    const language = notifications[0].language;

    const summaries: Record<string, Record<string, string>> = {
      inventory: {
        hi: `${count} products ka stock kam hai`,
        en: `${count} products have low stock`
      },
      payments: {
        hi: `${count} payments due hain`,
        en: `${count} payments are due`
      },
      gst: {
        hi: `${count} GST deadlines aane wale hain`,
        en: `${count} GST deadlines approaching`
      }
    };

    return summaries[category]?.[language] || `${count} notifications`;
  }

  private getHighestPriority(notifications: SmartNotification[]): 'critical' | 'high' | 'medium' | 'low' {
    const priorities = ['critical', 'high', 'medium', 'low'];
    for (const priority of priorities) {
      if (notifications.some(n => n.priority === priority)) {
        return priority as any;
      }
    }
    return 'low';
  }

  private formatMorningSummary(data: {
    deliveries: any[];
    collections: any[];
    meetings: any[];
    gstDeadlines: any[];
    language: string;
  }): string {
    const { deliveries, collections, meetings, gstDeadlines, language } = data;
    
    if (language === 'hi') {
      const parts = [];
      if (deliveries.length > 0) parts.push(`${deliveries.length} deliveries`);
      if (collections.length > 0) parts.push(`${collections.length} collections`);
      if (meetings.length > 0) parts.push(`${meetings.length} meetings`);
      if (gstDeadlines.length > 0) parts.push(`${gstDeadlines.length} GST deadlines`);
      
      return `Aaj aapke ${parts.join(', ')} hain.`;
    } else {
      const parts = [];
      if (deliveries.length > 0) parts.push(`${deliveries.length} deliveries`);
      if (collections.length > 0) parts.push(`${collections.length} collections`);
      if (meetings.length > 0) parts.push(`${meetings.length} meetings`);
      if (gstDeadlines.length > 0) parts.push(`${gstDeadlines.length} GST deadlines`);
      
      return `You have ${parts.join(', ')} today.`;
    }
  }

  private getTemplate(type: string, language: string): any {
    return NOTIFICATION_TEMPLATES[type]?.[language] || NOTIFICATION_TEMPLATES[type]?.en;
  }

  private interpolate(template: string, data: Record<string, any>): string {
    return template.replace(/\{\{(\w+)\}\}/g, (match, key) => {
      return data[key]?.toString() || match;
    });
  }

  private getCategoryFromType(type: string): SmartNotification['category'] {
    const categoryMap: Record<string, SmartNotification['category']> = {
      low_stock: 'inventory',
      payment_due: 'payments',
      gst_deadline: 'gst',
      large_order: 'general',
      unusual_discount: 'unusual_activity',
      inventory_discrepancy: 'unusual_activity'
    };
    return categoryMap[type] || 'general';
  }

  private getActionUrl(type: string, data: Record<string, any>): string {
    const urlMap: Record<string, string> = {
      low_stock: `/inventory/products/${data.productId}`,
      payment_due: `/finance/receivables?customer=${data.customerId}`,
      gst_deadline: '/finance/gst-returns',
      large_order: `/sales/orders/${data.orderId}`,
      unusual_discount: `/sales/orders/${data.orderId}`,
      inventory_discrepancy: `/inventory/warehouses/${data.warehouseId}`
    };
    return urlMap[type] || '/dashboard';
  }

  private shouldSendDaily(notification: SmartNotification): boolean {
    // Check if already sent today
    const today = new Date().toISOString().split('T')[0];
    const sentToday = notification.sentAt && 
      notification.sentAt.toISOString().split('T')[0] === today;
    return !sentToday;
  }

  private getMorningSummaryTime(userId: string): Date {
    // Default to 8 AM, can be customized per user
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    tomorrow.setHours(8, 0, 0, 0);
    return tomorrow;
  }

  // Database operations (to be implemented with actual database)

  private async getUserPreferences(userId: string): Promise<NotificationPreferences> {
    if (this.userPreferences.has(userId)) {
      return this.userPreferences.get(userId)!;
    }

    // Default preferences
    const defaults: NotificationPreferences = {
      userId,
      channels: {
        app: true,
        sms: false,
        whatsapp: true,
        email: false
      },
      quietHours: {
        enabled: true,
        start: '22:00',
        end: '07:00'
      },
      categories: {
        inventory: true,
        payments: true,
        gst: true,
        insights: true,
        unusual_activity: true,
        general: true
      },
      frequency: {
        inventory: 'realtime',
        payments: 'realtime',
        gst: 'realtime',
        insights: 'daily',
        unusual_activity: 'realtime',
        general: 'realtime'
      }
    };

    this.userPreferences.set(userId, defaults);
    return defaults;
  }

  private async getUserLanguage(userId: string): Promise<string> {
    // In production, fetch from user profile
    return 'en';
  }

  private async saveNotification(notification: SmartNotification): Promise<void> {
    // In production, save to database
    console.log('Saving notification:', notification.id);
  }

  private async savePreferences(userId: string, preferences: NotificationPreferences): Promise<void> {
    // In production, save to database
    console.log('Saving preferences for user:', userId);
  }

  private async getNotification(notificationId: string): Promise<SmartNotification | null> {
    // In production, fetch from database
    return this.notificationQueue.find(n => n.id === notificationId) || null;
  }

  private async getTodayDeliveries(userId: string): Promise<any[]> {
    // In production, fetch from database
    return [];
  }

  private async getTodayCollections(userId: string): Promise<any[]> {
    // In production, fetch from database
    return [];
  }

  private async getTodayMeetings(userId: string): Promise<any[]> {
    // In production, fetch from database
    return [];
  }

  private async getUpcomingGSTDeadlines(userId: string): Promise<any[]> {
    // In production, fetch from database
    return [];
  }
}

// Export singleton instance
export const notificationManager = new NotificationManager();
