// @ts-nocheck
/**
 * Unusual Activity Alerts Service
 * 
 * Detects and alerts on unusual activities like large discounts,
 * high-value transactions, and inventory discrepancies.
 * 
 * Requirements: 24.5
 */

import { notificationManager, SmartNotification } from './notification-manager';

export interface UnusualActivityConfig {
  largeDiscountThreshold: number; // Percentage
  highValueTransactionThreshold: number; // Amount in INR
  inventoryDiscrepancyThreshold: number; // Percentage
  rapidTransactionThreshold: number; // Number of transactions in time window
  enabled: boolean;
}

export interface LargeDiscountAlert {
  orderId: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  productId: string;
  productName: string;
  originalPrice: number;
  discountPercentage: number;
  discountAmount: number;
  finalPrice: number;
  employeeId: string;
  employeeName: string;
  timestamp: Date;
}

export interface HighValueTransactionAlert {
  transactionId: string;
  type: 'sale' | 'purchase' | 'payment' | 'refund';
  amount: number;
  customerId?: string;
  customerName?: string;
  supplierId?: string;
  supplierName?: string;
  employeeId: string;
  employeeName: string;
  timestamp: Date;
  description: string;
}

export interface InventoryDiscrepancyAlert {
  productId: string;
  productName: string;
  warehouseId: string;
  warehouseName: string;
  expectedStock: number;
  actualStock: number;
  discrepancy: number;
  discrepancyPercentage: number;
  unit: string;
  lastCountDate: Date;
  detectedAt: Date;
}

export interface RapidTransactionAlert {
  employeeId: string;
  employeeName: string;
  transactionCount: number;
  timeWindow: number; // minutes
  totalAmount: number;
  averageAmount: number;
  timestamp: Date;
}

export class UnusualActivityAlertsService {
  private config: UnusualActivityConfig = {
    largeDiscountThreshold: 20, // Alert for discounts > 20%
    highValueTransactionThreshold: 100000, // Alert for transactions > ₹1 lakh
    inventoryDiscrepancyThreshold: 5, // Alert for discrepancies > 5%
    rapidTransactionThreshold: 10, // Alert for > 10 transactions in 5 minutes
    enabled: true
  };

  /**
   * Monitor and detect large discounts
   */
  async monitorLargeDiscounts(userId: string): Promise<void> {
    if (!this.config.enabled) return;

    const largeDiscounts = await this.detectLargeDiscounts(userId);
    
    for (const discount of largeDiscounts) {
      await this.sendLargeDiscountAlert(discount, userId);
    }
  }

  /**
   * Monitor and detect high-value transactions
   */
  async monitorHighValueTransactions(userId: string): Promise<void> {
    if (!this.config.enabled) return;

    const highValueTransactions = await this.detectHighValueTransactions(userId);
    
    for (const transaction of highValueTransactions) {
      await this.sendHighValueTransactionAlert(transaction, userId);
    }
  }

  /**
   * Monitor and detect inventory discrepancies
   */
  async monitorInventoryDiscrepancies(userId: string): Promise<void> {
    if (!this.config.enabled) return;

    const discrepancies = await this.detectInventoryDiscrepancies(userId);
    
    for (const discrepancy of discrepancies) {
      await this.sendInventoryDiscrepancyAlert(discrepancy, userId);
    }
  }

  /**
   * Monitor and detect rapid transactions (potential fraud)
   */
  async monitorRapidTransactions(userId: string): Promise<void> {
    if (!this.config.enabled) return;

    const rapidTransactions = await this.detectRapidTransactions(userId);
    
    for (const rapid of rapidTransactions) {
      await this.sendRapidTransactionAlert(rapid, userId);
    }
  }

  /**
   * Send large discount alert
   */
  private async sendLargeDiscountAlert(
    alert: LargeDiscountAlert,
    userId: string
  ): Promise<void> {
    const language = await this.getUserLanguage(userId);
    
    await notificationManager.sendCriticalAlert(
      'unusual_discount',
      {
        employee: alert.employeeName,
        product: alert.productName,
        discount: alert.discountPercentage.toFixed(1),
        amount: this.formatCurrency(alert.discountAmount),
        customer: alert.customerName,
        orderId: alert.orderId
      },
      userId
    );
  }

