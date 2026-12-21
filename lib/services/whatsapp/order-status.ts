// @ts-nocheck
/**
 * WhatsApp Order Status Query Service
 * 
 * Auto-responds to order status inquiries via WhatsApp:
 * - Show current status
 * - Display expected delivery
 * 
 * Requirements: 15.5
 */

import { createClient } from '@/lib/supabase';
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
import { whatsappAPI } from './whatsapp-business-api';
import { orderStatusTemplate } from './message-templates';

export interface OrderStatusQuery {
  phoneNumber: string;
  message: string;
  customerId?: string;
}

export interface OrderStatusResult {
  success: boolean;
  message?: string;
  error?: string;
}

export class OrderStatusService {
  private supabase = createClient();

  /**
   * Process order status query from WhatsApp
   */
  async processStatusQuery(query: OrderStatusQuery): Promise<OrderStatusResult> {
    try {
      // 1. Extract order number from message
      const orderNumber = this.extractOrderNumber(query.message);

      if (!orderNumber) {
        return {
          success: false,
          message: 'Could not find order number in your message. Please send your order number (e.g., ORD-123456).',
        };
      }

      // 2. Find customer if not provided
      let customerId = query.customerId;
      if (!customerId) {
        customerId = await this.findCustomerByPhone(query.phoneNumber);
      }

      // 3. Get order details
      const order = await this.getOrderByNumber(orderNumber, customerId);

      if (!order) {
        return {
          success: false,
          message: `Order ${orderNumber} not found. Please check your order number and try again.`,
        };
      }

      // 4. Format status message
      const statusMessage = this.formatStatusMessage(order);

      // 5. Send status via WhatsApp
      await whatsappAPI.sendTextMessage(query.phoneNumber, statusMessage);

      // Optionally send as template
      if (order.customer_name) {
        const template = orderStatusTemplate(
          order.customer_name,
          order.order_number,
          order.status,
          order.estimated_delivery_date
            ? new Date(order.estimated_delivery_date).toLocaleDateString('en-IN')
            : undefined
        );

        await whatsappAPI.sendTemplateMessage(query.phoneNumber, template);
      }

      return {
        success: true,
        message: statusMessage,
      };
    } catch (error) {
      console.error('Error processing order status query:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Extract order number from message
   */
  private extractOrderNumber(message: string): string | null {
    // Pattern: ORD-123456, Order #123456, Order 123456, etc.
    const patterns = [
      /ORD[-_]?(\d+)/i,
      /order\s*#?\s*(\d+)/i,
      /order\s+number\s*:?\s*(\d+)/i,
      /(\d{6,})/, // Any 6+ digit number
    ];

    for (const pattern of patterns) {
      const match = message.match(pattern);
      if (match) {
        // Use captured group (match[1]) if available, otherwise use full match
        // This extracts just the digits from patterns like ORD-123456 -> 123456
        return match[1] || match[0].replace(/[^\d]/gi, '');
      }
    }

    return null;
  }

  /**
   * Find customer by phone number
   */
  private async findCustomerByPhone(phoneNumber: string): Promise<string | null> {
    try {
      // Normalize phone number
      const normalized = phoneNumber.replace(/\D/g, '');
      const safePhone = sanitizePostgRestFilterValue(phoneNumber);

      const { data } = await this.supabase
        .from('customers')
        .select('id')
        .or(`phone.eq.${normalized},phone.eq.${safePhone}`)
        .single();

      return data?.id || null;
    } catch (error) {
      return null;
    }
  }

  /**
   * Get order by order number
   */
  private async getOrderByNumber(orderNumber: string, customerId?: string | null): Promise<any | null> {
    try {
      const safeOrderNumber = sanitizePostgRestFilterValue(orderNumber);
      let query = this.supabase
        .from('sales_orders')
        .select(`
          *,
          customer:customers(name, phone)
        `)
        .or(`order_number.eq.${safeOrderNumber},order_number.ilike.%${safeOrderNumber}%`);

      if (customerId) {
        query = query.eq('customer_id', customerId);
      }

      const { data, error } = await query.order('created_at', { ascending: false }).limit(1).single();

      if (error || !data) return null;

      return {
        ...data,
        customer_name: data.customer?.name || 'Customer',
      };
    } catch (error) {
      return null;
    }
  }

  /**
   * Format status message
   */
  private formatStatusMessage(order: any): string {
    const statusEmoji: Record<string, string> = {
      pending: '⏳',
      confirmed: '✅',
      processing: '🔄',
      shipped: '🚚',
      delivered: '📦',
      cancelled: '❌',
    };

    const statusText: Record<string, string> = {
      pending: 'Pending Confirmation',
      confirmed: 'Confirmed',
      processing: 'Processing',
      shipped: 'Shipped',
      delivered: 'Delivered',
      cancelled: 'Cancelled',
    };

    const emoji = statusEmoji[order.status] || '📋';
    const status = statusText[order.status] || order.status;

    let message = `${emoji} *Order Status*\n\n`;
    message += `Order: ${order.order_number}\n`;
    message += `Status: ${status}\n`;
    message += `Amount: ₹${order.total_amount?.toLocaleString('en-IN') || '0'}\n`;

    if (order.estimated_delivery_date) {
      const deliveryDate = new Date(order.estimated_delivery_date).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      message += `Expected Delivery: ${deliveryDate}\n`;
    }

    if (order.tracking_number) {
      message += `Tracking: ${order.tracking_number}\n`;
    }

    return message;
  }

  /**
   * Get all orders for a customer
   */
  async getCustomerOrders(customerId: string, limit: number = 5): Promise<any[]> {
    try {
      const { data, error } = await this.supabase
        .from('sales_orders')
        .select('*')
        .eq('customer_id', customerId)
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('Error fetching customer orders:', error);
      return [];
    }
  }
}

export const orderStatusService = new OrderStatusService();

