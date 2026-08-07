// @ts-nocheck
/**
 * Context-Aware Actions Service
 * 
 * Implements specific actions that can be triggered from contextual suggestions.
 * Handles actions like sending reminders, creating purchase orders, and recommending products.
 * 
 * Requirements: 27.1, 27.2, 27.3
 */

import { RuleBasedAIService, AIPredictionInput, AIPredictionOutput } from './base-ai-service';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface ActionResult {
  success: boolean;
  message: string;
  messageHindi?: string;
  data?: any;
  error?: string;
}

export interface PaymentReminderData {
  customerId: string;
  amount: number;
  dueDate: Date;
  invoiceNumbers: string[];
  channel: 'whatsapp' | 'sms' | 'email';
}

export interface PurchaseOrderData {
  productId: string;
  quantity: number;
  supplierId?: string;
  urgency: 'normal' | 'urgent';
}

export interface ProductRecommendation {
  productId: string;
  productName: string;
  reason: string;
  confidence: number;
  price: number;
  stock: number;
}

// ============================================================================
// Context-Aware Actions Service
// ============================================================================

export class ContextAwareActions extends RuleBasedAIService {
  constructor() {
    super({ serviceName: 'ContextAwareActions', enableLogging: true });
  }

  protected async execute(input: AIPredictionInput): Promise<AIPredictionOutput> {
    // Not used for this service
    return { prediction: null, confidence: 0 };
  }

  /**
   * Helper method for logging
   */
  private log(level: string, message: string): void {
    console.log(`[${this.config.serviceName}] ${level.toUpperCase()}: ${message}`);
  }

  /**
   * Helper method for error handling
   */
  private handleError(error: Error, operation: string): void {
    console.error(`[${this.config.serviceName}] Error in ${operation}:`, error);
  }

  /**
   * Send payment reminder to customer
   * Action: send_payment_reminder
   */
  async sendPaymentReminder(data: PaymentReminderData): Promise<ActionResult> {
    try {
      console.log(`[ContextAwareActions] Sending payment reminder to customer ${data.customerId}`);

      // In a real implementation, this would integrate with WhatsApp/SMS/Email service
      // For now, we'll simulate the action
      
      const message = this.formatPaymentReminderMessage(data);
      
      // Simulate sending
      await this.simulateDelay(500);

      return {
        success: true,
        message: `Payment reminder sent to customer via ${data.channel}`,
        messageHindi: `ग्राहक को ${data.channel} के माध्यम से भुगतान रिमाइंडर भेजा गया`,
        data: {
          customerId: data.customerId,
          channel: data.channel,
          message
        }
      };
    } catch (error) {
      this.handleError(error as Error, 'sendPaymentReminder');
      return {
        success: false,
        message: 'Failed to send payment reminder',
        messageHindi: 'भुगतान रिमाइंडर भेजने में विफल',
        error: (error as Error).message
      };
    }
  }

  /**
   * Create purchase order for low stock product
   * Action: create_purchase_order
   */
  async createPurchaseOrder(data: PurchaseOrderData): Promise<ActionResult> {
    try {
      this.log('info', `Creating purchase order for product ${data.productId}`);

      // Get product details
      const product = await this.getProductDetails(data.productId);
      
      if (!product) {
        return {
          success: false,
          message: 'Product not found',
          messageHindi: 'उत्पाद नहीं मिला'
        };
      }

      // Determine supplier
      const supplierId = data.supplierId || product.preferredSupplierId;
      
      if (!supplierId) {
        return {
          success: false,
          message: 'No supplier configured for this product',
          messageHindi: 'इस उत्पाद के लिए कोई आपूर्तिकर्ता कॉन्फ़िगर नहीं है'
        };
      }

      // Calculate order quantity
      const orderQuantity = data.quantity || this.calculateOptimalOrderQuantity(product);

      // Create PO (simulated)
      const poNumber = `PO-${Date.now()}`;
      
      await this.simulateDelay(300);

      return {
        success: true,
        message: `Purchase order ${poNumber} created for ${orderQuantity} units`,
        messageHindi: `${orderQuantity} इकाइयों के लिए खरीद ऑर्डर ${poNumber} बनाया गया`,
        data: {
          poNumber,
          productId: data.productId,
          productName: product.name,
          quantity: orderQuantity,
          supplierId,
          estimatedCost: orderQuantity * product.purchasePrice
        }
      };
    } catch (error) {
      this.handleError(error as Error, 'createPurchaseOrder');
      return {
        success: false,
        message: 'Failed to create purchase order',
        messageHindi: 'खरीद ऑर्डर बनाने में विफल',
        error: (error as Error).message
      };
    }
  }

