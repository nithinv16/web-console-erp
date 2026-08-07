// @ts-nocheck
/**
 * POS Interface Service
 * Simplified Point of Sale interface for kirana stores and retailers
 * Optimized for quick billing with large buttons and minimal fields
 * 
 * Requirements: 8.1
 */

import { createClient } from '@/lib/supabase';

export interface POSCartItem {
  id: string;
  productId: string;
  productName: string;
  barcode?: string;
  quantity: number;
  rate: number;
  discount: number;
  taxRate: number;
  amount: number;
}

export interface POSCart {
  items: POSCartItem[];
  subtotal: number;
  totalDiscount: number;
  totalTax: number;
  grandTotal: number;
}

export interface POSPayment {
  method: 'CASH' | 'UPI' | 'CARD' | 'CREDIT';
  amount: number;
  reference?: string;
}

export interface POSBillResult {
  invoiceId: string;
  invoiceNumber: string;
  totalAmount: number;
  paymentReceived: number;
  changeAmount: number;
  timestamp: Date;
}

export class POSInterfaceService {
  private supabase = createClient();

  /**
   * Add product to cart by barcode or product ID
   */
  async addToCart(
    cart: POSCart,
    productIdentifier: string,
    quantity: number = 1
  ): Promise<POSCart> {
    try {
      // Search by barcode or product ID
      const { data: product, error } = await this.supabase
        .from('products')
        .select('id, name, barcode, selling_price, tax_rate, discount_percentage')
        .or(`id.eq.${productIdentifier},barcode.eq.${productIdentifier}`)
        .single();

      if (error || !product) {
        throw new Error('Product not found');
      }

      // Check if product already in cart
      const existingItemIndex = cart.items.findIndex(
        item => item.productId === product.id
      );

      if (existingItemIndex >= 0) {
        // Update quantity
        cart.items[existingItemIndex].quantity += quantity;
        cart.items[existingItemIndex].amount = this.calculateItemAmount(
          cart.items[existingItemIndex]
        );
      } else {
        // Add new item
        const newItem: POSCartItem = {
          id: `cart-${Date.now()}-${Math.random()}`,
          productId: product.id,
          productName: product.name,
          barcode: product.barcode,
          quantity,
          rate: product.selling_price,
          discount: product.discount_percentage || 0,
          taxRate: product.tax_rate || 0,
          amount: 0
        };
        newItem.amount = this.calculateItemAmount(newItem);
        cart.items.push(newItem);
      }

      // Recalculate cart totals
      return this.recalculateCart(cart);
    } catch (error) {
      console.error('Error adding to cart:', error);
      throw error;
    }
  }

  /**
   * Remove item from cart
   */
  removeFromCart(cart: POSCart, itemId: string): POSCart {
    cart.items = cart.items.filter(item => item.id !== itemId);
    return this.recalculateCart(cart);
  }

  /**
   * Update item quantity
   */
  updateQuantity(cart: POSCart, itemId: string, quantity: number): POSCart {
    const item = cart.items.find(i => i.id === itemId);
    if (item) {
      item.quantity = quantity;
      item.amount = this.calculateItemAmount(item);
    }
    return this.recalculateCart(cart);
  }

  /**
   * Apply discount to item
   */
  applyDiscount(cart: POSCart, itemId: string, discountPercentage: number): POSCart {
    const item = cart.items.find(i => i.id === itemId);
    if (item) {
      item.discount = discountPercentage;
      item.amount = this.calculateItemAmount(item);
    }
    return this.recalculateCart(cart);
  }

  /**
   * Calculate item amount with discount and tax
   */
  private calculateItemAmount(item: POSCartItem): number {
    const baseAmount = item.quantity * item.rate;
    const discountAmount = baseAmount * (item.discount / 100);
    const taxableAmount = baseAmount - discountAmount;
    const taxAmount = taxableAmount * (item.taxRate / 100);
    return taxableAmount + taxAmount;
  }

  /**
   * Recalculate cart totals
   */
  private recalculateCart(cart: POSCart): POSCart {
    let subtotal = 0;
    let totalDiscount = 0;
    let totalTax = 0;

    cart.items.forEach(item => {
      const baseAmount = item.quantity * item.rate;
      const discountAmount = baseAmount * (item.discount / 100);
      const taxableAmount = baseAmount - discountAmount;
      const taxAmount = taxableAmount * (item.taxRate / 100);

      subtotal += baseAmount;
      totalDiscount += discountAmount;
      totalTax += taxAmount;
    });

    cart.subtotal = subtotal;
    cart.totalDiscount = totalDiscount;
    cart.totalTax = totalTax;
    cart.grandTotal = subtotal - totalDiscount + totalTax;

    return cart;
  }

