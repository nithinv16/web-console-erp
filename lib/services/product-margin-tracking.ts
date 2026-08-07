// @ts-nocheck
/**
 * Product Margin Tracking Service
 * Show purchase price, selling price, and profit percentage
 * 
 * Requirements: 8.6
 */

import { createClient } from '@/lib/supabase';

export interface ProductMargin {
  productId: string;
  productName: string;
  purchasePrice: number;
  sellingPrice: number;
  marginAmount: number;
  marginPercentage: number;
  quantitySold: number;
  totalRevenue: number;
  totalProfit: number;
}

export class ProductMarginTrackingService {
  private supabase = createClient();

  /**
   * Get product margin
   */
  async getProductMargin(productId: string): Promise<ProductMargin | null> {
    try {
      const { data: product, error } = await this.supabase
        .from('products')
        .select('id, name, purchase_price, selling_price')
        .eq('id', productId)
        .single();

      if (error || !product) {
        return null;
      }

      const purchasePrice = product.purchase_price || 0;
      const sellingPrice = product.selling_price || 0;
      const marginAmount = sellingPrice - purchasePrice;
      const marginPercentage = purchasePrice > 0 ? (marginAmount / purchasePrice) * 100 : 0;

      // Get sales data
      const { data: salesData } = await this.supabase
        .from('invoice_line_items')
        .select('quantity, amount')
        .eq('product_id', productId);

      let quantitySold = 0;
      let totalRevenue = 0;

      (salesData || []).forEach(item => {
        quantitySold += item.quantity;
        totalRevenue += item.amount;
      });

      const totalProfit = quantitySold * marginAmount;

      return {
        productId: product.id,
        productName: product.name,
        purchasePrice,
        sellingPrice,
        marginAmount,
        marginPercentage,
        quantitySold,
        totalRevenue,
        totalProfit
      };
    } catch (error) {
      console.error('Error getting product margin:', error);
      return null;
    }
  }

  /**
   * Get all products with margins
   */
  async getAllProductMargins(limit: number = 100): Promise<ProductMargin[]> {
    try {
      const { data: products, error } = await this.supabase
        .from('products')
        .select('id')
        .limit(limit);

      if (error || !products) {
        return [];
      }

      const margins: ProductMargin[] = [];
      for (const product of products) {
        const margin = await this.getProductMargin(product.id);
        if (margin) {
          margins.push(margin);
        }
      }

      return margins.sort((a, b) => b.marginPercentage - a.marginPercentage);
    } catch (error) {
      console.error('Error getting all product margins:', error);
      return [];
    }
  }

  /**
   * Get low margin products
   */
  async getLowMarginProducts(threshold: number = 10): Promise<ProductMargin[]> {
    const allMargins = await this.getAllProductMargins();
    return allMargins.filter(m => m.marginPercentage < threshold && m.marginPercentage >= 0);
  }

  /**
   * Get negative margin products
   */
  async getNegativeMarginProducts(): Promise<ProductMargin[]> {
    const allMargins = await this.getAllProductMargins();
    return allMargins.filter(m => m.marginPercentage < 0);
  }
}

export const productMarginTrackingService = new ProductMarginTrackingService();
