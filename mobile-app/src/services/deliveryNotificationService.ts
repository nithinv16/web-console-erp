/**
 * Delivery Notification Service
 * 
 * Handles real-time delivery updates via SMS and WhatsApp
 * Tracks delivery status and estimated delivery times
 */

import { database } from '../database/database';
import { syncService } from './syncService';

export interface DeliveryUpdate {
  orderId: number;
  status: 'dispatched' | 'in_transit' | 'nearby' | 'delivered' | 'failed';
  estimatedDeliveryTime?: Date;
  currentLocation?: {
    latitude: number;
    longitude: number;
  };
  message: string;
}

export interface NotificationPreferences {
  smsEnabled: boolean;
  whatsappEnabled: boolean;
  customerPhone: string;
}

class DeliveryNotificationService {
  /**
   * Send delivery status update to customer
   */
  async sendDeliveryUpdate(
    orderId: number,
    update: DeliveryUpdate,
    preferences: NotificationPreferences
  ): Promise<void> {
    try {
      const db = await database.getDatabase();

      // Save notification to local database
      await db.runAsync(
        `INSERT INTO delivery_notifications (
          order_id, status, message, estimated_delivery_time,
          current_lat, current_lng, sent_at, notification_type
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderId,
          update.status,
          update.message,
          update.estimatedDeliveryTime?.toISOString() || null,
          update.currentLocation?.latitude || null,
          update.currentLocation?.longitude || null,
          new Date().toISOString(),
          this.getNotificationType(preferences),
        ]
      );

      // Queue notification for sync to backend
      await syncService.addToSyncQueue('delivery_notification', orderId, 'create', {
        order_id: orderId,
        status: update.status,
        message: update.message,
        estimated_delivery_time: update.estimatedDeliveryTime?.toISOString(),
        customer_phone: preferences.customerPhone,
        sms_enabled: preferences.smsEnabled,
        whatsapp_enabled: preferences.whatsappEnabled,
      });

      console.log(`Delivery update queued for order ${orderId}`);
    } catch (error) {
      console.error('Error sending delivery update:', error);
      throw error;
    }
  }

  /**
   * Send "Order Dispatched" notification
   */
  async notifyOrderDispatched(
    orderId: number,
    customerPhone: string,
    estimatedDeliveryTime: Date
  ): Promise<void> {
    const message = `Your order #${orderId} has been dispatched and is on its way! Estimated delivery: ${this.formatTime(estimatedDeliveryTime)}`;

    await this.sendDeliveryUpdate(
      orderId,
      {
        orderId,
        status: 'dispatched',
        estimatedDeliveryTime,
        message,
      },
      {
        smsEnabled: true,
        whatsappEnabled: true,
        customerPhone,
      }
    );
  }

  /**
   * Send "Out for Delivery" notification
   */
  async notifyOutForDelivery(
    orderId: number,
    customerPhone: string,
    estimatedDeliveryTime: Date,
    currentLocation: { latitude: number; longitude: number }
  ): Promise<void> {
    const message = `Your order #${orderId} is out for delivery! Our delivery partner is on the way. Estimated arrival: ${this.formatTime(estimatedDeliveryTime)}`;

    await this.sendDeliveryUpdate(
      orderId,
      {
        orderId,
        status: 'in_transit',
        estimatedDeliveryTime,
        currentLocation,
        message,
      },
      {
        smsEnabled: true,
        whatsappEnabled: true,
        customerPhone,
      }
    );
  }

  /**
   * Send "Nearby" notification (within 10 minutes)
   */
  async notifyNearby(
    orderId: number,
    customerPhone: string,
    minutesAway: number,
    currentLocation: { latitude: number; longitude: number }
  ): Promise<void> {
    const message = `Your order #${orderId} will arrive in approximately ${minutesAway} minutes. Please be available to receive it.`;

    await this.sendDeliveryUpdate(
      orderId,
      {
        orderId,
        status: 'nearby',
        currentLocation,
        message,
      },
      {
        smsEnabled: true,
        whatsappEnabled: true,
        customerPhone,
      }
    );
  }

  /**
   * Send "Delivered" notification
   */
  async notifyDelivered(
    orderId: number,
    customerPhone: string,
    deliveryTime: Date
  ): Promise<void> {
    const message = `Your order #${orderId} has been delivered successfully at ${this.formatTime(deliveryTime)}. Thank you for your business!`;

    await this.sendDeliveryUpdate(
      orderId,
      {
        orderId,
        status: 'delivered',
        message,
      },
      {
        smsEnabled: true,
        whatsappEnabled: true,
        customerPhone,
      }
    );
  }

  /**
   * Send "Delivery Failed" notification
   */
  async notifyDeliveryFailed(
    orderId: number,
    customerPhone: string,
    reason: string
  ): Promise<void> {
    const message = `We were unable to deliver your order #${orderId}. Reason: ${reason}. We will contact you to reschedule.`;

    await this.sendDeliveryUpdate(
      orderId,
      {
        orderId,
        status: 'failed',
        message,
      },
      {
        smsEnabled: true,
        whatsappEnabled: true,
        customerPhone,
      }
    );
  }

  /**
   * Calculate estimated delivery time based on distance and traffic
   */
  async calculateEstimatedDeliveryTime(
    currentLocation: { latitude: number; longitude: number },
    destinationLocation: { latitude: number; longitude: number },
    averageSpeed: number = 30 // km/h
  ): Promise<Date> {
    const distance = this.calculateDistance(
      currentLocation.latitude,
      currentLocation.longitude,
      destinationLocation.latitude,
      destinationLocation.longitude
    );

    // Calculate time in hours
    const timeInHours = distance / averageSpeed;
    
    // Add buffer time (20% extra for traffic, stops, etc.)
    const bufferTime = timeInHours * 0.2;
    const totalTimeInHours = timeInHours + bufferTime;

    // Convert to milliseconds and add to current time
    const estimatedTime = new Date();
    estimatedTime.setTime(
      estimatedTime.getTime() + totalTimeInHours * 60 * 60 * 1000
    );

    return estimatedTime;
  }

  /**
   * Calculate distance between two coordinates using Haversine formula
   */
  private calculateDistance(
    lat1: number,
    lon1: number,
    lat2: number,
    lon2: number
  ): number {
    const R = 6371; // Earth's radius in km
    const dLat = this.toRad(lat2 - lat1);
    const dLon = this.toRad(lon2 - lon1);
    
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(this.toRad(lat1)) *
        Math.cos(this.toRad(lat2)) *
        Math.sin(dLon / 2) *
        Math.sin(dLon / 2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    const distance = R * c;
    
    return distance;
  }

  private toRad(degrees: number): number {
    return degrees * (Math.PI / 180);
  }

  /**
   * Format time for display
   */
  private formatTime(date: Date): string {
    return date.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  }

  /**
   * Get notification type based on preferences
   */
  private getNotificationType(preferences: NotificationPreferences): string {
    if (preferences.whatsappEnabled && preferences.smsEnabled) {
      return 'both';
    } else if (preferences.whatsappEnabled) {
      return 'whatsapp';
    } else if (preferences.smsEnabled) {
      return 'sms';
    }
    return 'none';
  }

  /**
   * Get delivery notification history for an order
   */
  async getNotificationHistory(orderId: number): Promise<any[]> {
    try {
      const db = await database.getDatabase();
      const notifications = await db.getAllAsync(
        `SELECT * FROM delivery_notifications 
         WHERE order_id = ? 
         ORDER BY sent_at DESC`,
        [orderId]
      );
      return notifications;
    } catch (error) {
      console.error('Error fetching notification history:', error);
      return [];
    }
  }

  /**
   * Check if customer should receive "nearby" notification
   * (only send once when within 10 minutes)
   */
  async shouldSendNearbyNotification(
    orderId: number,
    minutesAway: number
  ): Promise<boolean> {
    if (minutesAway > 10) {
      return false;
    }

    try {
      const db = await database.getDatabase();
      const result = await db.getAllAsync(
        `SELECT COUNT(*) as count FROM delivery_notifications 
         WHERE order_id = ? AND status = 'nearby'`,
        [orderId]
      );
      
      return result[0].count === 0;
    } catch (error) {
      console.error('Error checking nearby notification:', error);
      return false;
    }
  }
}

export const deliveryNotificationService = new DeliveryNotificationService();
