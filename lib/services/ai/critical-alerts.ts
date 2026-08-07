// @ts-nocheck
/**
 * Critical Alerts Service
 * 
 * Implements critical alert system for low stock, payment due, GST deadlines
 * with simple, actionable language and action buttons.
 * 
 * Requirements: 24.1, 24.2, 24.3
 */

import { notificationManager, SmartNotification } from './notification-manager';

export interface AlertConfig {
  type: 'low_stock' | 'payment_due' | 'gst_deadline' | 'high_value_transaction';
  threshold?: number;
  enabled: boolean;
  priority: 'critical' | 'high' | 'medium';
}

export interface LowStockAlert {
  productId: string;
  productName: string;
  currentStock: number;
  reorderPoint: number;
  unit: string;
  supplierId?: string;
  supplierName?: string;
}

export interface PaymentDueAlert {
  customerId: string;
  customerName: string;
  invoiceId: string;
  amount: number;
  dueDate: Date;
  daysOverdue: number;
}

export interface GSTDeadlineAlert {
  period: string; // MMYYYY
  returnType: 'GSTR1' | 'GSTR3B' | 'GSTR9';
  dueDate: Date;
  daysRemaining: number;
  status: 'not_started' | 'in_progress' | 'ready_to_file';
}

export class CriticalAlertsService {
  private alertConfigs: Map<string, AlertConfig> = new Map();

  constructor() {
    this.initializeDefaultConfigs();
  }

  /**
   * Send low stock alert
   */
  async sendLowStockAlert(alert: LowStockAlert, userId: string): Promise<void> {
    const config = this.alertConfigs.get('low_stock');
    if (!config?.enabled) return;

    await notificationManager.sendCriticalAlert(
      'low_stock',
      {
        product: alert.productName,
        quantity: alert.currentStock,
        unit: alert.unit,
        productId: alert.productId,
        supplier: alert.supplierName
      },
      userId
    );
  }

  /**
   * Send payment due alert
   */
  async sendPaymentDueAlert(alert: PaymentDueAlert, userId: string): Promise<void> {
    const config = this.alertConfigs.get('payment_due');
    if (!config?.enabled) return;

    await notificationManager.sendCriticalAlert(
      'payment_due',
      {
        customer: alert.customerName,
        amount: this.formatCurrency(alert.amount),
        days: alert.daysOverdue,
        customerId: alert.customerId,
        invoiceId: alert.invoiceId
      },
      userId
    );
  }

  /**
   * Send GST deadline alert
   */
  async sendGSTDeadlineAlert(alert: GSTDeadlineAlert, userId: string): Promise<void> {
    const config = this.alertConfigs.get('gst_deadline');
    if (!config?.enabled) return;

    await notificationManager.sendCriticalAlert(
      'gst_deadline',
      {
        period: this.formatPeriod(alert.period),
        days: alert.daysRemaining,
        returnType: alert.returnType,
        status: alert.status
      },
      userId
    );
  }

  /**
   * Monitor and send low stock alerts
   */
  async monitorLowStock(userId: string): Promise<void> {
    const lowStockProducts = await this.getLowStockProducts(userId);
    
    for (const product of lowStockProducts) {
      await this.sendLowStockAlert(product, userId);
    }
  }

  /**
   * Monitor and send payment due alerts
   */
  async monitorPaymentsDue(userId: string): Promise<void> {
    const overduePayments = await this.getOverduePayments(userId);
    
    for (const payment of overduePayments) {
      // Send alerts for payments overdue by 7, 15, 30 days
      if ([7, 15, 30].includes(payment.daysOverdue)) {
        await this.sendPaymentDueAlert(payment, userId);
      }
    }
  }

  /**
   * Monitor and send GST deadline alerts
   */
  async monitorGSTDeadlines(userId: string): Promise<void> {
    const upcomingDeadlines = await this.getUpcomingGSTDeadlines(userId);
    
    for (const deadline of upcomingDeadlines) {
      // Send alerts at 7, 3, 1 days before deadline
      if ([7, 3, 1].includes(deadline.daysRemaining)) {
        await this.sendGSTDeadlineAlert(deadline, userId);
      }
    }
  }

  /**
   * Create actionable alert with snooze and mark done buttons
   */
  async createActionableAlert(
    type: string,
    data: Record<string, any>,
    userId: string
  ): Promise<SmartNotification> {
    const language = await this.getUserLanguage(userId);
    const template = this.getAlertTemplate(type, language);

    const notification: SmartNotification = {
      id: `alert_${type}_${Date.now()}`,
      type: 'alert',
      priority: 'critical',
      category: this.getCategoryFromType(type),
      title: this.interpolate(template.title, data),
      message: this.interpolate(template.message, data),
      actionLabel: template.actionLabel,
      actionUrl: this.getActionUrl(type, data),
      channels: ['app', 'whatsapp'],
      language,
      userId,
      createdAt: new Date(),
      metadata: {
        snoozeOptions: [
          { label: language === 'hi' ? '1 Ghanta' : '1 Hour', duration: 3600000 },
          { label: language === 'hi' ? '4 Ghante' : '4 Hours', duration: 14400000 },
          { label: language === 'hi' ? 'Kal' : 'Tomorrow', duration: 86400000 }
        ],
        actions: [
          {
            id: 'snooze',
            label: language === 'hi' ? 'Baad Mein Yaad Dilayein' : 'Snooze',
            type: 'snooze'
          },
          {
            id: 'mark_done',
            label: language === 'hi' ? 'Ho Gaya' : 'Mark Done',
            type: 'complete'
          },
          {
            id: 'view_details',
            label: language === 'hi' ? 'Details Dekhein' : 'View Details',
            type: 'navigate',
            url: this.getActionUrl(type, data)
          }
        ]
      }
    };

    return notification;
  }

