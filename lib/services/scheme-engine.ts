// @ts-nocheck
/**
 * Scheme Engine Service
 * 
 * Manages promotional schemes, discounts, and scheme calculations.
 * Supports: flat_discount, percentage, buy_x_get_y, volume_slab
 * 
 * Requirements: 1.4, 1.5, 1.6, 1.7, 1.8
 */

import { supabase } from '@/lib/supabase';

// =====================================================
// TYPES
// =====================================================

export type SchemeType = 'flat_discount' | 'percentage' | 'buy_x_get_y' | 'volume_slab' | 'value_slab';

export interface Scheme {
  id: string;
  company_id: string;
  code: string;
  name: string;
  description?: string;
  scheme_type: SchemeType;
  start_date: string;
  end_date: string;
  is_active: boolean;
  priority: number;
  can_stack: boolean;
  rules: SchemeRules;
  applicable_products?: string[];
  applicable_customers?: string[];
  applicable_customer_types?: string[];
  budget_limit?: number;
  budget_used: number;
  created_at: string;
  updated_at: string;
}

export interface SchemeRules {
  // Flat discount
  flat_amount?: number;
  
  // Percentage discount
  percentage?: number;
  max_discount_amount?: number;
  
  // Buy X Get Y
  buy_quantity?: number;
  get_quantity?: number;
  get_product_id?: string;
  
  // Volume slabs
  volume_slabs?: Array<{
    min_quantity: number;
    max_quantity?: number;
    discount_percentage?: number;
    discount_amount?: number;
  }>;
  
  // Value slabs
  value_slabs?: Array<{
    min_value: number;
    max_value?: number;
    discount_percentage?: number;
    discount_amount?: number;
  }>;
  
  // Additional conditions
  min_purchase_quantity?: number;
  min_purchase_value?: number;
  max_uses_per_customer?: number;
  max_total_uses?: number;
}

export interface SchemeUtilization {
  id: string;
  company_id: string;
  scheme_id: string;
  invoice_id?: string;
  sales_order_id?: string;
  customer_id: string;
  discount_amount: number;
  quantity_sold?: number;
  revenue_impact?: number;
  margin_impact?: number;
  applied_at: string;
}

export interface LineItem {
  product_id: string;
  quantity: number;
  unit_price: number;
  total_amount: number;
}

export interface SchemeResult {
  scheme_id: string;
  scheme_code: string;
  scheme_name: string;
  scheme_type: SchemeType;
  discount_amount: number;
  discount_percentage: number;
  applicable_items: string[];
  free_items?: Array<{
    product_id: string;
    quantity: number;
  }>;
  message: string;
}

export interface SchemeApplicationContext {
  company_id: string;
  customer_id?: string;
  customer_type?: string;
  line_items: LineItem[];
  date?: string;
  invoice_id?: string;
  sales_order_id?: string;
}

// =====================================================
// SCHEME MANAGER
// =====================================================

export class SchemeManager {
  /**
   * Create a new scheme
   */
  static async createScheme(data: {
    company_id: string;
    code: string;
    name: string;
    description?: string;
    scheme_type: SchemeType;
    start_date: string;
    end_date: string;
    priority?: number;
    can_stack?: boolean;
    rules: SchemeRules;
    applicable_products?: string[];
    applicable_customers?: string[];
    applicable_customer_types?: string[];
    budget_limit?: number;
  }): Promise<Scheme> {
    // Validate dates
    if (new Date(data.end_date) < new Date(data.start_date)) {
      throw new Error('End date must be after start date');
    }

    const { data: scheme, error } = await supabase
      .from('schemes')
      .insert({
        company_id: data.company_id,
        code: data.code,
        name: data.name,
        description: data.description,
        scheme_type: data.scheme_type,
        start_date: data.start_date,
        end_date: data.end_date,
        is_active: true,
        priority: data.priority || 1,
        can_stack: data.can_stack || false,
        rules: data.rules,
        applicable_products: data.applicable_products || [],
        applicable_customers: data.applicable_customers || [],
        applicable_customer_types: data.applicable_customer_types || [],
        budget_limit: data.budget_limit,
        budget_used: 0,
      })
      .select()
      .single();

    if (error) throw error;
    return scheme;
  }

