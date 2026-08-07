// @ts-nocheck
/**
 * WhatsApp Order Taking Service
 * 
 * Parses incoming order messages using NLP
 * Extracts products and quantities
 * Creates orders automatically
 * Sends confirmation messages
 * 
 * Requirements: 22.4, 22.5
 */

import { WhatsAppIntegration, IncomingWhatsAppMessage } from './whatsapp-integration';
import { nlpEngine } from './nlp-engine';

// Order structure
export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  source: 'whatsapp' | 'web' | 'app';
  items: OrderItem[];
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  status: 'pending' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
  createdAt: Date;
  notes?: string;
}

export interface OrderItem {
  productId: string;
  productName: string;
  quantity: number;
  unit: string;
  rate: number;
  amount: number;
}

// Parsed order from message
export interface ParsedOrder {
  originalMessage: string;
  language: 'hi' | 'en' | 'hinglish';
  confidence: number;
  items: Array<{
    productName: string;
    quantity: number;
    unit?: string;
    confidence: number;
  }>;
  customerIntent: 'order' | 'inquiry' | 'complaint' | 'other';
  additionalNotes?: string;
}

// Product match result
export interface ProductMatch {
  productId: string;
  productName: string;
  matchScore: number;
  price: number;
  unit: string;
  inStock: boolean;
  stockQuantity: number;
}

// Order confirmation
export interface OrderConfirmation {
  orderId: string;
  orderNumber: string;
  items: OrderItem[];
  totalAmount: number;
  estimatedDelivery?: Date;
  message: string;
}

/**
 * WhatsApp Order Taking Service
 */
export class WhatsAppOrderTaking {
  private whatsappService: WhatsAppIntegration;
  private orderHistory: Map<string, Order[]>;

  constructor() {
    this.whatsappService = new WhatsAppIntegration();
    this.orderHistory = new Map();
  }

  /**
   * Log message
   */
  protected log(message: string): void {
    console.log(`[WhatsAppOrderTaking] ${message}`);
  }

  /**
   * Handle error
   */
  protected handleError(error: any, context: string): void {
    console.error(`[WhatsAppOrderTaking] ${context}:`, error);
  }

  /**
   * Process incoming order message
   */
  async processOrderMessage(message: IncomingWhatsAppMessage): Promise<Order | null> {
    try {
      this.log(`Processing order message from ${message.from}`);

      // Parse the message to extract order details
      const parsedOrder = await this.parseOrderMessage(message.content);

      if (parsedOrder.confidence < 0.6) {
        await this.requestClarification(message.from, parsedOrder);
        return null;
      }

      // Match products from catalog
      const matchedProducts = await this.matchProducts(parsedOrder.items);

      // Check if all products were found
      const unmatchedItems = parsedOrder.items.filter((item, index) => 
        !matchedProducts[index] || matchedProducts[index].matchScore < 0.7
      );

      if (unmatchedItems.length > 0) {
        await this.handleUnmatchedProducts(message.from, unmatchedItems);
        return null;
      }

      // Get or create customer
      const customer = await this.getOrCreateCustomer(message.from);

      // Create order
      const order = await this.createOrder(customer, matchedProducts, parsedOrder);

      // Send confirmation
      await this.sendOrderConfirmation(message.from, order);

      // Store in history
      const customerOrders = this.orderHistory.get(customer.id) || [];
      customerOrders.push(order);
      this.orderHistory.set(customer.id, customerOrders);

      this.log(`Order ${order.orderNumber} created successfully`);
      return order;
    } catch (error) {
      this.handleError(error, 'Failed to process order message');
      await this.sendErrorMessage(message.from);
      return null;
    }
  }

  /**
   * Parse order message using NLP
   */
  private async parseOrderMessage(message: string): Promise<ParsedOrder> {
    try {
      // Detect language
      const language = this.detectLanguage(message);

      // Extract products and quantities using NLP
      const items = await this.extractOrderItems(message, language);

      // Determine customer intent
      const intent = this.determineIntent(message);

      // Calculate confidence score
      const confidence = this.calculateConfidence(items, message);

      return {
        originalMessage: message,
        language,
        confidence,
        items,
        customerIntent: intent,
      };
    } catch (error) {
      this.handleError(error, 'Failed to parse order message');
      throw error;
    }
  }

