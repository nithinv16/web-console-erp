// @ts-nocheck
/**
 * WhatsApp Order Placement Service
 * 
 * Handles order placement via WhatsApp:
 * - Accept product codes via WhatsApp
 * - Accept product photos
 * - Process orders automatically
 * 
 * Requirements: 15.4
 */

import { createClient } from '@/lib/supabase';
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
import { whatsappAPI } from './whatsapp-business-api';
import { orderConfirmationTemplate } from './message-templates';

export interface OrderPlacementRequest {
  phoneNumber: string;
  customerId: string;
  message: string;
  imageUrl?: string;
}

export interface OrderPlacementResult {
  success: boolean;
  orderId?: string;
  message?: string;
  error?: string;
}

export class OrderPlacementService {
  private supabase = createClient();

  /**
   * Process order placement from WhatsApp message
   */
  async processOrderPlacement(request: OrderPlacementRequest): Promise<OrderPlacementResult> {
    try {
      // 1. Parse order from message (product codes or product photos)
      const orderItems = await this.parseOrderMessage(request.message, request.imageUrl);

      if (orderItems.length === 0) {
        return {
          success: false,
          error: 'Could not identify any products in your message. Please send product codes or photos.',
        };
      }

      // 2. Validate customer
      const { data: customer, error: customerError } = await this.supabase
        .from('customers')
        .select('*')
        .eq('id', request.customerId)
        .single();

      if (customerError || !customer) {
        return {
          success: false,
          error: 'Customer not found',
        };
      }

      // 3. Get customer price list
      const customerPriceList = await this.getCustomerPriceList(request.customerId);

      // 4. Create order
      const order = await this.createOrder({
        customerId: request.customerId,
        items: orderItems,
        priceListId: customerPriceList?.id,
      });

      // 5. Send order confirmation
      await this.sendOrderConfirmation(order.id, request.phoneNumber, customer.name);

      return {
        success: true,
        orderId: order.id,
        message: `Order #${order.order_number} has been created successfully!`,
      };
    } catch (error) {
      console.error('Error processing order placement:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Parse order message to extract products
   */
  private async parseOrderMessage(message: string, imageUrl?: string): Promise<any[]> {
    const items: any[] = [];

    // Method 1: Parse product codes from text (e.g., "PROD001 x2, PROD002 x5")
    const codePattern = /([A-Z0-9]+)\s*x?\s*(\d+)/gi;
    const codeMatches = message.matchAll(codePattern);

    for (const match of codeMatches) {
      const productCode = match[1];
      const quantity = parseInt(match[2], 10);

      const product = await this.findProductByCode(productCode);
      if (product) {
        items.push({
          productId: product.id,
          quantity,
          unitPrice: product.price || product.mrp,
        });
      }
    }

    // Method 2: If image provided, use OCR to identify products
    if (imageUrl && items.length === 0) {
      const imageProducts = await this.identifyProductsFromImage(imageUrl);
      items.push(...imageProducts);
    }

    // Method 3: Try fuzzy matching product names in message
    if (items.length === 0) {
      const nameProducts = await this.matchProductsByName(message);
      items.push(...nameProducts);
    }

    return items;
  }

  /**
   * Find product by SKU/code
   */
  private async findProductByCode(code: string): Promise<any | null> {
    try {
      const safeCode = sanitizePostgRestFilterValue(code);
      const { data, error } = await this.supabase
        .from('products')
        .select('*')
        .or(`sku.ilike.%${safeCode}%,code.ilike.%${safeCode}%`)
        .single();

      if (error || !data) return null;
      return data;
    } catch (error) {
      return null;
    }
  }

  /**
   * Identify products from image using OCR/image recognition
   */
  private async identifyProductsFromImage(imageUrl: string): Promise<any[]> {
    // This would integrate with OCR service or image recognition API
    // For now, return empty array - this should be implemented with actual OCR service
    try {
      // Placeholder: Would call OCR/image recognition service
      // const ocrResult = await ocrService.recognizeProducts(imageUrl);
      return [];
    } catch (error) {
      console.error('Error identifying products from image:', error);
      return [];
    }
  }

  /**
   * Match products by name in message
   */
  private async matchProductsByName(message: string): Promise<any[]> {
    // Simple keyword matching - can be enhanced with NLP
    const words = message.toLowerCase().split(/\s+/);
    const items: any[] = [];

    try {
      // Get all products
      const { data: products } = await this.supabase
        .from('products')
        // `sku` and `retail_price` do not exist on `products`; this select failed with
        // 42703, so WhatsApp order placement could never resolve a product.
        .select('id, name, price, mrp')
        .limit(100);

      if (!products) return [];

      for (const product of products) {
        const productNameWords = product.name.toLowerCase().split(/\s+/);
        const matches = words.filter(word => productNameWords.some(pw => pw.includes(word) || word.includes(pw)));

        if (matches.length >= 2) {
          // Try to extract quantity
          const quantityMatch = message.match(new RegExp(`(${product.name})\\s*x?\\s*(\\d+)`, 'i'));
          const quantity = quantityMatch ? parseInt(quantityMatch[2], 10) : 1;

          items.push({
            productId: product.id,
            quantity,
            unitPrice: product.price || product.mrp,
          });
        }
      }
    } catch (error) {
      console.error('Error matching products by name:', error);
    }

    return items;
  }

  /**
   * Get customer price list
   */
  private async getCustomerPriceList(customerId: string): Promise<any | null> {
    try {
      const { data } = await this.supabase
        .from('customer_price_lists')
        .select('price_list_id, price_lists(*)')
        .eq('customer_id', customerId)
        .single();

      return data?.price_lists || null;
    } catch (error) {
      return null;
    }
  }

  /**
   * Create order from items
   */
  private async createOrder(orderData: {
    customerId: string;
    items: any[];
    priceListId?: string;
  }): Promise<any> {
    try {
      // Generate order number
      const orderNumber = `ORD-${Date.now()}`;

      // Calculate totals
      const subtotal = orderData.items.reduce((sum, item) => sum + (item.unitPrice * item.quantity), 0);
      const taxAmount = subtotal * 0.18; // 18% GST (should be calculated properly)
      const total = subtotal + taxAmount;

      // Create order
      const { data: order, error } = await this.supabase
        .from('sales_orders')
        .insert({
          order_number: orderNumber,
          customer_id: orderData.customerId,
          order_date: new Date().toISOString(),
          status: 'pending',
          subtotal,
          tax_amount: taxAmount,
          total_amount: total,
          price_list_id: orderData.priceListId,
        })
        .select()
        .single();

      if (error) throw error;

      // Create order items
      const orderItems = orderData.items.map(item => ({
        order_id: order.id,
        product_id: item.productId,
        quantity: item.quantity,
        unit_price: item.unitPrice,
        total_price: item.unitPrice * item.quantity,
      }));

      await this.supabase.from('order_items').insert(orderItems);

      return order;
    } catch (error) {
      console.error('Error creating order:', error);
      throw error;
    }
  }

  /**
   * Send order confirmation via WhatsApp
   */
  private async sendOrderConfirmation(
    orderId: string,
    phoneNumber: string,
    customerName: string
  ): Promise<void> {
    try {
      const { data: order } = await this.supabase
        .from('sales_orders')
        .select('order_number, estimated_delivery_date')
        .eq('id', orderId)
        .single();

      if (!order) return;

      const deliveryDate = order.estimated_delivery_date
        ? new Date(order.estimated_delivery_date).toLocaleDateString('en-IN')
        : 'TBD';

      const template = orderConfirmationTemplate(
        customerName,
        order.order_number,
        deliveryDate
      );

      await whatsappAPI.sendTemplateMessage(phoneNumber, template);
    } catch (error) {
      console.error('Error sending order confirmation:', error);
    }
  }
}

export const orderPlacementService = new OrderPlacementService();