  /**
   * Recommend products for invoice based on customer history
   * Action: suggest_frequently_bought_together
   */
  async recommendProductsForInvoice(
    customerId: string,
    currentProducts: string[]
  ): Promise<ProductRecommendation[]> {
    try {
      this.log('info', `Recommending products for customer ${customerId}`);

      // Get customer purchase history
      const purchaseHistory = await this.getCustomerPurchaseHistory(customerId);
      
      // Analyze frequently bought together patterns
      const recommendations = this.analyzeFrequentlyBoughtTogether(
        currentProducts,
        purchaseHistory
      );

      return recommendations;
    } catch (error) {
      this.handleError(error as Error, 'recommendProductsForInvoice');
      return [];
    }
  }

  /**
   * Apply customer-specific discount
   * Action: apply_customer_discount
   */
  async applyCustomerDiscount(
    customerId: string,
    invoiceAmount: number
  ): Promise<ActionResult> {
    try {
      this.log('info', `Applying discount for customer ${customerId}`);

      // Get customer discount tier
      const customer = await this.getCustomerDetails(customerId);
      
      if (!customer) {
        return {
          success: false,
          message: 'Customer not found',
          messageHindi: 'ग्राहक नहीं मिला'
        };
      }

      const discountPercent = customer.discountTier || 0;
      const discountAmount = (invoiceAmount * discountPercent) / 100;

      return {
        success: true,
        message: `${discountPercent}% discount applied (₹${discountAmount.toFixed(2)})`,
        messageHindi: `${discountPercent}% छूट लागू की गई (₹${discountAmount.toFixed(2)})`,
        data: {
          discountPercent,
          discountAmount,
          finalAmount: invoiceAmount - discountAmount
        }
      };
    } catch (error) {
      this.handleError(error as Error, 'applyCustomerDiscount');
      return {
        success: false,
        message: 'Failed to apply discount',
        messageHindi: 'छूट लागू करने में विफल',
        error: (error as Error).message
      };
    }
  }

  /**
   * Check alternative products for out-of-stock items
   * Action: check_alternative_products
   */
  async checkAlternativeProducts(productId: string): Promise<ProductRecommendation[]> {
    try {
      this.log('info', `Finding alternatives for product ${productId}`);

      const product = await this.getProductDetails(productId);
      
      if (!product) {
        return [];
      }

      // Find products in same category with stock
      const alternatives = await this.findAlternativeProducts(product);

      return alternatives;
    } catch (error) {
      this.handleError(error as Error, 'checkAlternativeProducts');
      return [];
    }
  }

  /**
   * Notify customers about low stock
   * Action: notify_customers
   */
  async notifyCustomersLowStock(productId: string): Promise<ActionResult> {
    try {
      this.log('info', `Notifying customers about low stock for product ${productId}`);

      const product = await this.getProductDetails(productId);
      
      if (!product) {
        return {
          success: false,
          message: 'Product not found',
          messageHindi: 'उत्पाद नहीं मिला'
        };
      }

      // Get customers who frequently buy this product
      const interestedCustomers = await this.getInterestedCustomers(productId);

      // Send notifications (simulated)
      await this.simulateDelay(500);

      return {
        success: true,
        message: `Notified ${interestedCustomers.length} customers about low stock`,
        messageHindi: `${interestedCustomers.length} ग्राहकों को कम स्टॉक के बारे में सूचित किया`,
        data: {
          productId,
          productName: product.name,
          customersNotified: interestedCustomers.length
        }
      };
    } catch (error) {
      this.handleError(error as Error, 'notifyCustomersLowStock');
      return {
        success: false,
        message: 'Failed to notify customers',
        messageHindi: 'ग्राहकों को सूचित करने में विफल',
        error: (error as Error).message
      };
    }
  }

  /**
   * Repeat last transaction for customer
   * Action: use_last_transaction
   */
  async repeatLastTransaction(customerId: string): Promise<ActionResult> {
    try {
      this.log('info', `Repeating last transaction for customer ${customerId}`);

      const lastTransaction = await this.getLastTransaction(customerId);
      
      if (!lastTransaction) {
        return {
          success: false,
          message: 'No previous transaction found',
          messageHindi: 'कोई पिछला लेनदेन नहीं मिला'
        };
      }

      return {
        success: true,
        message: 'Last transaction loaded',
        messageHindi: 'पिछला लेनदेन लोड किया गया',
        data: {
          transactionId: lastTransaction.id,
          items: lastTransaction.items,
          totalAmount: lastTransaction.totalAmount
        }
      };
    } catch (error) {
      this.handleError(error as Error, 'repeatLastTransaction');
      return {
        success: false,
        message: 'Failed to load last transaction',
        messageHindi: 'पिछला लेनदेन लोड करने में विफल',
        error: (error as Error).message
      };
    }
  }

