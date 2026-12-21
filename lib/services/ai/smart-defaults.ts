// @ts-nocheck
/**
 * Smart Defaults and Auto-Fill Service
 * 
 * Provides intelligent suggestions and auto-fill capabilities based on user behavior patterns.
 * Implements fuzzy matching, learning from user actions, and context-aware suggestions.
 * 
 * Requirements: 20.1, 20.2, 20.3, 20.4, 20.5, 20.6
 */

import { createClient } from '@/lib/supabase';
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface SmartSuggestion {
  field: string;
  value: any;
  confidence: number; // 0-1
  reasoning: string;
}

export interface FrequentPattern {
  userId: string;
  context: string;
  field: string;
  value: any;
  frequency: number;
  lastUsed: Date;
}

export interface CustomerSuggestion {
  id: string;
  name: string;
  phone: string;
  email?: string;
  gstin?: string;
  matchScore: number;
  matchReason: string;
}

export interface ProductSuggestion {
  id: string;
  name: string;
  sku: string;
  price: number;
  stock: number;
  matchScore: number;
  matchReason: string;
  frequencyScore?: number;
}

export interface TransactionSuggestion {
  customerId: string;
  products: Array<{
    productId: string;
    quantity: number;
    price: number;
  }>;
  paymentTerms: number;
  discount: number;
  notes?: string;
  confidence: number;
}

export interface PaymentTermsSuggestion {
  days: number;
  discount?: number;
  reasoning: string;
}

export interface AutoFillData {
  customer?: Partial<Customer>;
  products?: Array<Partial<Product>>;
  paymentTerms?: number;
  discount?: number;
  gstRate?: number;
  shippingMethod?: string;
  notes?: string;
}

interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  gstin?: string;
  customer_type?: string;
  payment_terms?: number;
  credit_limit?: number;
}

interface Product {
  id: string;
  name: string;
  sku: string;
  hsn_code?: string;
  price: number;
  stock_available: number;
  category?: string;
}

interface Transaction {
  id: string;
  customer_id: string;
  products: any[];
  total_amount: number;
  payment_terms: number;
  discount: number;
  created_at: Date;
}

// ============================================================================
// Smart Defaults Service
// ============================================================================

export class SmartDefaultsService {
  private supabase = createClient();
  private patternCache: Map<string, FrequentPattern[]> = new Map();
  private cacheExpiry = 5 * 60 * 1000; // 5 minutes
  private lastCacheUpdate: Map<string, number> = new Map();

  // ==========================================================================
  // Customer Suggestions with Fuzzy Matching
  // ==========================================================================

  /**
   * Suggest customers based on partial name or phone number
   * Implements fuzzy matching to handle typos and partial inputs
   * Requirements: 20.1, 20.3
   */
  async suggestCustomer(input: string, limit: number = 5): Promise<CustomerSuggestion[]> {
    if (!input || input.length < 2) {
      return [];
    }

    try {
      // Fetch customers from profiles table (retailers) - this is the actual customer data
      // The 'customers' table with company_id doesn't exist in the current schema
      const safeInput = sanitizePostgRestFilterValue(input);
      const { data: customers, error } = await this.supabase
        .from('profiles')
        .select('id, phone_number, email, business_name, business_details, role, created_at')
        .eq('role', 'retailer')
        .or(`business_name.ilike.%${safeInput}%,phone_number.ilike.%${safeInput}%,email.ilike.%${safeInput}%`)
        .limit(20);

      if (error) throw error;
      if (!customers || customers.length === 0) return [];

      // Calculate match scores using fuzzy matching
      const suggestions = customers.map(customer => {
        // Map profile fields to customer-like structure
        const customerData = {
          id: customer.id,
          name: customer.business_name || customer.business_details?.shopName || customer.business_details?.ownerName || 'Unknown',
          phone: customer.phone_number,
          email: customer.email,
          gstin: customer.business_details?.gstin,
          customer_type: customer.role,
          created_at: customer.created_at
        };

        const matchScore = this.calculateFuzzyMatchScore(input, customerData);
        const matchReason = this.getMatchReason(input, customerData);

        return {
          id: customerData.id,
          name: customerData.name,
          phone: customerData.phone,
          email: customerData.email,
          gstin: customerData.gstin,
          matchScore,
          matchReason
        };
      });

      // Sort by match score and recency
      suggestions.sort((a, b) => b.matchScore - a.matchScore);

      return suggestions.slice(0, limit);
    } catch (error) {
      console.error('Error suggesting customers:', error);
      return [];
    }
  }