  /**
   * Process payment and create invoice
   */
  async processBill(
    cart: POSCart,
    customerId: string | null,
    payment: POSPayment
  ): Promise<POSBillResult> {
    try {
      const user = await this.supabase.auth.getUser();
      if (!user.data.user) {
        throw new Error('User not authenticated');
      }

      // Create invoice
      const { data: invoice, error: invoiceError } = await this.supabase
        .from('invoices')
        .insert({
          customer_id: customerId,
          invoice_type: 'B2C',
          status: 'PAID',
          subtotal: cart.subtotal,
          discount_amount: cart.totalDiscount,
          tax_amount: cart.totalTax,
          total_amount: cart.grandTotal,
          payment_method: payment.method,
          payment_status: 'PAID',
          created_by: user.data.user.id
        })
        .select()
        .single();

      if (invoiceError || !invoice) {
        throw new Error('Failed to create invoice');
      }

      // Create invoice line items
      const lineItems = cart.items.map(item => ({
        invoice_id: invoice.id,
        product_id: item.productId,
        description: item.productName,
        quantity: item.quantity,
        rate: item.rate,
        discount_percentage: item.discount,
        tax_rate: item.taxRate,
        amount: item.amount
      }));

      const { error: lineItemsError } = await this.supabase
        .from('invoice_line_items')
        .insert(lineItems);

      if (lineItemsError) {
        throw new Error('Failed to create invoice line items');
      }

      // Record payment
      const { error: paymentError } = await this.supabase
        .from('payments')
        .insert({
          invoice_id: invoice.id,
          amount: payment.amount,
          payment_method: payment.method,
          payment_reference: payment.reference,
          payment_date: new Date().toISOString(),
          created_by: user.data.user.id
        });

      if (paymentError) {
        throw new Error('Failed to record payment');
      }

      // Update inventory
      for (const item of cart.items) {
        await this.updateInventory(item.productId, -item.quantity);
      }

      // Calculate change
      const changeAmount = payment.amount - cart.grandTotal;

      return {
        invoiceId: invoice.id,
        invoiceNumber: invoice.invoice_number,
        totalAmount: cart.grandTotal,
        paymentReceived: payment.amount,
        changeAmount: changeAmount > 0 ? changeAmount : 0,
        timestamp: new Date()
      };
    } catch (error) {
      console.error('Error processing bill:', error);
      throw error;
    }
  }

  /**
   * Update inventory after sale
   */
  private async updateInventory(productId: string, quantityChange: number): Promise<void> {
    try {
      // Get current inventory
      const { data: inventory, error: fetchError } = await this.supabase
        .from('inventory')
        .select('quantity_on_hand')
        .eq('product_id', productId)
        .single();

      if (fetchError || !inventory) {
        console.warn(`Inventory not found for product ${productId}`);
        return;
      }

      // Update inventory
      const { error: updateError } = await this.supabase
        .from('inventory')
        .update({
          quantity_on_hand: inventory.quantity_on_hand + quantityChange,
          last_updated: new Date().toISOString()
        })
        .eq('product_id', productId);

      if (updateError) {
        console.error('Error updating inventory:', updateError);
      }
    } catch (error) {
      console.error('Error in updateInventory:', error);
    }
  }

  /**
   * Search products for POS
   */
  async searchProducts(query: string, limit: number = 10): Promise<any[]> {
    try {
      const { data, error } = await this.supabase
        .from('products')
        .select('id, name, barcode, selling_price, tax_rate, quantity_on_hand')
        .or(`name.ilike.%${query}%,barcode.ilike.%${query}%`)
        .limit(limit);

      if (error) {
        throw error;
      }

      return data || [];
    } catch (error) {
      console.error('Error searching products:', error);
      throw error;
    }
  }

  /**
   * Get recent transactions for quick reference
   */
  async getRecentTransactions(limit: number = 10): Promise<any[]> {
    try {
      const { data, error } = await this.supabase
        .from('invoices')
        .select('id, invoice_number, total_amount, created_at, customer:customers(name)')
        .eq('invoice_type', 'B2C')
        .order('created_at', { ascending: false })
        .limit(limit);

      if (error) {
        throw error;
      }

      return data || [];
    } catch (error) {
      console.error('Error fetching recent transactions:', error);
      throw error;
    }
  }

  /**
   * Create empty cart
   */
  createEmptyCart(): POSCart {
    return {
      items: [],
      subtotal: 0,
      totalDiscount: 0,
      totalTax: 0,
      grandTotal: 0
    };
  }
}

export const posInterfaceService = new POSInterfaceService();
