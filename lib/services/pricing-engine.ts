/**
 * Pricing Engine Service
 * 
 * Manages customer-specific pricing, price lists, and pricing rules.
 * Supports multiple pricing tiers: MRP, Retail, Wholesale, Distributor, Custom
 * 
 * Requirements: 1.1, 1.2, 1.3
 */

import { supabase } from '@/lib/supabase';
import { escapeOrValue } from '@/lib/utils/postgrest';

// =====================================================
// TYPES
// =====================================================

export interface PriceList {
  id: string;
  company_id: string;
  name: string;
  description?: string;
  effective_from: string;
  effective_to?: string;
  is_default: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProductPrice {
  id: string;
  company_id: string;
  product_id: string;
  price_list_id: string;
  price: number;
  min_quantity: number;
  max_quantity?: number;
  effective_from: string;
  effective_to?: string;
  created_at: string;
  updated_at: string;
}

export interface PricingTier {
  tier: 'MRP' | 'Retail' | 'Wholesale' | 'Distributor' | 'Custom';
  price: number;
  min_quantity: number;
  max_quantity?: number;
}

export interface PriceResult {
  product_id: string;
  customer_id?: string;
  price_list_id?: string;
  base_price: number;
  final_price: number;
  quantity: number;
  tier: string;
  discount_percent: number;
  discount_amount: number;
  effective_date: string;
}

export interface PricingRuleContext {
  company_id: string;
  customer_id?: string;
  product_id: string;
  quantity: number;
  date?: string;
}

// =====================================================
// PRICE LIST MANAGER
// =====================================================

export class PriceListManager {
  /**
   * Create a new price list
   */
  static async createPriceList(data: {
    company_id: string;
    name: string;
    description?: string;
    effective_from?: string;
    effective_to?: string;
    is_default?: boolean;
  }): Promise<PriceList> {
    const { data: priceList, error } = await supabase
      .from('price_lists')
      .insert({
        company_id: data.company_id,
        name: data.name,
        description: data.description,
        effective_from: data.effective_from || new Date().toISOString().split('T')[0],
        effective_to: data.effective_to,
        is_default: data.is_default || false,
        is_active: true,
      })
      .select()
      .single();

    if (error) throw error;
    return priceList;
  }