  /**
   * Calculate fuzzy match score between input and customer data
   */
  private calculateFuzzyMatchScore(input: string, customer: any): number {
    const inputLower = input.toLowerCase().trim();
    let score = 0;

    // Exact match gets highest score
    if (customer.name?.toLowerCase() === inputLower) return 1.0;
    if (customer.phone?.includes(input)) return 0.95;
    if (customer.email?.toLowerCase() === inputLower) return 0.9;

    // Starts with match
    if (customer.name?.toLowerCase().startsWith(inputLower)) score += 0.8;
    if (customer.phone?.startsWith(input)) score += 0.85;

    // Contains match
    if (customer.name?.toLowerCase().includes(inputLower)) score += 0.6;
    if (customer.phone?.includes(input)) score += 0.7;
    if (customer.email?.toLowerCase().includes(inputLower)) score += 0.5;

    // Levenshtein distance for typo tolerance
    const nameDistance = this.levenshteinDistance(inputLower, customer.name?.toLowerCase() || '');
    if (nameDistance <= 2) score += 0.4;
    if (nameDistance <= 1) score += 0.6;

    return Math.min(score, 1.0);
  }

  /**
   * Get human-readable match reason
   */
  private getMatchReason(input: string, customer: any): string {
    const inputLower = input.toLowerCase().trim();

    if (customer.name?.toLowerCase() === inputLower) return 'Exact name match';
    if (customer.phone?.includes(input)) return 'Phone number match';
    if (customer.name?.toLowerCase().startsWith(inputLower)) return 'Name starts with';
    if (customer.name?.toLowerCase().includes(inputLower)) return 'Name contains';
    return 'Partial match';
  }

