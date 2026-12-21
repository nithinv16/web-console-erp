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
   * Result for an action whose backing integration does not exist. These
   * actions used to sleep and report success with made-up data; they now
   * say plainly that nothing happened.
   */
  private unavailable(
    code: 'NOT_CONFIGURED' | 'NOT_IMPLEMENTED',
    message: string,
    messageHindi: string
  ): ActionResult {
    return { success: false, message, messageHindi, error: code };
  }

  /**
   * Send payment reminder to customer
   * Action: send_payment_reminder
   */
  async sendPaymentReminder(data: PaymentReminderData): Promise<ActionResult> {
    // No messaging channel is wired to this action (it only receives a
    // customer id, not a verified phone/email).
    return this.unavailable(
      'NOT_CONFIGURED',
      `Payment reminder not sent: ${data.channel} messaging is not configured for suggested actions`,
      `भुगतान रिमाइंडर नहीं भेजा गया: ${data.channel} संदेश सेवा कॉन्फ़िगर नहीं है`
    );
  }

  /**
   * Create purchase order for low stock product
   * Action: create_purchase_order
   */
  async createPurchaseOrder(_data: PurchaseOrderData): Promise<ActionResult> {
    return this.unavailable(
      'NOT_IMPLEMENTED',
      'Purchase orders cannot be created from suggestions yet; create it from the Purchase Orders page',
      'सुझाव से खरीद ऑर्डर अभी नहीं बनाया जा सकता; खरीद ऑर्डर पेज से बनाएं'
    );
  }

  /**
   * Recommend products for invoice based on customer history
   * Action: suggest_frequently_bought_together
   *
   * No purchase-history source is connected; returns no recommendations
   * rather than invented products.
   */
  async recommendProductsForInvoice(
    _customerId: string,
    _currentProducts: string[]
  ): Promise<ProductRecommendation[]> {
    return [];
  }

  /**
   * Apply customer-specific discount
   * Action: apply_customer_discount
   */
  async applyCustomerDiscount(
    _customerId: string,
    _invoiceAmount: number
  ): Promise<ActionResult> {
    return this.unavailable(
      'NOT_IMPLEMENTED',
      'Customer discount tiers are not available; apply the discount on the invoice manually',
      'ग्राहक छूट स्तर उपलब्ध नहीं हैं; इनवॉइस पर छूट मैन्युअल रूप से लागू करें'
    );
  }

  /**
   * Check alternative products for out-of-stock items
   * Action: check_alternative_products
   */
  async checkAlternativeProducts(_productId: string): Promise<ProductRecommendation[]> {
    return [];
  }

  /**
   * Notify customers about low stock
   * Action: notify_customers
   */
  async notifyCustomersLowStock(_productId: string): Promise<ActionResult> {
    return this.unavailable(
      'NOT_CONFIGURED',
      'Customers were not notified: messaging is not configured for suggested actions',
      'ग्राहकों को सूचित नहीं किया गया: संदेश सेवा कॉन्फ़िगर नहीं है'
    );
  }

  /**
   * Repeat last transaction for customer
   * Action: use_last_transaction
   */
  async repeatLastTransaction(_customerId: string): Promise<ActionResult> {
    return this.unavailable(
      'NOT_IMPLEMENTED',
      'Repeating the last transaction is not available from suggestions yet',
      'सुझाव से पिछला लेनदेन दोहराना अभी उपलब्ध नहीं है'
    );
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
