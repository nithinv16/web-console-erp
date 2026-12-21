/**
 * WhatsApp Chatbot Service
 * 
 * Handles automated responses to common customer queries:
 * - Product availability queries
 * - Price inquiries
 * - Order tracking
 * 
 * Requirements: 15.10
 */

import { createClient } from '@/lib/supabase';
import { whatsappAPI } from './whatsapp-business-api';
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
import { orderStatusService } from './order-status';
import { orderPlacementService } from './order-placement';

export interface ChatbotQuery {
  phoneNumber: string;
  message: string;
  customerId?: string;
}

export interface ChatbotResponse {
  success: boolean;
  message: string;
  action?: 'order_status' | 'product_inquiry' | 'price_inquiry' | 'order_placement' | 'help';
}

export class WhatsAppChatbot {
  private supabase = createClient();

  /**
   * Process incoming message and generate response
   */
  async processMessage(query: ChatbotQuery): Promise<ChatbotResponse> {
    try {
      const normalizedMessage = query.message.toLowerCase().trim();

      // 1. Detect intent
      const intent = this.detectIntent(normalizedMessage);

      // 2. Handle based on intent
      switch (intent) {
        case 'order_status':
          return await this.handleOrderStatus(query);

        case 'product_inquiry':
          return await this.handleProductInquiry(query, normalizedMessage);

        case 'price_inquiry':
          return await this.handlePriceInquiry(query, normalizedMessage);

        case 'order_placement':
          return await this.handleOrderPlacement(query);

        case 'help':
          return this.handleHelp();

        default:
          return this.handleGeneralQuery(query);
      }
    } catch (error) {
      console.error('Error processing chatbot message:', error);
      return {
        success: false,
        message: 'Sorry, I encountered an error. Please try again or contact support.',
      };
    }
  }

  /**
   * Detect user intent from message
   */
  private detectIntent(message: string): string {
    // Order status keywords
    if (/\b(order|status|track|tracking|where|delivery|delivered|shipped)\b/i.test(message)) {
      return 'order_status';
    }

    // Product inquiry keywords
    if (/\b(available|stock|inventory|have|do you have|stock|quantity)\b/i.test(message)) {
      return 'product_inquiry';
    }

    // Price inquiry keywords
    if (/\b(price|cost|how much|rate|rupees|₹)\b/i.test(message)) {
      return 'price_inquiry';
    }

    // Order placement keywords
    if (/\b(order|buy|purchase|want|need|send me|give me)\b/i.test(message) && 
        (/\b(product|item|code|sku)\b/i.test(message) || /\d/.test(message))) {
      return 'order_placement';
    }

    // Help keywords
    if (/\b(help|hi|hello|support|what can|commands|options)\b/i.test(message)) {
      return 'help';
    }

    return 'general';
  }

  /**
   * Handle order status query
   */
  private async handleOrderStatus(query: ChatbotQuery): Promise<ChatbotResponse> {
    const result = await orderStatusService.processStatusQuery({
      phoneNumber: query.phoneNumber,
      message: query.message,
      customerId: query.customerId,
    });

    return {
      success: result.success,
      message: result.message || result.error || 'Order status information sent.',
      action: 'order_status',
    };
  }

  /**
   * Handle product availability inquiry
   */
  private async handleProductInquiry(
    query: ChatbotQuery,
    message: string
  ): Promise<ChatbotResponse> {
    try {
      // Extract product name/code
      const productName = this.extractProductName(message);

      if (!productName) {
        return {
          success: false,
          message: 'Please specify which product you\'re asking about. Send the product name or code.',
          action: 'product_inquiry',
        };
      }

      // Search for product
      const product = await this.searchProduct(productName);

      if (!product) {
        return {
          success: false,
          message: `Sorry, I couldn't find "${productName}" in our catalog. Please check the product name or code.`,
          action: 'product_inquiry',
        };
      }

      // Format response
      // stock_available, not stock_quantity: the latter exists but is NULL in every row,
      // so this always reported "Out of Stock".
      const stockStatus = (product.stock_available || 0) > 0 ? '✅ In Stock' : '❌ Out of Stock';
      const response = `📦 *Product: ${product.name}*\n\n` +
        `Stock: ${stockStatus}\n` +
        `Available Quantity: ${product.stock_available || 0}\n` +
        `Price: ₹${product.price || product.mrp}\n` +
        `SKU: ${product.sku}\n\n` +
        `Reply "ORDER ${product.sku} x1" to place an order.`;

      // Send response
      await whatsappAPI.sendTextMessage(query.phoneNumber, response);

      return {
        success: true,
        message: response,
        action: 'product_inquiry',
      };
    } catch (error) {
      return {
        success: false,
        message: 'Error checking product availability. Please try again.',
        action: 'product_inquiry',
      };
    }
  }