  // ============================================================================
  // Helper Methods
  // ============================================================================

  /**
   * Format payment reminder message
   */
  private formatPaymentReminderMessage(data: PaymentReminderData): string {
    const dueDate = data.dueDate.toLocaleDateString('en-IN');
    const invoices = data.invoiceNumbers.join(', ');
    
    return `Dear Customer, this is a friendly reminder that payment of ₹${data.amount} ` +
           `for invoice(s) ${invoices} is due on ${dueDate}. ` +
           `Please make the payment at your earliest convenience. Thank you!`;
  }

  /**
   * Get product details (simulated)
   */
  private async getProductDetails(productId: string): Promise<any> {
    await this.simulateDelay(100);
    
    // Simulated product data
    return {
      id: productId,
      name: `Product ${productId}`,
      currentStock: 5,
      reorderPoint: 10,
      preferredSupplierId: 'SUP001',
      purchasePrice: 100,
      sellingPrice: 150,
      category: 'Electronics'
    };
  }

  /**
   * Calculate optimal order quantity
   */
  private calculateOptimalOrderQuantity(product: any): number {
    // Simple EOQ calculation
    const reorderQuantity = product.reorderPoint * 2;
    return Math.max(reorderQuantity, 10);
  }

  /**
   * Get customer purchase history (simulated)
   */
  private async getCustomerPurchaseHistory(customerId: string): Promise<any[]> {
    await this.simulateDelay(100);
    
    // Simulated purchase history
    return [
      { productId: 'P001', productName: 'Product A', quantity: 5, date: new Date() },
      { productId: 'P002', productName: 'Product B', quantity: 3, date: new Date() },
      { productId: 'P003', productName: 'Product C', quantity: 2, date: new Date() }
    ];
  }

  /**
   * Analyze frequently bought together patterns
   */
  private analyzeFrequentlyBoughtTogether(
    currentProducts: string[],
    purchaseHistory: any[]
  ): ProductRecommendation[] {
    // Simple association rule mining
    const recommendations: ProductRecommendation[] = [];
    
    // Find products that appear together in history
    const productCounts = new Map<string, number>();
    
    purchaseHistory.forEach(item => {
      if (!currentProducts.includes(item.productId)) {
        const count = productCounts.get(item.productId) || 0;
        productCounts.set(item.productId, count + 1);
      }
    });

    // Convert to recommendations
    productCounts.forEach((count, productId) => {
      recommendations.push({
        productId,
        productName: `Product ${productId}`,
        reason: 'Frequently bought together',
        confidence: Math.min(count / purchaseHistory.length, 1.0),
        price: 100,
        stock: 50
      });
    });

    return recommendations.slice(0, 5);
  }

  /**
   * Get customer details (simulated)
   */
  private async getCustomerDetails(customerId: string): Promise<any> {
    await this.simulateDelay(100);
    
    return {
      id: customerId,
      name: `Customer ${customerId}`,
      discountTier: 5, // 5% discount
      outstandingBalance: 5000,
      paymentStatus: 'overdue'
    };
  }

  /**
   * Find alternative products (simulated)
   */
  private async findAlternativeProducts(product: any): Promise<ProductRecommendation[]> {
    await this.simulateDelay(100);
    
    // Simulated alternatives
    return [
      {
        productId: 'ALT001',
        productName: 'Alternative Product 1',
        reason: 'Same category, in stock',
        confidence: 0.9,
        price: product.sellingPrice * 1.1,
        stock: 25
      },
      {
        productId: 'ALT002',
        productName: 'Alternative Product 2',
        reason: 'Similar specifications',
        confidence: 0.8,
        price: product.sellingPrice * 0.95,
        stock: 15
      }
    ];
  }

  /**
   * Get interested customers (simulated)
   */
  private async getInterestedCustomers(productId: string): Promise<string[]> {
    await this.simulateDelay(100);
    
    // Simulated customer list
    return ['CUST001', 'CUST002', 'CUST003'];
  }

  /**
   * Get last transaction (simulated)
   */
  private async getLastTransaction(customerId: string): Promise<any> {
    await this.simulateDelay(100);
    
    return {
      id: 'TXN001',
      customerId,
      items: [
        { productId: 'P001', quantity: 2, price: 100 },
        { productId: 'P002', quantity: 1, price: 150 }
      ],
      totalAmount: 350,
      date: new Date()
    };
  }

  /**
   * Simulate async delay
   */
  private simulateDelay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

let contextAwareActionsInstance: ContextAwareActions | null = null;

export function getContextAwareActions(): ContextAwareActions {
  if (!contextAwareActionsInstance) {
    contextAwareActionsInstance = new ContextAwareActions();
  }
  return contextAwareActionsInstance;
}

export default ContextAwareActions;