  /**
   * Get all price lists for a company
   */
  static async getPriceLists(companyId: string, activeOnly = true): Promise<PriceList[]> {
    let query = supabase
      .from('price_lists')
      .select('*')
      .eq('company_id', companyId)
      .order('name');

    if (activeOnly) {
      query = query.eq('is_active', true);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  /**
   * Get price list by ID
   */
  static async getPriceListById(priceListId: string): Promise<PriceList | null> {
    const { data, error } = await supabase
      .from('price_lists')
      .select('*')
      .eq('id', priceListId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }
    return data;
  }

  /**
   * Get default price list for a company
   */
  static async getDefaultPriceList(companyId: string): Promise<PriceList | null> {
    const { data, error } = await supabase
      .from('price_lists')
      .select('*')
      .eq('company_id', companyId)
      .eq('is_default', true)
      .eq('is_active', true)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }
    return data;
  }

  /**
   * Update price list
   */
  static async updatePriceList(
    priceListId: string,
    updates: Partial<PriceList>
  ): Promise<PriceList> {
    const { data, error } = await supabase
      .from('price_lists')
      .update(updates)
      .eq('id', priceListId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Deactivate price list
   */
  static async deactivatePriceList(priceListId: string): Promise<void> {
    const { error } = await supabase
      .from('price_lists')
      .update({ is_active: false })
      .eq('id', priceListId);

    if (error) throw error;
  }

  /**
   * Add product price to price list
   */
  static async addProductPrice(data: {
    company_id: string;
    product_id: string;
    price_list_id: string;
    price: number;
    min_quantity?: number;
    max_quantity?: number;
    effective_from?: string;
    effective_to?: string;
  }): Promise<ProductPrice> {
    const { data: productPrice, error } = await supabase
      .from('product_prices')
      .insert({
        company_id: data.company_id,
        product_id: data.product_id,
        price_list_id: data.price_list_id,
        price: data.price,
        min_quantity: data.min_quantity || 1,
        max_quantity: data.max_quantity,
        effective_from: data.effective_from || new Date().toISOString().split('T')[0],
        effective_to: data.effective_to,
      })
      .select()
      .single();

    if (error) throw error;
    return productPrice;
  }

  /**
   * Get product prices for a price list
   */
  static async getProductPrices(priceListId: string): Promise<ProductPrice[]> {
    const { data, error } = await supabase
      .from('product_prices')
      .select('*')
      .eq('price_list_id', priceListId)
      .order('min_quantity');

    if (error) throw error;
    return data || [];
  }

  /**
   * Update product price
   */
  static async updateProductPrice(
    productPriceId: string,
    updates: Partial<ProductPrice>
  ): Promise<ProductPrice> {
    const { data, error } = await supabase
      .from('product_prices')
      .update(updates)
      .eq('id', productPriceId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Delete product price
   */
  static async deleteProductPrice(productPriceId: string): Promise<void> {
    const { error } = await supabase
      .from('product_prices')
      .delete()
      .eq('id', productPriceId);

    if (error) throw error;
  }
}

// =====================================================
// PRICING RULE EVALUATOR
// =====================================================

export class PricingRuleEvaluator {
  /**
   * Get customer price for a product
   * Evaluates pricing rules based on customer, quantity, and date
   */
  static async getCustomerPrice(context: PricingRuleContext): Promise<PriceResult> {
    const { company_id, customer_id, product_id, quantity, date } = context;
    const effectiveDate = date || new Date().toISOString().split('T')[0];

    // Get product base price
    const { data: product, error: productError } = await supabase
      .from('erp_products')
      .select('selling_price, mrp')
      .eq('id', product_id)
      .single();

    if (productError) throw productError;

    const basePrice = product.selling_price || product.mrp || 0;

    // Get customer's price list
    let priceListId: string | null = null;
    if (customer_id) {
      const { data: customer } = await supabase
        .from('customers')
        .select('price_list_id')
        .eq('id', customer_id)
        .single();

      priceListId = customer?.price_list_id || null;
    }

    // If no customer price list, get default price list
    if (!priceListId) {
      const defaultPriceList = await PriceListManager.getDefaultPriceList(company_id);
      priceListId = defaultPriceList?.id || null;
    }

    // Get applicable product price from price list
    let finalPrice = basePrice;
    let tier = 'Base';

    if (priceListId) {
      const { data: productPrices } = await supabase
        .from('product_prices')
        .select('*')
        .eq('product_id', product_id)
        .eq('price_list_id', priceListId)
        .lte('min_quantity', quantity)
        .or(`max_quantity.is.null,max_quantity.gte.${escapeOrValue(quantity)}`)
        .lte('effective_from', effectiveDate)
        .or(`effective_to.is.null,effective_to.gte.${escapeOrValue(effectiveDate)}`)
        .order('min_quantity', { ascending: false })
        .limit(1);

      if (productPrices && productPrices.length > 0) {
        finalPrice = productPrices[0].price;
        tier = 'Custom';
      }
    }

    const discountAmount = basePrice - finalPrice;
    const discountPercent = basePrice > 0 ? (discountAmount / basePrice) * 100 : 0;

    return {
      product_id,
      customer_id,
      price_list_id: priceListId || undefined,
      base_price: basePrice,
      final_price: finalPrice,
      quantity,
      tier,
      discount_percent: discountPercent,
      discount_amount: discountAmount,
      effective_date: effectiveDate,
    };
  }

  /**
   * Get pricing tiers for a product
   * Returns all available pricing tiers (MRP, Retail, Wholesale, etc.)
   */
  static async getPricingTiers(
    companyId: string,
    productId: string
  ): Promise<PricingTier[]> {
    const tiers: PricingTier[] = [];

    // Get product MRP
    const { data: product } = await supabase
      .from('erp_products')
      .select('mrp, selling_price')
      .eq('id', productId)
      .single();

    if (product) {
      // Add MRP tier
      if (product.mrp) {
        tiers.push({
          tier: 'MRP',
          price: product.mrp,
          min_quantity: 1,
        });
      }

      // Add Retail tier (base selling price)
      if (product.selling_price) {
        tiers.push({
          tier: 'Retail',
          price: product.selling_price,
          min_quantity: 1,
        });
      }
    }

    // Get all price lists for the company
    const priceLists = await PriceListManager.getPriceLists(companyId);

    for (const priceList of priceLists) {
      const { data: productPrices } = await supabase
        .from('product_prices')
        .select('*')
        .eq('product_id', productId)
        .eq('price_list_id', priceList.id)
        .order('min_quantity');

      if (productPrices) {
        for (const pp of productPrices) {
          // Determine tier name based on price list name
          let tierName: PricingTier['tier'] = 'Custom';
          if (priceList.name.toLowerCase().includes('wholesale')) {
            tierName = 'Wholesale';
          } else if (priceList.name.toLowerCase().includes('distributor')) {
            tierName = 'Distributor';
          }

          tiers.push({
            tier: tierName,
            price: pp.price,
            min_quantity: pp.min_quantity,
            max_quantity: pp.max_quantity || undefined,
          });
        }
      }
    }

    return tiers;
  }

  /**
   * Validate pricing rules
   * Ensures pricing is consistent and follows business rules
   */
  static async validatePricing(
    companyId: string,
    productId: string
  ): Promise<{ valid: boolean; errors: string[] }> {
    const errors: string[] = [];

    // Get product
    const { data: product } = await supabase
      .from('erp_products')
      .select('mrp, selling_price, purchase_price')
      .eq('id', productId)
      .single();

    if (!product) {
      errors.push('Product not found');
      return { valid: false, errors };
    }

    // Check if selling price is less than purchase price
    if (product.purchase_price && product.selling_price < product.purchase_price) {
      errors.push('Selling price is less than purchase price (negative margin)');
    }

    // Check if selling price exceeds MRP
    if (product.mrp && product.selling_price > product.mrp) {
      errors.push('Selling price exceeds MRP');
    }

    // Get all product prices
    const { data: productPrices } = await supabase
      .from('product_prices')
      .select('*, price_lists(name)')
      .eq('product_id', productId)
      .eq('company_id', companyId);

    if (productPrices) {
      for (const pp of productPrices) {
        // Check if price is less than purchase price
        if (product.purchase_price && pp.price < product.purchase_price) {
          errors.push(
            `Price in "${(pp as any).price_lists?.name}" is less than purchase price`
          );
        }

        // Check if price exceeds MRP
        if (product.mrp && pp.price > product.mrp) {
          errors.push(`Price in "${(pp as any).price_lists?.name}" exceeds MRP`);
        }
      }
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}

// =====================================================
// PRICING ENGINE (Main Interface)
// =====================================================

export class PricingEngine {
  /**
   * Get price for a customer and product
   */
  static async getPrice(
    companyId: string,
    productId: string,
    quantity: number,
    customerId?: string
  ): Promise<PriceResult> {
    return PricingRuleEvaluator.getCustomerPrice({
      company_id: companyId,
      customer_id: customerId,
      product_id: productId,
      quantity,
    });
  }

  /**
   * Get prices for multiple products
   */
  static async getPrices(
    companyId: string,
    items: Array<{ product_id: string; quantity: number }>,
    customerId?: string
  ): Promise<PriceResult[]> {
    const results: PriceResult[] = [];

    for (const item of items) {
      const price = await this.getPrice(
        companyId,
        item.product_id,
        item.quantity,
        customerId
      );
      results.push(price);
    }

    return results;
  }

  /**
   * Get all pricing tiers for a product
   */
  static async getTiers(companyId: string, productId: string): Promise<PricingTier[]> {
    return PricingRuleEvaluator.getPricingTiers(companyId, productId);
  }

  /**
   * Validate pricing for a product
   */
  static async validate(
    companyId: string,
    productId: string
  ): Promise<{ valid: boolean; errors: string[] }> {
    return PricingRuleEvaluator.validatePricing(companyId, productId);
  }
}

export default PricingEngine;