  /**
   * Extract order items from message
   */
  private async extractOrderItems(
    message: string,
    language: 'hi' | 'en' | 'hinglish'
  ): Promise<ParsedOrder['items']> {
    const items: ParsedOrder['items'] = [];

    // Common patterns for orders in Hindi/English
    const patterns = [
      // "2 kg rice" or "2 किलो चावल"
      /(\d+)\s*(kg|किलो|kilo|kilogram)\s+([a-zA-Z\u0900-\u097F]+)/gi,
      // "5 packets biscuits" or "5 पैकेट बिस्किट"
      /(\d+)\s*(packet|packets|पैकेट|box|boxes|बॉक्स)\s+([a-zA-Z\u0900-\u097F]+)/gi,
      // "10 pieces soap" or "10 पीस साबुन"
      /(\d+)\s*(piece|pieces|पीस|nos|number)\s+([a-zA-Z\u0900-\u097F]+)/gi,
      // "3 liters oil" or "3 लीटर तेल"
      /(\d+)\s*(liter|liters|लीटर|l)\s+([a-zA-Z\u0900-\u097F]+)/gi,
    ];

    for (const pattern of patterns) {
      let match;
      while ((match = pattern.exec(message)) !== null) {
        const quantity = parseInt(match[1]);
        const unit = match[2];
        const productName = match[3];

        items.push({
          productName: productName.trim(),
          quantity,
          unit: this.normalizeUnit(unit),
          confidence: 0.8,
        });
      }
    }

    // If no structured patterns found, try NLP extraction
    if (items.length === 0) {
      const nlpResult = await nlpEngine.processQuery(
        { text: message, language }
      );

      // Extract entities from NLP result (if available)
      // This would use the actual NLP engine implementation
      // For now, return empty items array
    }

    return items;
  }

  /**
   * Detect language of message
   */
  private detectLanguage(message: string): 'hi' | 'en' | 'hinglish' {
    // Check for Devanagari script
    const hasDevanagari = /[\u0900-\u097F]/.test(message);
    
    // Check for common Hindi words in Roman script
    const hindiWords = ['chahiye', 'mangana', 'bhejo', 'kilo', 'packet'];
    const hasHindiWords = hindiWords.some(word => 
      message.toLowerCase().includes(word)
    );

    if (hasDevanagari) {
      return 'hi';
    } else if (hasHindiWords) {
      return 'hinglish';
    } else {
      return 'en';
    }
  }

  /**
   * Determine customer intent
   */
  private determineIntent(message: string): ParsedOrder['customerIntent'] {
    const lowerMessage = message.toLowerCase();

    // Order keywords
    const orderKeywords = ['order', 'send', 'deliver', 'mangana', 'bhejo', 'chahiye'];
    if (orderKeywords.some(kw => lowerMessage.includes(kw))) {
      return 'order';
    }

    // Inquiry keywords
    const inquiryKeywords = ['price', 'cost', 'available', 'stock', 'kya hai', 'kitna'];
    if (inquiryKeywords.some(kw => lowerMessage.includes(kw))) {
      return 'inquiry';
    }

    // Complaint keywords
    const complaintKeywords = ['problem', 'issue', 'complaint', 'wrong', 'dikkat', 'galat'];
    if (complaintKeywords.some(kw => lowerMessage.includes(kw))) {
      return 'complaint';
    }

    return 'other';
  }

  /**
   * Calculate confidence score for order parsing
   */
  private calculateConfidence(items: ParsedOrder['items'], message: string): number {
    if (items.length === 0) {
      return 0;
    }

    // Average item confidence
    const avgItemConfidence = items.reduce((sum, item) => sum + item.confidence, 0) / items.length;

    // Bonus for clear order indicators
    const hasOrderKeywords = /order|send|deliver|mangana|bhejo/i.test(message);
    const keywordBonus = hasOrderKeywords ? 0.1 : 0;

    // Penalty for ambiguous messages
    const isAmbiguous = message.split(' ').length < 3;
    const ambiguityPenalty = isAmbiguous ? 0.2 : 0;

    return Math.min(1, Math.max(0, avgItemConfidence + keywordBonus - ambiguityPenalty));
  }

