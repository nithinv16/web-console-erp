// @ts-nocheck
/**
 * Push Notification Service
 * 
 * Handles Web Push Notifications using the Push API and Service Workers
 * Supports subscription management, notification delivery, and click actions
 * 
 * Requirements: 13.7
 */

import { createClient } from '@/lib/api/client';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

const supabase = createClient();

export interface PushSubscription {
  id: string;
  user_id: string;
  company_id: string;
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
  user_agent?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  image?: string;
  data?: Record<string, any>;
  actions?: Array<{
    action: string;
    title: string;
    icon?: string;
  }>;
  tag?: string;
  requireInteraction?: boolean;
  silent?: boolean;
  vibrate?: number[];
}

export interface NotificationClickAction {
  action: string;
  url?: string;
  handler?: () => void;
}

class PushNotificationService {
  private vapidPublicKey: string | null = null;
  private registration: ServiceWorkerRegistration | null = null;
  private subscription: PushSubscription | null = null;

  /**
   * Initialize push notification service
   * Requirement 13.7: Push notification service
   */
  async initialize(): Promise<void> {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
      console.warn('[Push] Service Worker not supported');
      return;
    }

    try {
      // Wait for service worker to be ready
      this.registration = await navigator.serviceWorker.ready;
      console.log('[Push] Service Worker ready');

      // Load VAPID public key from environment or server
      await this.loadVapidPublicKey();

      // Check existing subscription
      await this.checkExistingSubscription();
    } catch (error) {
      console.error('[Push] Initialization failed:', error);
    }
  }

  /**
   * Request notification permission
   * Requirement 13.7: Notification permission request
   */
  async requestPermission(): Promise<NotificationPermission> {
    if (!('Notification' in window)) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Notifications not supported in this browser'
      );
    }

    const permission = await Notification.requestPermission();
    console.log('[Push] Permission:', permission);

    return permission;
  }

  /**
   * Check if notifications are supported
   */
  isSupported(): boolean {
    return (
      typeof window !== 'undefined' &&
      'Notification' in window &&
      'serviceWorker' in navigator &&
      'PushManager' in window
    );
  }

  /**
   * Check if permission is granted
   */
  isPermissionGranted(): boolean {
    return (
      this.isSupported() &&
      Notification.permission === 'granted'
    );
  }

  /**
   * Get current permission status
   */
  getPermissionStatus(): NotificationPermission {
    if (!this.isSupported()) {
      return 'denied';
    }
    return Notification.permission;
  }

  /**
   * Subscribe to push notifications
   * Requirement 13.7: Push notification service
   */
  async subscribe(userId: string, companyId: string): Promise<PushSubscription> {
    try {
      // Check if already subscribed
      if (this.subscription) {
        console.log('[Push] Already subscribed');
        return this.subscription;
      }

      // Request permission if not granted
      if (!this.isPermissionGranted()) {
        const permission = await this.requestPermission();
        if (permission !== 'granted') {
          throw new ApiError(
            ErrorCode.AUTHORIZATION_ERROR,
            'Notification permission denied'
          );
        }
      }

      // Ensure service worker is ready
      if (!this.registration) {
        this.registration = await navigator.serviceWorker.ready;
      }

      // Get VAPID public key
      if (!this.vapidPublicKey) {
        await this.loadVapidPublicKey();
      }

      // Subscribe to push notifications
      const applicationServerKey = this.urlBase64ToUint8Array(this.vapidPublicKey!);
      const pushSubscription = await this.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: applicationServerKey as BufferSource,
      });

      // Convert to our format
      const subscriptionData = pushSubscription.toJSON();
      const subscription: Omit<PushSubscription, 'id' | 'created_at' | 'updated_at'> = {
        user_id: userId,
        company_id: companyId,
        endpoint: subscriptionData.endpoint!,
        keys: {
          p256dh: subscriptionData.keys!.p256dh,
          auth: subscriptionData.keys!.auth,
        },
        user_agent: navigator.userAgent,
        is_active: true,
      };

      // Save to database
      const { data, error } = await supabase
        .from('push_subscriptions')
        .upsert(subscription, {
          onConflict: 'user_id,company_id,endpoint',
        })
        .select()
        .single();

      if (error) throw error;

      this.subscription = data as PushSubscription;
      console.log('[Push] Subscribed successfully');

      return this.subscription;
    } catch (error) {
      console.error('[Push] Subscription failed:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to subscribe to push notifications',
        { error }
      );
    }
  }

  /**
   * Unsubscribe from push notifications
   */
  async unsubscribe(userId: string, companyId: string): Promise<void> {
    try {
      // Unsubscribe from push manager
      if (this.registration) {
        const pushSubscription = await this.registration.pushManager.getSubscription();
        if (pushSubscription) {
          await pushSubscription.unsubscribe();
        }
      }

      // Deactivate in database
      const { error } = await supabase
        .from('push_subscriptions')
        .update({ is_active: false })
        .eq('user_id', userId)
        .eq('company_id', companyId);

      if (error) throw error;

      this.subscription = null;
      console.log('[Push] Unsubscribed successfully');
    } catch (error) {
      console.error('[Push] Unsubscribe failed:', error);
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to unsubscribe from push notifications',
        { error }
      );
    }
  }

  /**
   * Check if user is subscribed
   */
  async isSubscribed(userId: string, companyId: string): Promise<boolean> {
    try {
      if (!this.registration) {
        return false;
      }

      const pushSubscription = await this.registration.pushManager.getSubscription();
      if (!pushSubscription) {
        return false;
      }

      // Check if subscription exists in database
      const { data, error } = await supabase
        .from('push_subscriptions')
        .select('id')
        .eq('user_id', userId)
        .eq('company_id', companyId)
        .eq('is_active', true)
        .maybeSingle();

      if (error) throw error;

      return !!data;
    } catch (error) {
      console.error('[Push] Check subscription failed:', error);
      return false;
    }
  }

  /**
   * Get current subscription
   */
  async getSubscription(userId: string, companyId: string): Promise<PushSubscription | null> {
    try {
      const { data, error } = await supabase
        .from('push_subscriptions')
        .select('*')
        .eq('user_id', userId)
        .eq('company_id', companyId)
        .eq('is_active', true)
        .maybeSingle();

      if (error) throw error;

      return data as PushSubscription | null;
    } catch (error) {
      console.error('[Push] Get subscription failed:', error);
      return null;
    }
  }

  /**
   * Send a test notification
   * Requirement 13.7: Notification payload handling
   */
  async sendTestNotification(): Promise<void> {
    if (!this.isPermissionGranted()) {
      throw new ApiError(
        ErrorCode.AUTHORIZATION_ERROR,
        'Notification permission not granted'
      );
    }

    const notification: PushNotificationPayload = {
      title: 'Test Notification',
      body: 'This is a test push notification from DukaaOn ERP',
      icon: '/icons/icon-192x192.png',
      badge: '/icons/icon-72x72.png',
      vibrate: [200, 100, 200],
      data: {
        type: 'test',
        timestamp: Date.now(),
      },
      actions: [
        {
          action: 'view',
          title: 'View',
        },
        {
          action: 'dismiss',
          title: 'Dismiss',
        },
      ],
    };

    await this.showNotification(notification);
  }

  /**
   * Show a local notification
   * Requirement 13.7: Notification payload handling
   */
  async showNotification(payload: PushNotificationPayload): Promise<void> {
    if (!this.registration) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Service Worker not registered'
      );
    }

    const options: NotificationOptions = {
      body: payload.body,
      icon: payload.icon || '/icons/icon-192x192.png',
      badge: payload.badge || '/icons/icon-72x72.png',
      data: payload.data,
      tag: payload.tag,
      requireInteraction: payload.requireInteraction,
      silent: payload.silent,
    };

    // Add extended properties (not all are in TypeScript types but supported by browsers)
    const extendedOptions = options as any;
    
    if (payload.image) {
      extendedOptions.image = payload.image;
    }
    
    if (payload.vibrate) {
      extendedOptions.vibrate = payload.vibrate;
    } else {
      extendedOptions.vibrate = [200, 100, 200];
    }
    
    if (payload.actions) {
      extendedOptions.actions = payload.actions;
    }

    await this.registration.showNotification(payload.title, options);
    console.log('[Push] Notification shown:', payload.title);
  }

  /**
   * Handle notification click
   * Requirement 13.7: Notification click actions
   */
  setupNotificationClickHandler(actions: Record<string, NotificationClickAction>): void {
    if (typeof window === 'undefined' || !navigator.serviceWorker) {
      return;
    }

    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data && event.data.type === 'NOTIFICATION_CLICK') {
        const { action, notification } = event.data;
        
        console.log('[Push] Notification clicked:', action, notification);

        // Handle default action (notification body click)
        if (!action || action === 'default') {
          if (notification.data?.url) {
            window.location.href = notification.data.url;
          }
          return;
        }

        // Handle custom actions
        const actionHandler = actions[action];
        if (actionHandler) {
          if (actionHandler.url) {
            window.location.href = actionHandler.url;
          } else if (actionHandler.handler) {
            actionHandler.handler();
          }
        }
      }
    });
  }

  /**
   * Register default notification click handlers
   * Requirement 13.7: Notification click actions
   */
  registerDefaultHandlers(): void {
    const defaultActions: Record<string, NotificationClickAction> = {
      view: {
        action: 'view',
        handler: () => {
          // Default view action - focus window
          window.focus();
        },
      },
      dismiss: {
        action: 'dismiss',
        handler: () => {
          // Default dismiss action - do nothing
          console.log('[Push] Notification dismissed');
        },
      },
      open_dashboard: {
        action: 'open_dashboard',
        url: '/dashboard/executive',
      },
      open_notifications: {
        action: 'open_notifications',
        url: '/notifications',
      },
    };

    this.setupNotificationClickHandler(defaultActions);
  }

  /**
   * Load VAPID public key
   */
  private async loadVapidPublicKey(): Promise<void> {
    // In production, this should come from environment variable or server
    // For now, using a placeholder
    this.vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || null;

    if (!this.vapidPublicKey) {
      console.warn('[Push] VAPID public key not configured');
      // Generate a temporary key for development
      // In production, you must configure a proper VAPID key
      this.vapidPublicKey = 'BEl62iUYgUivxIkv69yViEuiBIa-Ib37J8xYjEB6LdoeKTHBWMi3PJl7-qGTVA3_gqE4ZGqn8S4PbmH0VJle6iU';
    }
  }

  /**
   * Check for existing subscription
   */
  private async checkExistingSubscription(): Promise<void> {
    if (!this.registration) {
      return;
    }

    try {
      const pushSubscription = await this.registration.pushManager.getSubscription();
      if (pushSubscription) {
        console.log('[Push] Existing subscription found');
        // Note: We don't set this.subscription here because we need user_id and company_id
        // The subscription will be loaded when needed
      }
    } catch (error) {
      console.error('[Push] Check existing subscription failed:', error);
    }
  }

  /**
   * Convert VAPID key from base64 to Uint8Array
   */
  private urlBase64ToUint8Array(base64String: string): Uint8Array {
    const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
    const base64 = (base64String + padding)
      .replace(/\-/g, '+')
      .replace(/_/g, '/');

    const rawData = window.atob(base64);
    const outputArray = new Uint8Array(rawData.length);

    for (let i = 0; i < rawData.length; ++i) {
      outputArray[i] = rawData.charCodeAt(i);
    }

    return outputArray;
  }

  /**
   * Get all subscriptions for a user (admin function)
   */
  async getUserSubscriptions(userId: string, companyId: string): Promise<PushSubscription[]> {
    try {
      const { data, error } = await supabase
        .from('push_subscriptions')
        .select('*')
        .eq('user_id', userId)
        .eq('company_id', companyId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return data as PushSubscription[];
    } catch (error) {
      console.error('[Push] Get user subscriptions failed:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to get user subscriptions',
        { error }
      );
    }
  }

  /**
   * Clean up inactive subscriptions
   */
  async cleanupInactiveSubscriptions(daysOld: number = 90): Promise<number> {
    try {
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysOld);

      const { data, error } = await supabase
        .from('push_subscriptions')
        .delete()
        .eq('is_active', false)
        .lt('updated_at', cutoffDate.toISOString())
        .select('id');

      if (error) throw error;

      const count = data?.length || 0;
      console.log(`[Push] Cleaned up ${count} inactive subscriptions`);

      return count;
    } catch (error) {
      console.error('[Push] Cleanup failed:', error);
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to cleanup inactive subscriptions',
        { error }
      );
    }
  }
}

// Export singleton instance
export const pushNotificationService = new PushNotificationService();

// Auto-initialize on client side
if (typeof window !== 'undefined') {
  pushNotificationService.initialize();
}