  /**
   * Calculate Levenshtein distance for fuzzy matching
   */
  private levenshteinDistance(str1: string, str2: string): number {
    const matrix: number[][] = [];

    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }

    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }

    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            matrix[i][j - 1] + 1,
            matrix[i - 1][j] + 1
          );
        }
      }
    }

    return matrix[str2.length][str1.length];
  }

  // ==========================================================================
  // Product Suggestions
  // ==========================================================================

  /**
   * Suggest products based on customer history and frequently bought together
   * Requirements: 20.2, 20.4
   */
  async suggestProducts(
    customerId: string,
    context: 'invoice' | 'quotation' | 'general' = 'general',
    limit: number = 10
  ): Promise<ProductSuggestion[]> {
    try {
      // Get customer's purchase history
      const purchaseHistory = await this.getCustomerPurchaseHistory(customerId);

      // Get frequently bought together products
      const frequentProducts = await this.getFrequentlyBoughtTogether(customerId);

      // Get all products
      const { data: allProducts, error } = await this.supabase
        .from('products')
        // `sku` does not exist on `products`, so this select failed with 42703.
        // stock_available replaces the always-NULL stock_quantity.
        .select('id, name, hsn_code, price, stock_available, category')
        .gt('stock_available', 0)
        .limit(50);

      if (error) throw error;
      if (!allProducts) return [];

      // Calculate match scores
      const suggestions = allProducts.map(product => {
        const frequencyScore = this.calculateProductFrequencyScore(
          product.id,
          purchaseHistory,
          frequentProducts
        );

        return {
          id: product.id,
          name: product.name,
          sku: product.sku,
          price: product.price,
          stock: product.stock_available,
          matchScore: frequencyScore,
          matchReason: this.getProductMatchReason(product.id, purchaseHistory, frequentProducts),
          frequencyScore
        };
      });

      // Sort by match score
      suggestions.sort((a, b) => b.matchScore - a.matchScore);

      return suggestions.slice(0, limit);
    } catch (error) {
      console.error('Error suggesting products:', error);
      return [];
    }
  }

  /**
   * Get customer's purchase history
   */
  private async getCustomerPurchaseHistory(customerId: string): Promise<any[]> {
    try {
      const { data, error } = await this.supabase
        .from('sales_orders')
        .select('id, order_items(product_id, quantity)')
        .eq('customer_id', customerId)
        .order('created_at', { ascending: false })
        .limit(10);

      if (error) throw error;
      return data || [];
    } catch (error) {
      console.error('Error fetching purchase history:', error);
      return [];
    }
  }

  /**
   * Get frequently bought together products
   */
  private async getFrequentlyBoughtTogether(customerId: string): Promise<Map<string, number>> {
    const frequencyMap = new Map<string, number>();

    try {
      const history = await this.getCustomerPurchaseHistory(customerId);

      history.forEach(order => {
        if (order.order_items) {
          order.order_items.forEach((item: any) => {
            const count = frequencyMap.get(item.product_id) || 0;
            frequencyMap.set(item.product_id, count + 1);
          });
        }
      });
    } catch (error) {
      console.error('Error calculating frequently bought together:', error);
    }

    return frequencyMap;
  }

  /**
   * Calculate product frequency score
   */
  private calculateProductFrequencyScore(
    productId: string,
    purchaseHistory: any[],
    frequentProducts: Map<string, number>
  ): number {
    const frequency = frequentProducts.get(productId) || 0;
    const maxFrequency = Math.max(...Array.from(frequentProducts.values()), 1);

    return frequency / maxFrequency;
  }

  /**
   * Get product match reason
   */
  private getProductMatchReason(
    productId: string,
    purchaseHistory: any[],
    frequentProducts: Map<string, number>
  ): string {
    const frequency = frequentProducts.get(productId) || 0;

    if (frequency >= 5) return 'Frequently purchased';
    if (frequency >= 3) return 'Often purchased';
    if (frequency >= 1) return 'Previously purchased';
    return 'Available in stock';
  }

  // ==========================================================================
  // Transaction Auto-Fill
  // ==========================================================================

  /**
   * Auto-fill transaction data based on customer history
   * Requirements: 20.5, 20.6
   */
  async autoFillTransaction(customerId: string): Promise<AutoFillData> {
    try {
      // Get customer details
      const { data: customer, error: customerError } = await this.supabase
        .from('customers')
        .select('*')
        .eq('id', customerId)
        .single();

      if (customerError) throw customerError;

      // Get last 10 transactions
      const { data: recentTransactions, error: transError } = await this.supabase
        .from('sales_orders')
        .select('*, order_items(*)')
        .eq('customer_id', customerId)
        .order('created_at', { ascending: false })
        .limit(10);

      if (transError) throw transError;

      // Calculate auto-fill data
      const autoFillData: AutoFillData = {
        customer: {
          name: customer.name,
          phone: customer.phone,
          email: customer.email,
          gstin: customer.gstin
        },
        paymentTerms: customer.payment_terms || this.suggestPaymentTermsFromHistory(recentTransactions),
        discount: this.calculateAverageDiscount(recentTransactions),
        shippingMethod: this.suggestShippingMethod(customer)
      };

      // Get frequently purchased products
      const products = await this.suggestProducts(customerId, 'invoice', 5);
      autoFillData.products = products.map(p => ({
        id: p.id,
        name: p.name,
        sku: p.sku,
        price: p.price
      }));

      return autoFillData;
    } catch (error) {
      console.error('Error auto-filling transaction:', error);
      return {};
    }
  }

  /**
   * Suggest payment terms from transaction history
   */
  private suggestPaymentTermsFromHistory(transactions: any[]): number {
    if (!transactions || transactions.length === 0) return 0;

    const terms = transactions
      .map(t => t.payment_terms || 0)
      .filter(t => t > 0);

    if (terms.length === 0) return 0;

    // Return most common payment terms
    const termCounts = new Map<number, number>();
    terms.forEach(term => {
      termCounts.set(term, (termCounts.get(term) || 0) + 1);
    });

    let maxCount = 0;
    let mostCommonTerm = 0;
    termCounts.forEach((count, term) => {
      if (count > maxCount) {
        maxCount = count;
        mostCommonTerm = term;
      }
    });

    return mostCommonTerm;
  }

  /**
   * Calculate average discount from transaction history
   */
  private calculateAverageDiscount(transactions: any[]): number {
    if (!transactions || transactions.length === 0) return 0;

    const discounts = transactions
      .map(t => t.discount || 0)
      .filter(d => d > 0);

    if (discounts.length === 0) return 0;

    const sum = discounts.reduce((acc, d) => acc + d, 0);
    return Math.round((sum / discounts.length) * 100) / 100;
  }

  /**
   * Suggest shipping method based on customer location
   */
  private suggestShippingMethod(customer: any): string {
    // Simple logic - can be enhanced with distance calculation
    if (customer.city && customer.city.toLowerCase().includes('local')) {
      return 'own_vehicle';
    }
    return 'courier';
  }

  // ==========================================================================
  // GST Rate Auto-Fill
  // ==========================================================================

  /**
   * Auto-fill GST rate based on HSN code
   * Requirements: 20.6
   */
  async autoFillGSTRate(hsnCode: string): Promise<number> {
    // GST rate mapping based on HSN codes
    const gstRates: Record<string, number> = {
      '0401': 0,    // Milk
      '1001': 0,    // Wheat
      '1006': 0,    // Rice
      '0713': 0,    // Pulses
      '2106': 18,   // Food preparations
      '8517': 18,   // Telephones
      '8528': 28,   // Television
      '8703': 28,   // Motor cars
      '2203': 28,   // Beer
      '2402': 28,   // Cigarettes
      '6403': 5,    // Footwear
      '6109': 5,    // T-shirts
      '3004': 12,   // Medicines
      '4901': 12,   // Books
      '8471': 18,   // Computers
      '9403': 18,   // Furniture
    };

    // Try exact match first
    if (gstRates[hsnCode]) {
      return gstRates[hsnCode];
    }

    // Try first 4 digits
    const hsnPrefix = hsnCode.substring(0, 4);
    if (gstRates[hsnPrefix]) {
      return gstRates[hsnPrefix];
    }

    // Try first 2 digits for chapter-level rate
    const hsnChapter = hsnCode.substring(0, 2);
    const chapterRates: Record<string, number> = {
      '01': 0,  // Live animals
      '02': 0,  // Meat
      '03': 0,  // Fish
      '04': 0,  // Dairy
      '07': 0,  // Vegetables
      '08': 0,  // Fruits
      '10': 0,  // Cereals
      '84': 18, // Machinery
      '85': 18, // Electrical equipment
      '87': 28, // Vehicles
      '94': 18, // Furniture
    };

    if (chapterRates[hsnChapter]) {
      return chapterRates[hsnChapter];
    }

    // Default rate
    return 18;
  }

  // ==========================================================================
  // User Behavior Learning
  // ==========================================================================

  /**
   * Learn from user behavior and remember frequent values
   * Requirements: 20.1, 20.2
   */
  async rememberFrequentValue(
    userId: string,
    context: string,
    field: string,
    value: any
  ): Promise<void> {
    try {
      // Check if pattern exists
      const { data: existing, error: fetchError } = await this.supabase
        .from('user_behavior_patterns')
        .select('*')
        .eq('user_id', userId)
        .eq('context', context)
        .eq('field', field)
        .eq('value', JSON.stringify(value))
        .single();

      if (existing) {
        // Update frequency
        const { error: updateError } = await this.supabase
          .from('user_behavior_patterns')
          .update({
            frequency: existing.frequency + 1,
            last_used: new Date().toISOString()
          })
          .eq('id', existing.id);

        if (updateError) throw updateError;
      } else {
        // Insert new pattern
        const { error: insertError } = await this.supabase
          .from('user_behavior_patterns')
          .insert({
            user_id: userId,
            context,
            field,
            value: JSON.stringify(value),
            frequency: 1,
            last_used: new Date().toISOString()
          });

        if (insertError) throw insertError;
      }

      // Clear cache for this user
      this.patternCache.delete(userId);
    } catch (error) {
      console.error('Error remembering frequent value:', error);
    }
  }

  /**
   * Get frequent values for a specific context and field
   */
  async getFrequentValues(
    userId: string,
    context: string,
    field: string,
    limit: number = 5
  ): Promise<any[]> {
    try {
      // Check cache
      const cacheKey = `${userId}-${context}-${field}`;
      const lastUpdate = this.lastCacheUpdate.get(cacheKey) || 0;
      const now = Date.now();

      if (now - lastUpdate < this.cacheExpiry && this.patternCache.has(cacheKey)) {
        const cached = this.patternCache.get(cacheKey) || [];
        return cached.map(p => JSON.parse(p.value as string));
      }

      // Fetch from database
      const { data, error } = await this.supabase
        .from('user_behavior_patterns')
        .select('*')
        .eq('user_id', userId)
        .eq('context', context)
        .eq('field', field)
        .order('frequency', { ascending: false })
        .order('last_used', { ascending: false })
        .limit(limit);

      if (error) throw error;

      // Update cache
      if (data) {
        this.patternCache.set(cacheKey, data);
        this.lastCacheUpdate.set(cacheKey, now);
        return data.map(p => JSON.parse(p.value as string));
      }

      return [];
    } catch (error) {
      console.error('Error getting frequent values:', error);
      return [];
    }
  }

  // ==========================================================================
  // Payment Terms Suggestions
  // ==========================================================================

  /**
   * Suggest payment terms based on customer type and history
   * Requirements: 20.1
   */
  async suggestPaymentTerms(customerId: string): Promise<PaymentTermsSuggestion> {
    try {
      const { data: customer, error } = await this.supabase
        .from('customers')
        .select('customer_type, payment_terms, credit_limit')
        .eq('id', customerId)
        .single();

      if (error) throw error;

      // Default payment terms based on customer type
      const defaultTerms: Record<string, number> = {
        'retail': 0,
        'wholesale': 30,
        'distributor': 45,
        'manufacturer': 60
      };

      const suggestedDays = customer.payment_terms ||
        defaultTerms[customer.customer_type] ||
        0;

      let reasoning = '';
      if (customer.payment_terms) {
        reasoning = 'Based on customer\'s standard payment terms';
      } else if (customer.customer_type) {
        reasoning = `Standard terms for ${customer.customer_type} customers`;
      } else {
        reasoning = 'Default payment terms';
      }

      return {
        days: suggestedDays,
        discount: suggestedDays > 0 ? 2 : undefined, // 2% discount for early payment
        reasoning
      };
    } catch (error) {
      console.error('Error suggesting payment terms:', error);
      return {
        days: 0,
        reasoning: 'Default payment terms'
      };
    }
  }

  // ==========================================================================
  // Complete Transaction Suggestion
  // ==========================================================================

  /**
   * Suggest complete transaction based on customer history
   * Requirements: 20.5
   */
  async suggestCompleteTransaction(customerId: string): Promise<TransactionSuggestion | null> {
    try {
      // Get last transaction for this customer
      const { data: lastTransaction, error } = await this.supabase
        .from('sales_orders')
        .select('*, order_items(*)')
        .eq('customer_id', customerId)
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      if (error || !lastTransaction) return null;

      // Build suggestion from last transaction
      const products = lastTransaction.order_items.map((item: any) => ({
        productId: item.product_id,
        quantity: item.quantity,
        price: item.unit_price
      }));

      return {
        customerId,
        products,
        paymentTerms: lastTransaction.payment_terms || 0,
        discount: lastTransaction.discount || 0,
        notes: 'Based on last transaction',
        confidence: 0.8
      };
    } catch (error) {
      console.error('Error suggesting complete transaction:', error);
      return null;
    }
  }
}

// ============================================================================
// Singleton Instance
// ============================================================================

let smartDefaultsInstance: SmartDefaultsService | null = null;

export function getSmartDefaultsService(): SmartDefaultsService {
  if (!smartDefaultsInstance) {
    smartDefaultsInstance = new SmartDefaultsService();
  }
  return smartDefaultsInstance;
}

export default SmartDefaultsService;