  /**
   * Get all schemes for a company
   */
  static async getSchemes(
    companyId: string,
    options: {
      activeOnly?: boolean;
      currentDate?: string;
    } = {}
  ): Promise<Scheme[]> {
    const { activeOnly = true, currentDate } = options;
    const date = currentDate || new Date().toISOString().split('T')[0];

    let query = supabase
      .from('schemes')
      .select('*')
      .eq('company_id', companyId)
      .order('priority', { ascending: false });

    if (activeOnly) {
      query = query
        .eq('is_active', true)
        .lte('start_date', date)
        .gte('end_date', date);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  /**
   * Get scheme by ID
   */
  static async getSchemeById(schemeId: string): Promise<Scheme | null> {
    const { data, error } = await supabase
      .from('schemes')
      .select('*')
      .eq('id', schemeId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }
    return data;
  }

  /**
   * Update scheme
   */
  static async updateScheme(
    schemeId: string,
    updates: Partial<Scheme>
  ): Promise<Scheme> {
    const { data, error } = await supabase
      .from('schemes')
      .update(updates)
      .eq('id', schemeId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Deactivate scheme
   */
  static async deactivateScheme(schemeId: string): Promise<void> {
    const { error } = await supabase
      .from('schemes')
      .update({ is_active: false })
      .eq('id', schemeId);

    if (error) throw error;
  }

  /**
   * Get schemes expiring soon (within days)
   */
  static async getExpiringSoon(companyId: string, days = 7): Promise<Scheme[]> {
    const today = new Date();
    const futureDate = new Date();
    futureDate.setDate(today.getDate() + days);

    const { data, error } = await supabase
      .from('schemes')
      .select('*')
      .eq('company_id', companyId)
      .eq('is_active', true)
      .gte('end_date', today.toISOString().split('T')[0])
      .lte('end_date', futureDate.toISOString().split('T')[0])
      .order('end_date');

    if (error) throw error;
    return data || [];
  }

  /**
   * Record scheme utilization
   */
  static async recordUtilization(data: {
    company_id: string;
    scheme_id: string;
    customer_id: string;
    discount_amount: number;
    invoice_id?: string;
    sales_order_id?: string;
    quantity_sold?: number;
    revenue_impact?: number;
    margin_impact?: number;
  }): Promise<SchemeUtilization> {
    const { data: utilization, error } = await supabase
      .from('scheme_utilization')
      .insert(data)
      .select()
      .single();

    if (error) throw error;
    return utilization;
  }

  /**
   * Get scheme utilization for a customer
   */
  static async getCustomerUtilization(
    schemeId: string,
    customerId: string
  ): Promise<SchemeUtilization[]> {
    const { data, error } = await supabase
      .from('scheme_utilization')
      .select('*')
      .eq('scheme_id', schemeId)
      .eq('customer_id', customerId)
      .order('applied_at', { ascending: false });

    if (error) throw error;
    return data || [];
  }

  /**
   * Get scheme performance metrics
   */
  static async getSchemePerformance(schemeId: string): Promise<{
    total_discount: number;
    total_revenue: number;
    total_transactions: number;
    unique_customers: number;
    budget_utilization: number;
  }> {
    const { data, error } = await supabase
      .from('scheme_utilization')
      .select('discount_amount, revenue_impact, customer_id')
      .eq('scheme_id', schemeId);

    if (error) throw error;

    const scheme = await this.getSchemeById(schemeId);
    if (!scheme) throw new Error('Scheme not found');

    const totalDiscount = data?.reduce((sum, u) => sum + u.discount_amount, 0) || 0;
    const totalRevenue = data?.reduce((sum, u) => sum + (u.revenue_impact || 0), 0) || 0;
    const uniqueCustomers = new Set(data?.map(u => u.customer_id)).size;
    const budgetUtilization = scheme.budget_limit
      ? (scheme.budget_used / scheme.budget_limit) * 100
      : 0;

    return {
      total_discount: totalDiscount,
      total_revenue: totalRevenue,
      total_transactions: data?.length || 0,
      unique_customers: uniqueCustomers,
      budget_utilization: budgetUtilization,
    };
  }
}

// =====================================================
// SCHEME ENGINE (Calculation Logic)
// =====================================================

export class SchemeEngine {
  /**
   * Apply schemes to line items
   */
  static async applySchemes(context: SchemeApplicationContext): Promise<SchemeResult[]> {
    const { company_id, customer_id, customer_type, line_items, date } = context;
    const effectiveDate = date || new Date().toISOString().split('T')[0];

    // Get applicable schemes
    const schemes = await SchemeManager.getSchemes(company_id, {
      activeOnly: true,
      currentDate: effectiveDate,
    });

    // Filter schemes applicable to this customer/products
    const applicableSchemes = schemes.filter(scheme => {
      // Check customer applicability
      if (scheme.applicable_customers && scheme.applicable_customers.length > 0) {
        if (!customer_id || !scheme.applicable_customers.includes(customer_id)) {
          return false;
        }
      }

      // Check customer type applicability
      if (scheme.applicable_customer_types && scheme.applicable_customer_types.length > 0) {
        if (!customer_type || !scheme.applicable_customer_types.includes(customer_type)) {
          return false;
        }
      }

      // Check product applicability
      if (scheme.applicable_products && scheme.applicable_products.length > 0) {
        const hasApplicableProduct = line_items.some(item =>
          scheme.applicable_products!.includes(item.product_id)
        );
        if (!hasApplicableProduct) {
          return false;
        }
      }

      // Check budget limit
      if (scheme.budget_limit && scheme.budget_used >= scheme.budget_limit) {
        return false;
      }

      return true;
    });

    // Sort by priority
    applicableSchemes.sort((a, b) => b.priority - a.priority);

    // Apply schemes
    const results: SchemeResult[] = [];
    let appliedSchemes: string[] = [];

    for (const scheme of applicableSchemes) {
      // Check if stacking is allowed
      if (!scheme.can_stack && appliedSchemes.length > 0) {
        continue;
      }

      const result = await this.calculateSchemeDiscount(scheme, line_items);
      if (result && result.discount_amount > 0) {
        results.push(result);
        appliedSchemes.push(scheme.id);
      }
    }

    return results;
  }

  /**
   * Calculate discount for a specific scheme
   */
  private static async calculateSchemeDiscount(
    scheme: Scheme,
    lineItems: LineItem[]
  ): Promise<SchemeResult | null> {
    const applicableItems = lineItems.filter(item => {
      if (!scheme.applicable_products || scheme.applicable_products.length === 0) {
        return true;
      }
      return scheme.applicable_products.includes(item.product_id);
    });

    if (applicableItems.length === 0) {
      return null;
    }

    const totalQuantity = applicableItems.reduce((sum, item) => sum + item.quantity, 0);
    const totalValue = applicableItems.reduce((sum, item) => sum + item.total_amount, 0);

    let discountAmount = 0;
    let discountPercentage = 0;
    let message = '';
    let freeItems: Array<{ product_id: string; quantity: number }> | undefined;

    switch (scheme.scheme_type) {
      case 'flat_discount':
        discountAmount = scheme.rules.flat_amount || 0;
        discountPercentage = totalValue > 0 ? (discountAmount / totalValue) * 100 : 0;
        message = `Flat discount of ₹${discountAmount}`;
        break;

      case 'percentage':
        discountPercentage = scheme.rules.percentage || 0;
        discountAmount = (totalValue * discountPercentage) / 100;
        if (scheme.rules.max_discount_amount) {
          discountAmount = Math.min(discountAmount, scheme.rules.max_discount_amount);
        }
        message = `${discountPercentage}% discount`;
        break;

      case 'buy_x_get_y':
        const buyQty = scheme.rules.buy_quantity || 0;
        const getQty = scheme.rules.get_quantity || 0;
        const sets = Math.floor(totalQuantity / buyQty);
        if (sets > 0) {
          freeItems = [{
            product_id: scheme.rules.get_product_id || applicableItems[0].product_id,
            quantity: sets * getQty,
          }];
          message = `Buy ${buyQty} Get ${getQty} Free`;
        }
        break;

      case 'volume_slab':
        if (scheme.rules.volume_slabs) {
          const slab = scheme.rules.volume_slabs.find(
            s => totalQuantity >= s.min_quantity &&
              (!s.max_quantity || totalQuantity <= s.max_quantity)
          );
          if (slab) {
            if (slab.discount_percentage) {
              discountPercentage = slab.discount_percentage;
              discountAmount = (totalValue * discountPercentage) / 100;
            } else if (slab.discount_amount) {
              discountAmount = slab.discount_amount;
              discountPercentage = totalValue > 0 ? (discountAmount / totalValue) * 100 : 0;
            }
            message = `Volume discount for ${totalQuantity} units`;
          }
        }
        break;

      case 'value_slab':
        if (scheme.rules.value_slabs) {
          const slab = scheme.rules.value_slabs.find(
            s => totalValue >= s.min_value &&
              (!s.max_value || totalValue <= s.max_value)
          );
          if (slab) {
            if (slab.discount_percentage) {
              discountPercentage = slab.discount_percentage;
              discountAmount = (totalValue * discountPercentage) / 100;
            } else if (slab.discount_amount) {
              discountAmount = slab.discount_amount;
              discountPercentage = totalValue > 0 ? (discountAmount / totalValue) * 100 : 0;
            }
            message = `Value discount for ₹${totalValue}`;
          }
        }
        break;
    }

    if (discountAmount === 0 && !freeItems) {
      return null;
    }

    return {
      scheme_id: scheme.id,
      scheme_code: scheme.code,
      scheme_name: scheme.name,
      scheme_type: scheme.scheme_type,
      discount_amount: discountAmount,
      discount_percentage: discountPercentage,
      applicable_items: applicableItems.map(item => item.product_id),
      free_items: freeItems,
      message,
    };
  }

  /**
   * Validate scheme application
   */
  static async validateScheme(
    scheme: Scheme,
    lineItems: LineItem[]
  ): Promise<{ valid: boolean; errors: string[] }> {
    const errors: string[] = [];

    // Check minimum purchase quantity
    if (scheme.rules.min_purchase_quantity) {
      const totalQty = lineItems.reduce((sum, item) => sum + item.quantity, 0);
      if (totalQty < scheme.rules.min_purchase_quantity) {
        errors.push(
          `Minimum purchase quantity of ${scheme.rules.min_purchase_quantity} not met`
        );
      }
    }

    // Check minimum purchase value
    if (scheme.rules.min_purchase_value) {
      const totalValue = lineItems.reduce((sum, item) => sum + item.total_amount, 0);
      if (totalValue < scheme.rules.min_purchase_value) {
        errors.push(
          `Minimum purchase value of ₹${scheme.rules.min_purchase_value} not met`
        );
      }
    }

    // Check budget limit
    if (scheme.budget_limit && scheme.budget_used >= scheme.budget_limit) {
      errors.push('Scheme budget limit exceeded');
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }
}

export default SchemeEngine;