  /**
   * Handle price inquiry
   */
  private async handlePriceInquiry(
    query: ChatbotQuery,
    message: string
  ): Promise<ChatbotResponse> {
    try {
      const productName = this.extractProductName(message);

      if (!productName) {
        return {
          success: false,
          message: 'Please specify which product price you\'re asking about.',
          action: 'price_inquiry',
        };
      }

      const product = await this.searchProduct(productName);

      if (!product) {
        return {
          success: false,
          message: `Product "${productName}" not found. Please check the product name.`,
          action: 'price_inquiry',
        };
      }

      // Get customer-specific price if customer ID available
      let price = product.price || product.mrp;
      if (query.customerId) {
        const customerPrice = await this.getCustomerPrice(query.customerId, product.id);
        if (customerPrice) {
          price = customerPrice;
        }
      }

      const response = `💰 *Price for ${product.name}*\n\n` +
        `MRP: ₹${product.mrp}\n` +
        `Retail Price: ₹${price}\n` +
        (product.description ? `Description: ${product.description.substring(0, 100)}...\n` : '') +
        `\nReply "ORDER ${product.sku}" to place an order.`;

      await whatsappAPI.sendTextMessage(query.phoneNumber, response);

      return {
        success: true,
        message: response,
        action: 'price_inquiry',
      };
    } catch (error) {
      return {
        success: false,
        message: 'Error fetching price. Please try again.',
        action: 'price_inquiry',
      };
    }
  }

  /**
   * Handle order placement
   */
  private async handleOrderPlacement(query: ChatbotQuery): Promise<ChatbotResponse> {
    if (!query.customerId) {
      return {
        success: false,
        message: 'Please register or login to place orders. Contact support for assistance.',
        action: 'order_placement',
      };
    }

    const result = await orderPlacementService.processOrderPlacement({
      phoneNumber: query.phoneNumber,
      customerId: query.customerId,
      message: query.message,
    });

    return {
      success: result.success,
      message: result.message || result.error || 'Order processing initiated.',
      action: 'order_placement',
    };
  }

  /**
   * Handle help request
   */
  private handleHelp(): ChatbotResponse {
    const helpMessage = `👋 *How can I help you?*\n\n` +
      `I can assist with:\n` +
      `• 📦 Check product availability\n` +
      `• 💰 Get product prices\n` +
      `• 📋 Track your orders\n` +
      `• 🛒 Place new orders\n\n` +
      `*Examples:*\n` +
      `• "Do you have Product Name?"\n` +
      `• "Price of Product Name"\n` +
      `• "Order status ORD-123456"\n` +
      `• "Order PROD001 x2"\n\n` +
      `Just send me your query and I'll help!`;

    return {
      success: true,
      message: helpMessage,
      action: 'help',
    };
  }

  /**
   * Handle general/unrecognized query
   */
  private handleGeneralQuery(query: ChatbotQuery): ChatbotResponse {
    return {
      success: true,
      message: `I'm here to help! You can:\n` +
        `• Check product availability\n` +
        `• Get prices\n` +
        `• Track orders\n` +
        `• Place orders\n\n` +
        `Send "HELP" for more options.`,
    };
  }

  /**
   * Extract product name from message
   */
  private extractProductName(message: string): string | null {
    // Try to extract after keywords like "price of", "have", etc.
    const patterns = [
      /(?:price|cost|rate|have|availability)\s+(?:of|for)?\s+(.+)/i,
      /(.+?)\s+(?:price|cost|rate)/i,
      /(.+)/, // Fallback: entire message
    ];

    for (const pattern of patterns) {
      const match = message.match(pattern);
      if (match && match[1]) {
        const productName = match[1].trim();
        // Remove common stop words
        return productName.replace(/\b(the|a|an|is|are|what|how|do|you|have)\b/gi, '').trim();
      }
    }

    return null;
  }

  /**
   * Search for product
   */
  private async searchProduct(searchTerm: string): Promise<any | null> {
    try {
      // Try exact match first (by SKU/code)
      const safeSearchTerm = sanitizePostgRestFilterValue(searchTerm);
      const { data: exactMatch } = await this.supabase
        .from('products')
        .select('*')
        .or(`sku.ilike.%${safeSearchTerm}%,code.ilike.%${safeSearchTerm}%,name.ilike.%${safeSearchTerm}%`)
        .limit(1)
        .single();

      if (exactMatch) return exactMatch;

      // Try fuzzy search
      const { data: fuzzyMatches } = await this.supabase
        .from('products')
        .select('*')
        .ilike('name', `%${searchTerm}%`)
        .limit(1);

      return fuzzyMatches?.[0] || null;
    } catch (error) {
      return null;
    }
  }

  /**
   * Get customer-specific price
   */
  private async getCustomerPrice(customerId: string, productId: string): Promise<number | null> {
    try {
      const { data: priceList } = await this.supabase
        .from('customer_price_lists')
        .select('price_list_id')
        .eq('customer_id', customerId)
        .single();

      if (!priceList) return null;

      const { data: productPrice } = await this.supabase
        .from('product_prices')
        .select('price')
        .eq('product_id', productId)
        .eq('price_list_id', priceList.price_list_id)
        .single();

      return productPrice?.price || null;
    } catch (error) {
      return null;
    }
  }
}

export const whatsappChatbot = new WhatsAppChatbot();