  /**
   * Normalize unit names
   */
  private normalizeUnit(unit: string): string {
    const unitMap: Record<string, string> = {
      'kg': 'kg',
      'किलो': 'kg',
      'kilo': 'kg',
      'kilogram': 'kg',
      'packet': 'packet',
      'packets': 'packet',
      'पैकेट': 'packet',
      'box': 'box',
      'boxes': 'box',
      'बॉक्स': 'box',
      'piece': 'piece',
      'pieces': 'piece',
      'पीस': 'piece',
      'nos': 'piece',
      'liter': 'liter',
      'liters': 'liter',
      'लीटर': 'liter',
      'l': 'liter',
    };

    return unitMap[unit.toLowerCase()] || unit;
  }

  /**
   * Match products from catalog
   */
  private async matchProducts(items: ParsedOrder['items']): Promise<ProductMatch[]> {
    const matches: ProductMatch[] = [];

    for (const item of items) {
      // Search for product in catalog (would query database in real implementation)
      const match = await this.searchProduct(item.productName);
      matches.push(match);
    }

    return matches;
  }

  /**
   * Search for product in catalog
   */
  private async searchProduct(productName: string): Promise<ProductMatch> {
    // In real implementation, this would query the product database
    // For now, return a mock match
    return {
      productId: `prod_${Date.now()}`,
      productName: productName,
      matchScore: 0.85,
      price: 100,
      unit: 'piece',
      inStock: true,
      stockQuantity: 50,
    };
  }

  /**
   * Get or create customer
   */
  private async getOrCreateCustomer(phoneNumber: string): Promise<any> {
    // In real implementation, this would query/create customer in database
    return {
      id: `cust_${phoneNumber}`,
      name: 'Customer',
      phone: phoneNumber,
    };
  }

  /**
   * Create order
   */
  private async createOrder(
    customer: any,
    products: ProductMatch[],
    parsedOrder: ParsedOrder
  ): Promise<Order> {
    const items: OrderItem[] = products.map((product, index) => {
      const parsedItem = parsedOrder.items[index];
      const amount = product.price * parsedItem.quantity;

      return {
        productId: product.productId,
        productName: product.productName,
        quantity: parsedItem.quantity,
        unit: parsedItem.unit || product.unit,
        rate: product.price,
        amount,
      };
    });

    const subtotal = items.reduce((sum, item) => sum + item.amount, 0);
    const taxAmount = subtotal * 0.18; // 18% GST
    const totalAmount = subtotal + taxAmount;

    const order: Order = {
      id: `order_${Date.now()}`,
      orderNumber: `WA${Date.now().toString().slice(-6)}`,
      customerId: customer.id,
      customerName: customer.name,
      customerPhone: customer.phone,
      source: 'whatsapp',
      items,
      subtotal,
      taxAmount,
      totalAmount,
      status: 'pending',
      createdAt: new Date(),
      notes: parsedOrder.additionalNotes,
    };

    // Save order to database (would be implemented in real system)
    // await orderRepository.save(order);

    return order;
  }

  /**
   * Send order confirmation
   */
  private async sendOrderConfirmation(phoneNumber: string, order: Order): Promise<void> {
    const language = this.detectLanguage(order.notes || '');
    const message = this.buildConfirmationMessage(order, language);

    await this.whatsappService.sendMessage({
      to: phoneNumber,
      type: 'text',
      content: message,
    });
  }

  /**
   * Build confirmation message
   */
  private buildConfirmationMessage(order: Order, language: 'hi' | 'en' | 'hinglish'): string {
    if (language === 'hi') {
      let message = `✅ आपका ऑर्डर कन्फर्म हो गया है!\n\n`;
      message += `ऑर्डर नंबर: ${order.orderNumber}\n\n`;
      message += `वस्तुएं:\n`;
      
      order.items.forEach((item, index) => {
        message += `${index + 1}. ${item.productName} - ${item.quantity} ${item.unit} @ ₹${item.rate}\n`;
      });
      
      message += `\nकुल राशि: ₹${order.totalAmount.toFixed(2)}\n\n`;
      message += `हम जल्द ही आपका ऑर्डर डिलीवर करेंगे। धन्यवाद!`;
      
      return message;
    } else {
      let message = `✅ Your order has been confirmed!\n\n`;
      message += `Order Number: ${order.orderNumber}\n\n`;
      message += `Items:\n`;
      
      order.items.forEach((item, index) => {
        message += `${index + 1}. ${item.productName} - ${item.quantity} ${item.unit} @ ₹${item.rate}\n`;
      });
      
      message += `\nTotal Amount: ₹${order.totalAmount.toFixed(2)}\n\n`;
      message += `We will deliver your order soon. Thank you!`;
      
      return message;
    }
  }