  /**
   * Send high-value transaction alert
   */
  private async sendHighValueTransactionAlert(
    alert: HighValueTransactionAlert,
    userId: string
  ): Promise<void> {
    const language = await this.getUserLanguage(userId);
    
    const notification: SmartNotification = {
      id: `high_value_${alert.transactionId}`,
      type: 'alert',
      priority: 'high',
      category: 'unusual_activity',
      title: language === 'hi' ? 'Bada Transaction' : 'High-Value Transaction',
      message: this.formatHighValueMessage(alert, language),
      actionLabel: language === 'hi' ? 'Details Dekhein' : 'View Details',
      actionUrl: this.getTransactionUrl(alert),
      channels: ['app', 'whatsapp'],
      language,
      userId,
      createdAt: new Date(),
      metadata: {
        transactionId: alert.transactionId,
        amount: alert.amount,
        type: alert.type
      }
    };

    await notificationManager.sendNotification(notification);
  }

  /**
   * Send inventory discrepancy alert
   */
  private async sendInventoryDiscrepancyAlert(
    alert: InventoryDiscrepancyAlert,
    userId: string
  ): Promise<void> {
    const language = await this.getUserLanguage(userId);
    
    await notificationManager.sendCriticalAlert(
      'inventory_discrepancy',
      {
        warehouse: alert.warehouseName,
        product: alert.productName,
        difference: Math.abs(alert.discrepancy),
        unit: alert.unit,
        percentage: alert.discrepancyPercentage.toFixed(1),
        productId: alert.productId,
        warehouseId: alert.warehouseId
      },
      userId
    );
  }

  /**
   * Send rapid transaction alert
   */
  private async sendRapidTransactionAlert(
    alert: RapidTransactionAlert,
    userId: string
  ): Promise<void> {
    const language = await this.getUserLanguage(userId);
    
    const notification: SmartNotification = {
      id: `rapid_trans_${alert.employeeId}_${Date.now()}`,
      type: 'alert',
      priority: 'critical',
      category: 'unusual_activity',
      title: language === 'hi' ? 'Asadharan Activity' : 'Unusual Activity',
      message: this.formatRapidTransactionMessage(alert, language),
      actionLabel: language === 'hi' ? 'Check Karein' : 'Investigate',
      actionUrl: `/reports/transactions?employee=${alert.employeeId}`,
      channels: ['app', 'sms'],
      language,
      userId,
      createdAt: new Date(),
      metadata: {
        employeeId: alert.employeeId,
        transactionCount: alert.transactionCount,
        totalAmount: alert.totalAmount
      }
    };

    await notificationManager.sendNotification(notification);
  }

  /**
   * Real-time monitoring of transaction
   */
  async monitorTransaction(transaction: any, userId: string): Promise<void> {
    // Check for large discount
    if (transaction.discount && transaction.discountPercentage > this.config.largeDiscountThreshold) {
      const alert: LargeDiscountAlert = {
        orderId: transaction.id,
        orderNumber: transaction.orderNumber,
        customerId: transaction.customerId,
        customerName: transaction.customerName,
        productId: transaction.productId,
        productName: transaction.productName,
        originalPrice: transaction.originalPrice,
        discountPercentage: transaction.discountPercentage,
        discountAmount: transaction.discountAmount,
        finalPrice: transaction.finalPrice,
        employeeId: transaction.employeeId,
        employeeName: transaction.employeeName,
        timestamp: new Date()
      };
      await this.sendLargeDiscountAlert(alert, userId);
    }

    // Check for high-value transaction
    if (transaction.amount > this.config.highValueTransactionThreshold) {
      const alert: HighValueTransactionAlert = {
        transactionId: transaction.id,
        type: transaction.type,
        amount: transaction.amount,
        customerId: transaction.customerId,
        customerName: transaction.customerName,
        supplierId: transaction.supplierId,
        supplierName: transaction.supplierName,
        employeeId: transaction.employeeId,
        employeeName: transaction.employeeName,
        timestamp: new Date(),
        description: transaction.description
      };
      await this.sendHighValueTransactionAlert(alert, userId);
    }
  }