  /**
   * Update alert configuration
   */
  async updateAlertConfig(type: string, config: Partial<AlertConfig>): Promise<void> {
    const current = this.alertConfigs.get(type);
    if (current) {
      this.alertConfigs.set(type, { ...current, ...config });
      await this.saveAlertConfig(type, { ...current, ...config });
    }
  }

  /**
   * Get alert configuration
   */
  getAlertConfig(type: string): AlertConfig | undefined {
    return this.alertConfigs.get(type);
  }

  // Private helper methods

  private initializeDefaultConfigs(): void {
    this.alertConfigs.set('low_stock', {
      type: 'low_stock',
      threshold: 10, // Alert when stock below 10 units
      enabled: true,
      priority: 'high'
    });

    this.alertConfigs.set('payment_due', {
      type: 'payment_due',
      threshold: 7, // Alert when payment overdue by 7 days
      enabled: true,
      priority: 'critical'
    });

    this.alertConfigs.set('gst_deadline', {
      type: 'gst_deadline',
      threshold: 7, // Alert 7 days before deadline
      enabled: true,
      priority: 'critical'
    });

    this.alertConfigs.set('high_value_transaction', {
      type: 'high_value_transaction',
      threshold: 100000, // Alert for transactions above ₹1 lakh
      enabled: true,
      priority: 'high'
    });
  }

  private getAlertTemplate(type: string, language: string): any {
    const templates: Record<string, Record<string, any>> = {
      low_stock: {
        hi: {
          title: 'Stock Kam Hai',
          message: '{{product}} ka stock kam hai - {{quantity}} {{unit}} bacha hai',
          actionLabel: 'Order Karein'
        },
        en: {
          title: 'Low Stock Alert',
          message: '{{product}} stock is low - {{quantity}} {{unit}} remaining',
          actionLabel: 'Place Order'
        }
      },
      payment_due: {
        hi: {
          title: 'Payment Due',
          message: '{{customer}} ka ₹{{amount}} payment {{days}} din se due hai',
          actionLabel: 'Reminder Bhejein'
        },
        en: {
          title: 'Payment Overdue',
          message: '₹{{amount}} payment from {{customer}} is {{days}} days overdue',
          actionLabel: 'Send Reminder'
        }
      },
      gst_deadline: {
        hi: {
          title: 'GST Return Deadline',
          message: '{{returnType}} for {{period}} {{days}} din mein bharna hai',
          actionLabel: 'Return Taiyar Karein'
        },
        en: {
          title: 'GST Return Deadline',
          message: '{{returnType}} for {{period}} due in {{days}} days',
          actionLabel: 'Prepare Return'
        }
      }
    };

    return templates[type]?.[language] || templates[type]?.en;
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
      high_value_transaction: 'unusual_activity'
    };
    return categoryMap[type] || 'general';
  }

  private getActionUrl(type: string, data: Record<string, any>): string {
    const urlMap: Record<string, string> = {
      low_stock: `/inventory/products/${data.productId}`,
      payment_due: `/finance/receivables?customer=${data.customerId}`,
      gst_deadline: '/finance/gst-returns',
      high_value_transaction: `/sales/orders/${data.orderId}`
    };
    return urlMap[type] || '/dashboard';
  }

  private formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(amount);
  }

  private formatPeriod(period: string): string {
    // Convert MMYYYY to readable format
    const month = period.substring(0, 2);
    const year = period.substring(2);
    const monthNames = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
    ];
    return `${monthNames[parseInt(month) - 1]} ${year}`;
  }

  // Database operations (to be implemented with actual database)

  private async getLowStockProducts(userId: string): Promise<LowStockAlert[]> {
    // In production, fetch from database
    // SELECT * FROM products WHERE current_stock <= reorder_point
    return [];
  }

  private async getOverduePayments(userId: string): Promise<PaymentDueAlert[]> {
    // In production, fetch from database
    // SELECT * FROM invoices WHERE due_date < CURRENT_DATE AND status = 'unpaid'
    return [];
  }

  private async getUpcomingGSTDeadlines(userId: string): Promise<GSTDeadlineAlert[]> {
    // In production, calculate based on current date and GST filing schedule
    const deadlines: GSTDeadlineAlert[] = [];
    
    // GSTR-1 due on 11th of next month
    // GSTR-3B due on 20th of next month
    
    return deadlines;
  }

  private async getUserLanguage(userId: string): Promise<string> {
    // In production, fetch from user profile
    return 'en';
  }

  private async saveAlertConfig(type: string, config: AlertConfig): Promise<void> {
    // In production, save to database
    console.log('Saving alert config:', type, config);
  }
}

// Export singleton instance
export const criticalAlertsService = new CriticalAlertsService();