  /**
   * Request clarification for low confidence orders
   */
  private async requestClarification(phoneNumber: string, parsedOrder: ParsedOrder): Promise<void> {
    const language = parsedOrder.language;
    
    let message: string;
    if (language === 'hi') {
      message = `क्षमा करें, मैं आपके ऑर्डर को पूरी तरह से समझ नहीं पाया।\n\n`;
      message += `कृपया इस फॉर्मेट में भेजें:\n`;
      message += `मात्रा + यूनिट + प्रोडक्ट का नाम\n\n`;
      message += `उदाहरण:\n`;
      message += `2 किलो चावल\n`;
      message += `5 पैकेट बिस्किट\n`;
      message += `10 पीस साबुन`;
    } else {
      message = `Sorry, I couldn't fully understand your order.\n\n`;
      message += `Please send in this format:\n`;
      message += `Quantity + Unit + Product Name\n\n`;
      message += `Example:\n`;
      message += `2 kg rice\n`;
      message += `5 packets biscuits\n`;
      message += `10 pieces soap`;
    }

    await this.whatsappService.sendMessage({
      to: phoneNumber,
      type: 'text',
      content: message,
    });
  }

  /**
   * Handle unmatched products
   */
  private async handleUnmatchedProducts(
    phoneNumber: string,
    unmatchedItems: ParsedOrder['items']
  ): Promise<void> {
    const productNames = unmatchedItems.map(item => item.productName).join(', ');
    
    const message = `Sorry, I couldn't find these products in our catalog: ${productNames}\n\n` +
                   `Please check the product names and try again, or contact us for assistance.`;

    await this.whatsappService.sendMessage({
      to: phoneNumber,
      type: 'text',
      content: message,
    });
  }

  /**
   * Send error message
   */
  private async sendErrorMessage(phoneNumber: string): Promise<void> {
    const message = `Sorry, there was an error processing your order. Please try again or contact our support team.`;

    await this.whatsappService.sendMessage({
      to: phoneNumber,
      type: 'text',
      content: message,
    });
  }

  /**
   * Get customer order history
   */
  getCustomerOrders(customerId: string): Order[] {
    return this.orderHistory.get(customerId) || [];
  }

  /**
   * Cancel order
   */
  async cancelOrder(orderId: string, reason?: string): Promise<void> {
    // Find order
    for (const [customerId, orders] of Array.from(this.orderHistory.entries())) {
      const order = orders.find(o => o.id === orderId);
      if (order) {
        order.status = 'cancelled';
        order.notes = reason ? `Cancelled: ${reason}` : 'Cancelled';
        
        // Notify customer
        await this.whatsappService.sendMessage({
          to: order.customerPhone,
          type: 'text',
          content: `Your order ${order.orderNumber} has been cancelled. ${reason || ''}`,
        });
        
        this.log(`Order ${orderId} cancelled`);
        return;
      }
    }

    throw new Error(`Order not found: ${orderId}`);
  }

  /**
   * Get order statistics
   */
  getOrderStats(): {
    total: number;
    pending: number;
    confirmed: number;
    cancelled: number;
    averageOrderValue: number;
  } {
    const allOrders: Order[] = [];
    for (const orders of Array.from(this.orderHistory.values())) {
      allOrders.push(...orders);
    }

    const total = allOrders.length;
    const pending = allOrders.filter(o => o.status === 'pending').length;
    const confirmed = allOrders.filter(o => o.status === 'confirmed').length;
    const cancelled = allOrders.filter(o => o.status === 'cancelled').length;
    const averageOrderValue = total > 0
      ? allOrders.reduce((sum, o) => sum + o.totalAmount, 0) / total
      : 0;

    return { total, pending, confirmed, cancelled, averageOrderValue };
  }
}

// Export singleton instance
export const whatsappOrderTaking = new WhatsAppOrderTaking();