  /**
   * Update configuration
   */
  async updateConfig(config: Partial<UnusualActivityConfig>): Promise<void> {
    this.config = { ...this.config, ...config };
    await this.saveConfig(this.config);
  }

  /**
   * Get current configuration
   */
  getConfig(): UnusualActivityConfig {
    return { ...this.config };
  }

  // Private helper methods

  private formatHighValueMessage(alert: HighValueTransactionAlert, language: string): string {
    const amount = this.formatCurrency(alert.amount);
    const type = this.getTransactionTypeLabel(alert.type, language);
    
    if (language === 'hi') {
      const party = alert.customerName || alert.supplierName || 'Unknown';
      return `${alert.employeeName} ne ${amount} ka ${type} kiya - ${party}`;
    } else {
      const party = alert.customerName || alert.supplierName || 'Unknown';
      return `${alert.employeeName} processed ${type} of ${amount} - ${party}`;
    }
  }

  private formatRapidTransactionMessage(alert: RapidTransactionAlert, language: string): string {
    const amount = this.formatCurrency(alert.totalAmount);
    
    if (language === 'hi') {
      return `${alert.employeeName} ne ${alert.timeWindow} minute mein ${alert.transactionCount} transactions kiye - Total ${amount}`;
    } else {
      return `${alert.employeeName} made ${alert.transactionCount} transactions in ${alert.timeWindow} minutes - Total ${amount}`;
    }
  }

  private getTransactionTypeLabel(type: string, language: string): string {
    const labels: Record<string, Record<string, string>> = {
      sale: { hi: 'sale', en: 'sale' },
      purchase: { hi: 'purchase', en: 'purchase' },
      payment: { hi: 'payment', en: 'payment' },
      refund: { hi: 'refund', en: 'refund' }
    };
    return labels[type]?.[language] || type;
  }

  private getTransactionUrl(alert: HighValueTransactionAlert): string {
    const urlMap: Record<string, string> = {
      sale: `/sales/orders/${alert.transactionId}`,
      purchase: `/procurement/purchase-orders/${alert.transactionId}`,
      payment: `/finance/payments/${alert.transactionId}`,
      refund: `/finance/refunds/${alert.transactionId}`
    };
    return urlMap[alert.type] || '/dashboard';
  }

  private formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0
    }).format(amount);
  }

  // Database operations (to be implemented with actual database)

  private async detectLargeDiscounts(userId: string): Promise<LargeDiscountAlert[]> {
    // In production, query database for recent transactions with large discounts
    // SELECT * FROM order_items 
    // WHERE discount_percentage > threshold 
    // AND created_at > NOW() - INTERVAL '1 hour'
    return [];
  }

  private async detectHighValueTransactions(userId: string): Promise<HighValueTransactionAlert[]> {
    // In production, query database for recent high-value transactions
    // SELECT * FROM transactions 
    // WHERE amount > threshold 
    // AND created_at > NOW() - INTERVAL '1 hour'
    return [];
  }

  private async detectInventoryDiscrepancies(userId: string): Promise<InventoryDiscrepancyAlert[]> {
    // In production, compare expected vs actual stock from recent counts
    // SELECT * FROM inventory_counts 
    // WHERE ABS((actual_stock - expected_stock) / expected_stock * 100) > threshold
    return [];
  }

  private async detectRapidTransactions(userId: string): Promise<RapidTransactionAlert[]> {
    // In production, analyze transaction patterns
    // SELECT employee_id, COUNT(*), SUM(amount)
    // FROM transactions
    // WHERE created_at > NOW() - INTERVAL '5 minutes'
    // GROUP BY employee_id
    // HAVING COUNT(*) > threshold
    return [];
  }

  private async getUserLanguage(userId: string): Promise<string> {
    // In production, fetch from user profile
    return 'en';
  }

  private async saveConfig(config: UnusualActivityConfig): Promise<void> {
    // In production, save to database
    console.log('Saving unusual activity config:', config);
  }
}

// Export singleton instance
export const unusualActivityAlertsService = new UnusualActivityAlertsService();
