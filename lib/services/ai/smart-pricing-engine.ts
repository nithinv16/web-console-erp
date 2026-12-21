/**
 * Smart Pricing Engine Service
 * 
 * Provides AI-powered dynamic pricing recommendations for Indian MSMEs.
 * Features:
 * - Pricing recommendations based on cost, margin, demand, and competition
 * - Dynamic pricing rules for stock levels, seasonality, competition
 * - Promotional pricing calculator
 * - Competitor price tracking
 * - Demand elasticity calculation
 * 
 * Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6
 */

import { RuleBasedAIService, AIPredictionInput, AIPredictionOutput } from './base-ai-service';
import { createClient } from '@/lib/supabase';

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface PricingRecommendation {
  productId: string;
  currentPrice: number;
  recommendedPrice: number;
  minPrice: number; // Cost + minimum margin
  maxPrice: number; // Market ceiling
  expectedMargin: number;
  demandElasticity: number;
  competitorPrices: number[];
  reasoning: string;
  confidence: number;
  calculatedAt: Date;
}

export interface DynamicPricingRule {
  id: string;
  name: string;
  condition: 'high_stock' | 'low_stock' | 'seasonal_peak' | 'seasonal_low' | 'competitor_change';
  priceAdjustment: number; // percentage
  maxDiscount: number;
  minMargin: number;
  enabled: boolean;
  priority: number;
}

export interface PromotionalPricing {
  productId: string;
  originalPrice: number;
  promotionalPrice: number;
  discountPercentage: number;
  expectedSalesIncrease: number;
  expectedRevenueImpact: number;
  profitabilityCheck: boolean;
  startDate: Date;
  endDate: Date;
}

export interface CompetitorPrice {
  productId: string;
  competitorName: string;
  price: number;
  recordedAt: Date;
  source: 'manual' | 'automated';
  url?: string;
}

export interface PriceUpdate {
  productId: string;
  oldPrice: number;
  newPrice: number;
  reason: string;
  appliedRule?: string;
  effectiveDate: Date;
}

export interface DemandCurve {
  productId: string;
  pricePoints: { price: number; demand: number }[];
  elasticity: number;
  optimalPrice: number;
}

export interface PricingAnalysis {
  productId: string;
  costPrice: number;
  currentPrice: number;
  currentMargin: number;
  averageCompetitorPrice: number;
  marketPosition: 'premium' | 'competitive' | 'discount';
  demandTrend: 'increasing' | 'stable' | 'decreasing';
  stockLevel: 'high' | 'normal' | 'low';
  recommendations: string[];
}

export interface ChannelPricing {
  channel: 'b2b' | 'b2c' | 'online' | 'retail';
  basePrice: number;
  discount: number;
  finalPrice: number;
  volumeDiscounts?: VolumeDiscount[];
}

export interface VolumeDiscount {
  minQuantity: number;
  maxQuantity: number;
  discountPercentage: number;
}

// ============================================================================
// Smart Pricing Engine Service
// ============================================================================

export class SmartPricingEngine extends RuleBasedAIService {
  constructor() {
    super({
      serviceName: 'SmartPricingEngine',
      modelType: 'pricing',
      enableLogging: true,
      enableMonitoring: true
    });
  }

  // Required by BaseAIService - not used for rule-based pricing
  protected async execute(input: AIPredictionInput): Promise<AIPredictionOutput> {
    // This is a rule-based service, so we don't use the predict() method
    // Instead, we use direct method calls like recommendPrice()
    return {
      prediction: null,
      confidence: 1.0,
      metadata: { message: 'Use direct methods like recommendPrice()' }
    };
  }

  // ========================================================================
  // Main Pricing Recommendation Methods
  // ========================================================================

  /**
   * Generate pricing recommendation for a product
   * Analyzes cost, margin, demand, competition, and inventory
   * Requirements: 6.1, 6.2
   */
  async recommendPrice(
    productId: string,
    channel: 'b2b' | 'b2c' = 'b2c'
  ): Promise<PricingRecommendation> {
    try {
      const supabase = createClient();

      // Fetch product data
      const { data: product, error: productError } = await supabase
        .from('products')
        .select('*, inventory_items(*)')
        .eq('id', productId)
        .single();

      if (productError || !product) {
        throw new Error(`Product not found: ${productId}`);
      }

      // Get competitor prices
      const competitorPrices = await this.getCompetitorPrices(productId);

      // Calculate demand elasticity
      const elasticity = await this.calculateDemandElasticity(productId);

      // Get inventory level
      const stockLevel = this.getStockLevel(product);

      // Calculate minimum price (cost + minimum margin)
      const costPrice = product.cost_price || 0;
      const minMargin = channel === 'b2b' ? 0.10 : 0.15; // 10% for B2B, 15% for B2C
      const minPrice = costPrice * (1 + minMargin);

      // Calculate maximum price (market ceiling)
      const avgCompetitorPrice = competitorPrices.length > 0
        ? competitorPrices.reduce((sum, p) => sum + p, 0) / competitorPrices.length
        : product.selling_price * 1.2;
      const maxPrice = avgCompetitorPrice * 1.15; // 15% above average competitor

      // Calculate recommended price as a weighted average of per-factor price targets.
      // Weights are normalised over the factors that have data, so the blend is always a
      // price between the factor targets (it can no longer collapse to a fraction of one).
      const currentPrice = Number(product.selling_price) || 0;
      const factors: Array<{ price: number; weight: number }> = [];
      let reasoning = '';
      // Factor 1: Competitor pricing (weight 0.4)
      if (competitorPrices.length > 0) {
        factors.push({ price: avgCompetitorPrice, weight: 0.4 });
        reasoning += `Competitor avg: ₹${avgCompetitorPrice.toFixed(2)}. `;
      }
      // Factor 2: Demand elasticity (weight 0.3). Inelastic demand (|e| < 1) supports a
      // higher price, elastic demand (|e| > 1) a lower one; capped at +/-10%.
      let demandPrice = currentPrice;
      if (elasticity !== 0) {
        const adjustment = Math.max(-0.1, Math.min(0.1, 0.05 * (1 + elasticity)));
        demandPrice = currentPrice * (1 + adjustment);
        reasoning += `Demand elasticity: ${elasticity.toFixed(2)}. `;
      }
      factors.push({ price: demandPrice, weight: 0.3 });
      // Factor 4: Target margin (weight 0.1)
      const targetMargin = channel === 'b2b' ? 0.20 : 0.30;
      const marginBasedPrice = costPrice * (1 + targetMargin);
      factors.push({ price: marginBasedPrice, weight: 0.1 });
      const totalWeight = factors.reduce((sum, f) => sum + f.weight, 0);
      let recommendedPrice = factors.reduce((sum, f) => sum + f.price * f.weight, 0) / totalWeight;
      // Factor 3: Stock level (multiplier on the blended price)
      if (stockLevel === 'high') {
        recommendedPrice *= 0.95; // 5% discount for high stock
        reasoning += 'High stock - reduce price. ';
      } else if (stockLevel === 'low') {
        recommendedPrice *= 1.05; // 5% premium for low stock
        reasoning += 'Low stock - increase price. ';
      }
      // Ensure price is within bounds (the minimum wins if cost + margin exceeds the ceiling)
      recommendedPrice = Math.max(minPrice, Math.min(maxPrice, recommendedPrice));

      const expectedMargin = ((recommendedPrice - costPrice) / recommendedPrice) * 100;

      return {
        productId,
        currentPrice: product.selling_price,
        recommendedPrice: Math.round(recommendedPrice * 100) / 100,
        minPrice: Math.round(minPrice * 100) / 100,
        maxPrice: Math.round(maxPrice * 100) / 100,
        expectedMargin,
        demandElasticity: elasticity,
        competitorPrices,
        reasoning,
        confidence: competitorPrices.length > 0 ? 0.85 : 0.65,
        calculatedAt: new Date()
      };
    } catch (error) {
      console.error('Error in recommendPrice:', error, { productId, channel });
      throw error;
    }
  }

  /**
   * Calculate minimum selling price
   * Requirements: 6.1
   */
  async calculateMinimumPrice(productId: string): Promise<number> {
    try {
      const supabase = createClient();

      const { data: product } = await supabase
        .from('products')
        .select('cost_price')
        .eq('id', productId)
        .single();

      if (!product) {
        throw new Error(`Product not found: ${productId}`);
      }

      const costPrice = product.cost_price || 0;
      const minMargin = 0.10; // 10% minimum margin
      const gstRate = 0.18; // Assume 18% GST
      const operatingExpenses = 0.05; // 5% for operating expenses

      const minPrice = costPrice * (1 + minMargin + operatingExpenses) * (1 + gstRate);

      return Math.round(minPrice * 100) / 100;
    } catch (error) {
      console.error('Error in calculateMinimumPrice:', error, { productId });
      throw error;
    }
  }

  /**
   * Calculate demand elasticity for a product
   * Requirements: 6.2
   */
  async calculateDemandElasticity(productId: string): Promise<number> {
    try {
      const supabase = createClient();

      // Get historical sales data with price changes
      const { data: salesData } = await supabase
        .from('sales_order_items')
        .select(`
          quantity,
          unit_price,
          sales_orders!inner(order_date)
        `)
        .eq('product_id', productId)
        .order('sales_orders.order_date', { ascending: true })
        .limit(100);

      if (!salesData || salesData.length < 10) {
        return -1.0; // Default elasticity (normal goods)
      }

      // Group by price points and calculate average demand
      const pricePoints = new Map<number, number[]>();
      
      salesData.forEach((item: any) => {
        const price = Math.round(item.unit_price);
        if (!pricePoints.has(price)) {
          pricePoints.set(price, []);
        }
        pricePoints.get(price)!.push(item.quantity);
      });

      // Calculate elasticity using simple regression
      const points = Array.from(pricePoints.entries()).map(([price, quantities]) => ({
        price,
        avgQuantity: quantities.reduce((a, b) => a + b, 0) / quantities.length
      }));

      if (points.length < 2) {
        return -1.0;
      }

      // Simple elasticity: % change in quantity / % change in price
      const firstPoint = points[0];
      const lastPoint = points[points.length - 1];

      const priceChange = (lastPoint.price - firstPoint.price) / firstPoint.price;
      const quantityChange = (lastPoint.avgQuantity - firstPoint.avgQuantity) / firstPoint.avgQuantity;

      const elasticity = priceChange !== 0 ? quantityChange / priceChange : -1.0;

      return Math.round(elasticity * 100) / 100;
    } catch (error) {
      console.error('Error in calculateDemandElasticity:', error, { productId });
      return -1.0; // Default elasticity on error
    }
  }

  // ========================================================================
  // Dynamic Pricing Rules Methods
  // ========================================================================

  /**
   * Create a new dynamic pricing rule
   * Requirements: 6.3, 6.4
   */
  async createDynamicPricingRule(rule: Omit<DynamicPricingRule, 'id'>): Promise<DynamicPricingRule> {
    try {
      const supabase = createClient();

      // Validate rule parameters
      if (rule.priceAdjustment < -50 || rule.priceAdjustment > 50) {
        throw new Error('Price adjustment must be between -50% and +50%');
      }

      if (rule.maxDiscount < 0 || rule.maxDiscount > 100) {
        throw new Error('Max discount must be between 0% and 100%');
      }

      if (rule.minMargin < 0 || rule.minMargin > 100) {
        throw new Error('Min margin must be between 0% and 100%');
      }

      const { data, error } = await supabase
        .from('dynamic_pricing_rules')
        .insert({
          name: rule.name,
          condition: rule.condition,
          price_adjustment: rule.priceAdjustment,
          max_discount: rule.maxDiscount,
          min_margin: rule.minMargin,
          enabled: rule.enabled,
          priority: rule.priority
        })
        .select()
        .single();

      if (error) throw error;

      console.log('Dynamic pricing rule created', { ruleId: data.id, name: rule.name });

      return {
        id: data.id,
        name: data.name,
        condition: data.condition,
        priceAdjustment: data.price_adjustment,
        maxDiscount: data.max_discount,
        minMargin: data.min_margin,
        enabled: data.enabled,
        priority: data.priority
      };
    } catch (error) {
      console.error('Error in createDynamicPricingRule:', error, { rule });
      throw error;
    }
  }

  /**
   * Get all dynamic pricing rules
   * Requirements: 6.3, 6.4
   */
  async getDynamicPricingRules(): Promise<DynamicPricingRule[]> {
    try {
      const supabase = createClient();

      const { data, error } = await supabase
        .from('dynamic_pricing_rules')
        .select('*')
        .order('priority', { ascending: true });

      if (error) throw error;

      return (data || []).map(rule => ({
        id: rule.id,
        name: rule.name,
        condition: rule.condition,
        priceAdjustment: rule.price_adjustment,
        maxDiscount: rule.max_discount,
        minMargin: rule.min_margin,
        enabled: rule.enabled,
        priority: rule.priority
      }));
    } catch (error) {
      console.error('Error in getDynamicPricingRules:', error);
      return [];
    }
  }

  /**
   * Update a dynamic pricing rule
   * Requirements: 6.3, 6.4
   */
  async updateDynamicPricingRule(
    ruleId: string,
    updates: Partial<Omit<DynamicPricingRule, 'id'>>
  ): Promise<void> {
    try {
      const supabase = createClient();

      const updateData: any = {};
      if (updates.name !== undefined) updateData.name = updates.name;
      if (updates.condition !== undefined) updateData.condition = updates.condition;
      if (updates.priceAdjustment !== undefined) updateData.price_adjustment = updates.priceAdjustment;
      if (updates.maxDiscount !== undefined) updateData.max_discount = updates.maxDiscount;
      if (updates.minMargin !== undefined) updateData.min_margin = updates.minMargin;
      if (updates.enabled !== undefined) updateData.enabled = updates.enabled;
      if (updates.priority !== undefined) updateData.priority = updates.priority;

      const { error } = await supabase
        .from('dynamic_pricing_rules')
        .update(updateData)
        .eq('id', ruleId);

      if (error) throw error;

      console.log('Dynamic pricing rule updated', { ruleId, updates });
    } catch (error) {
      console.error('Error in updateDynamicPricingRule:', error, { ruleId, updates });
      throw error;
    }
  }

  /**
   * Delete a dynamic pricing rule
   * Requirements: 6.3, 6.4
   */
  async deleteDynamicPricingRule(ruleId: string): Promise<void> {
    try {
      const supabase = createClient();

      const { error } = await supabase
        .from('dynamic_pricing_rules')
        .delete()
        .eq('id', ruleId);

      if (error) throw error;

      console.log('Dynamic pricing rule deleted', { ruleId });
    } catch (error) {
      console.error('Error in deleteDynamicPricingRule:', error, { ruleId });
      throw error;
    }
  }

  /**
   * Apply dynamic pricing rules to products
   * Requirements: 6.3, 6.4
   */
  async applyDynamicPricing(rules?: DynamicPricingRule[]): Promise<PriceUpdate[]> {
    try {
      const supabase = createClient();
      const updates: PriceUpdate[] = [];

      // Get rules from database if not provided
      const pricingRules = rules || await this.getDynamicPricingRules();

      // Get all products
      const { data: products } = await supabase
        .from('products')
        .select('*, inventory_items(*)');

      if (!products) {
        return updates;
      }

      // Sort rules by priority (lower number = higher priority)
      const sortedRules = pricingRules
        .filter(r => r.enabled)
        .sort((a, b) => a.priority - b.priority);

      console.log(`Applying ${sortedRules.length} dynamic pricing rules to ${products.length} products`);

      for (const product of products) {
        let newPrice = product.selling_price;
        let appliedRule: string | undefined;
        let reason = '';

        for (const rule of sortedRules) {
          const shouldApply = await this.evaluateRuleCondition(rule, product);

          if (shouldApply) {
            const adjustment = 1 + (rule.priceAdjustment / 100);
            const proposedPrice = product.selling_price * adjustment;

            // Check minimum margin constraint
            const costPrice = product.cost_price || 0;
            const margin = ((proposedPrice - costPrice) / proposedPrice) * 100;

            if (margin >= rule.minMargin) {
              // Check maximum discount constraint
              const discount = ((product.selling_price - proposedPrice) / product.selling_price) * 100;

              if (discount <= rule.maxDiscount) {
                newPrice = proposedPrice;
                appliedRule = rule.name;
                reason = `Applied rule: ${rule.name} (${rule.condition})`;
                console.log(`Rule applied to ${product.name}:`, { 
                  rule: rule.name, 
                  oldPrice: product.selling_price, 
                  newPrice 
                });
                break; // Apply only the highest priority rule
              } else {
                console.log(`Rule ${rule.name} skipped for ${product.name}: discount exceeds max (${discount.toFixed(1)}% > ${rule.maxDiscount}%)`);
              }
            } else {
              console.log(`Rule ${rule.name} skipped for ${product.name}: margin below minimum (${margin.toFixed(1)}% < ${rule.minMargin}%)`);
            }
          }
        }

        if (newPrice !== product.selling_price) {
          updates.push({
            productId: product.id,
            oldPrice: product.selling_price,
            newPrice: Math.round(newPrice * 100) / 100,
            reason,
            appliedRule,
            effectiveDate: new Date()
          });
        }
      }

      console.log(`Dynamic pricing complete: ${updates.length} price updates generated`);
      return updates;
    } catch (error) {
      console.error('Error in applyDynamicPricing:', error);
      throw error;
    }
  }

  /**
   * Apply dynamic pricing rules to a specific product
   * Requirements: 6.3, 6.4
   */
  async applyDynamicPricingToProduct(productId: string): Promise<PriceUpdate | null> {
    try {
      const supabase = createClient();

      // Get product
      const { data: product } = await supabase
        .from('products')
        .select('*, inventory_items(*)')
        .eq('id', productId)
        .single();

      if (!product) {
        throw new Error(`Product not found: ${productId}`);
      }

      // Get rules
      const rules = await this.getDynamicPricingRules();
      const sortedRules = rules
        .filter(r => r.enabled)
        .sort((a, b) => a.priority - b.priority);

      let newPrice = product.selling_price;
      let appliedRule: string | undefined;
      let reason = '';

      for (const rule of sortedRules) {
        const shouldApply = await this.evaluateRuleCondition(rule, product);

        if (shouldApply) {
          const adjustment = 1 + (rule.priceAdjustment / 100);
          const proposedPrice = product.selling_price * adjustment;

          // Check minimum margin constraint
          const costPrice = product.cost_price || 0;
          const margin = ((proposedPrice - costPrice) / proposedPrice) * 100;

          if (margin >= rule.minMargin) {
            // Check maximum discount constraint
            const discount = ((product.selling_price - proposedPrice) / product.selling_price) * 100;

            if (discount <= rule.maxDiscount) {
              newPrice = proposedPrice;
              appliedRule = rule.name;
              reason = `Applied rule: ${rule.name} (${rule.condition})`;
              break;
            }
          }
        }
      }

      if (newPrice !== product.selling_price) {
        return {
          productId: product.id,
          oldPrice: product.selling_price,
          newPrice: Math.round(newPrice * 100) / 100,
          reason,
          appliedRule,
          effectiveDate: new Date()
        };
      }

      return null;
    } catch (error) {
      console.error('Error in applyDynamicPricingToProduct:', error, { productId });
      throw error;
    }
  }

  /**
   * Preview dynamic pricing rule impact without applying
   * Requirements: 6.3, 6.4
   */
  async previewDynamicPricingRule(rule: DynamicPricingRule): Promise<{
    affectedProducts: number;
    estimatedRevenue: number;
    estimatedMargin: number;
    sampleUpdates: PriceUpdate[];
  }> {
    try {
      const supabase = createClient();

      // Get all products
      const { data: products } = await supabase
        .from('products')
        .select('*, inventory_items(*)');

      if (!products) {
        return {
          affectedProducts: 0,
          estimatedRevenue: 0,
          estimatedMargin: 0,
          sampleUpdates: []
        };
      }

      const updates: PriceUpdate[] = [];
      let totalRevenue = 0;
      let totalMargin = 0;

      for (const product of products) {
        const shouldApply = await this.evaluateRuleCondition(rule, product);

        if (shouldApply) {
          const adjustment = 1 + (rule.priceAdjustment / 100);
          const proposedPrice = product.selling_price * adjustment;

          // Check constraints
          const costPrice = product.cost_price || 0;
          const margin = ((proposedPrice - costPrice) / proposedPrice) * 100;
          const discount = ((product.selling_price - proposedPrice) / product.selling_price) * 100;

          if (margin >= rule.minMargin && discount <= rule.maxDiscount) {
            const quantity = product.inventory_items?.[0]?.quantity || 0;
            totalRevenue += proposedPrice * quantity;
            totalMargin += margin;

            updates.push({
              productId: product.id,
              oldPrice: product.selling_price,
              newPrice: Math.round(proposedPrice * 100) / 100,
              reason: `Preview: ${rule.name}`,
              appliedRule: rule.name,
              effectiveDate: new Date()
            });
          }
        }
      }

      return {
        affectedProducts: updates.length,
        estimatedRevenue: Math.round(totalRevenue * 100) / 100,
        estimatedMargin: updates.length > 0 ? Math.round((totalMargin / updates.length) * 100) / 100 : 0,
        sampleUpdates: updates.slice(0, 10) // Return first 10 as samples
      };
    } catch (error) {
      console.error('Error in previewDynamicPricingRule:', error, { rule });
      throw error;
    }
  }

  /**
   * Evaluate if a pricing rule condition is met
   * Requirements: 6.3, 6.4
   */
  private async evaluateRuleCondition(rule: DynamicPricingRule, product: any): Promise<boolean> {
    try {
      switch (rule.condition) {
        case 'high_stock': {
          const stockLevel = this.getStockLevel(product);
          return stockLevel === 'high';
        }

        case 'low_stock': {
          const stockLevel = this.getStockLevel(product);
          return stockLevel === 'low';
        }

        case 'seasonal_peak': {
          const month = new Date().getMonth();
          // Diwali season (Oct-Nov), Wedding season (Nov-Feb)
          // Note: month is 0-indexed (0=Jan, 11=Dec)
          return month === 9 || month === 10 || month === 11 || month === 0 || month === 1;
        }

        case 'seasonal_low': {
          const month = new Date().getMonth();
          // Monsoon season (Jun-Aug)
          return month >= 5 && month <= 7;
        }

        case 'competitor_change': {
          const competitorPrices = await this.getCompetitorPrices(product.id);
          if (competitorPrices.length === 0) return false;

          const avgCompetitorPrice = competitorPrices.reduce((a, b) => a + b, 0) / competitorPrices.length;
          const priceDiff = Math.abs(product.selling_price - avgCompetitorPrice) / product.selling_price;

          return priceDiff > 0.10; // More than 10% difference
        }

        default:
          console.warn(`Unknown pricing rule condition: ${rule.condition}`);
          return false;
      }
    } catch (error) {
      console.error('Error evaluating rule condition:', error, { 
        ruleId: rule.id, 
        condition: rule.condition, 
        productId: product.id 
      });
      return false;
    }
  }

  /**
   * Get stock level category
   */
  private getStockLevel(product: any): 'high' | 'normal' | 'low' {
    const inventory = product.inventory_items?.[0];
    if (!inventory) return 'normal';

    const quantity = inventory.quantity || 0;
    const reorderPoint = inventory.reorder_point || 10;

    if (quantity < reorderPoint) {
      return 'low';
    } else if (quantity > reorderPoint * 5) {
      return 'high';
    } else {
      return 'normal';
    }
  }

  /**
   * Execute dynamic pricing updates in database
   * Requirements: 6.3, 6.4
   */
  async executePriceUpdates(updates: PriceUpdate[]): Promise<{
    successful: number;
    failed: number;
    errors: string[];
  }> {
    try {
      const supabase = createClient();
      let successful = 0;
      let failed = 0;
      const errors: string[] = [];

      for (const update of updates) {
        try {
          // Update product price
          const { error } = await supabase
            .from('products')
            .update({ 
              selling_price: update.newPrice,
              updated_at: new Date().toISOString()
            })
            .eq('id', update.productId);

          if (error) {
            failed++;
            errors.push(`Failed to update ${update.productId}: ${error.message}`);
          } else {
            successful++;

            // Log price change
            await supabase.from('price_history').insert({
              product_id: update.productId,
              old_price: update.oldPrice,
              new_price: update.newPrice,
              reason: update.reason,
              applied_rule: update.appliedRule,
              changed_at: update.effectiveDate.toISOString()
            });

            console.log(`Price updated for product ${update.productId}:`, {
              oldPrice: update.oldPrice,
              newPrice: update.newPrice,
              reason: update.reason
            });
          }
        } catch (error: any) {
          failed++;
          errors.push(`Error updating ${update.productId}: ${error.message}`);
        }
      }

      console.log('Price updates executed:', { successful, failed, total: updates.length });

      return { successful, failed, errors };
    } catch (error) {
      console.error('Error in executePriceUpdates:', error);
      throw error;
    }
  }

  /**
   * Get default dynamic pricing rules for Indian MSMEs
   * Requirements: 6.3, 6.4
   */
  getDefaultPricingRules(): Omit<DynamicPricingRule, 'id'>[] {
    return [
      {
        name: 'High Stock Clearance',
        condition: 'high_stock',
        priceAdjustment: -10, // 10% discount
        maxDiscount: 25,
        minMargin: 10,
        enabled: true,
        priority: 1
      },
      {
        name: 'Low Stock Premium',
        condition: 'low_stock',
        priceAdjustment: 5, // 5% increase
        maxDiscount: 0,
        minMargin: 15,
        enabled: true,
        priority: 2
      },
      {
        name: 'Seasonal Peak Pricing',
        condition: 'seasonal_peak',
        priceAdjustment: 8, // 8% increase during festivals
        maxDiscount: 0,
        minMargin: 20,
        enabled: true,
        priority: 3
      },
      {
        name: 'Monsoon Discount',
        condition: 'seasonal_low',
        priceAdjustment: -5, // 5% discount during low season
        maxDiscount: 15,
        minMargin: 12,
        enabled: true,
        priority: 4
      },
      {
        name: 'Competitive Adjustment',
        condition: 'competitor_change',
        priceAdjustment: -3, // 3% adjustment to match competition
        maxDiscount: 10,
        minMargin: 15,
        enabled: false, // Disabled by default, enable when competitor data available
        priority: 5
      }
    ];
  }

  /**
   * Initialize default pricing rules in database
   * Requirements: 6.3, 6.4
   */
  async initializeDefaultRules(): Promise<void> {
    try {
      const existingRules = await this.getDynamicPricingRules();
      
      if (existingRules.length > 0) {
        console.log('Dynamic pricing rules already exist, skipping initialization');
        return;
      }

      const defaultRules = this.getDefaultPricingRules();

      for (const rule of defaultRules) {
        await this.createDynamicPricingRule(rule);
      }

      console.log(`Initialized ${defaultRules.length} default dynamic pricing rules`);
    } catch (error) {
      console.error('Error in initializeDefaultRules:', error);
      throw error;
    }
  }

  /**
   * Get pricing rule statistics
   * Requirements: 6.3, 6.4
   */
  async getPricingRuleStats(): Promise<{
    totalRules: number;
    enabledRules: number;
    disabledRules: number;
    rulesByCondition: Record<string, number>;
  }> {
    try {
      const rules = await this.getDynamicPricingRules();

      const stats = {
        totalRules: rules.length,
        enabledRules: rules.filter(r => r.enabled).length,
        disabledRules: rules.filter(r => !r.enabled).length,
        rulesByCondition: {} as Record<string, number>
      };

      rules.forEach(rule => {
        stats.rulesByCondition[rule.condition] = (stats.rulesByCondition[rule.condition] || 0) + 1;
      });

      return stats;
    } catch (error) {
      console.error('Error in getPricingRuleStats:', error);
      throw error;
    }
  }

  // ========================================================================
  // Promotional Pricing Methods
  // ========================================================================

  /**
   * Calculate optimal promotional pricing
   * Requirements: 6.5
   */
  async calculatePromotionalPricing(
    productId: string,
    targetTurnover: number
  ): Promise<PromotionalPricing> {
    try {
      const supabase = createClient();

      const { data: product } = await supabase
        .from('products')
        .select('*, inventory_items(*)')
        .eq('id', productId)
        .single();

      if (!product) {
        throw new Error(`Product not found: ${productId}`);
      }

      const currentPrice = product.selling_price;
      const costPrice = product.cost_price || 0;
      const elasticity = await this.calculateDemandElasticity(productId);

      // Calculate discount needed to achieve target turnover
      // Using elasticity: % change in quantity = elasticity * % change in price
      const currentQuantity = product.inventory_items?.[0]?.quantity || 0;
      const requiredQuantityIncrease = (targetTurnover - currentQuantity) / currentQuantity;

      let discountPercentage = 0;
      if (elasticity < 0) {
        // For normal goods (negative elasticity)
        discountPercentage = Math.abs(requiredQuantityIncrease / elasticity) * 100;
      } else {
        // Default discount for positive elasticity
        discountPercentage = 15;
      }

      // Cap discount at 50%
      discountPercentage = Math.min(discountPercentage, 50);

      const promotionalPrice = currentPrice * (1 - discountPercentage / 100);

      // Check profitability
      const margin = ((promotionalPrice - costPrice) / promotionalPrice) * 100;
      const profitabilityCheck = margin >= 5; // Minimum 5% margin

      // Estimate sales increase
      const expectedSalesIncrease = Math.abs(elasticity * discountPercentage);

      // Calculate revenue impact
      const currentRevenue = currentPrice * currentQuantity;
      const expectedRevenue = promotionalPrice * currentQuantity * (1 + expectedSalesIncrease / 100);
      const expectedRevenueImpact = expectedRevenue - currentRevenue;

      return {
        productId,
        originalPrice: currentPrice,
        promotionalPrice: Math.round(promotionalPrice * 100) / 100,
        discountPercentage: Math.round(discountPercentage * 100) / 100,
        expectedSalesIncrease: Math.round(expectedSalesIncrease * 100) / 100,
        expectedRevenueImpact: Math.round(expectedRevenueImpact * 100) / 100,
        profitabilityCheck,
        startDate: new Date(),
        endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days
      };
    } catch (error) {
      console.error('Error in calculatePromotionalPricing:', error, { productId, targetTurnover });
      throw error;
    }
  }

  // ========================================================================
  // Competitor Price Tracking Methods
  // ========================================================================

  /**
   * Add competitor price manually
   * Requirements: 6.6
   */
  async addCompetitorPrice(competitorPrice: Omit<CompetitorPrice, 'recordedAt'>): Promise<void> {
    try {
      const supabase = createClient();

      await supabase.from('competitor_prices').insert({
        product_id: competitorPrice.productId,
        competitor_name: competitorPrice.competitorName,
        price: competitorPrice.price,
        source: competitorPrice.source,
        url: competitorPrice.url,
        recorded_at: new Date().toISOString()
      });

      console.log('Competitor price added', { competitorPrice });
    } catch (error) {
      console.error('Error in addCompetitorPrice:', error, { competitorPrice });
      throw error;
    }
  }

  /**
   * Get competitor prices for a product
   * Requirements: 6.6
   */
  async getCompetitorPrices(productId: string, daysBack: number = 30): Promise<number[]> {
    try {
      const supabase = createClient();

      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysBack);

      const { data: prices } = await supabase
        .from('competitor_prices')
        .select('price')
        .eq('product_id', productId)
        .gte('recorded_at', cutoffDate.toISOString())
        .order('recorded_at', { ascending: false });

      return prices?.map(p => p.price) || [];
    } catch (error) {
      console.error('Error in getCompetitorPrices:', error, { productId, daysBack });
      return [];
    }
  }

  /**
   * Track competitor pricing trends
   * Requirements: 6.6
   */
  async trackCompetitorTrends(productId: string): Promise<{
    averagePrice: number;
    minPrice: number;
    maxPrice: number;
    trend: 'increasing' | 'stable' | 'decreasing';
    priceHistory: { date: Date; price: number }[];
  }> {
    try {
      const supabase = createClient();

      const { data: prices } = await supabase
        .from('competitor_prices')
        .select('price, recorded_at')
        .eq('product_id', productId)
        .order('recorded_at', { ascending: true })
        .limit(100);

      if (!prices || prices.length === 0) {
        return {
          averagePrice: 0,
          minPrice: 0,
          maxPrice: 0,
          trend: 'stable',
          priceHistory: []
        };
      }

      const priceValues = prices.map(p => p.price);
      const averagePrice = priceValues.reduce((a, b) => a + b, 0) / priceValues.length;
      const minPrice = Math.min(...priceValues);
      const maxPrice = Math.max(...priceValues);

      // Determine trend
      let trend: 'increasing' | 'stable' | 'decreasing' = 'stable';
      if (prices.length >= 2) {
        const recentPrices = priceValues.slice(-5);
        const olderPrices = priceValues.slice(0, 5);
        const recentAvg = recentPrices.reduce((a, b) => a + b, 0) / recentPrices.length;
        const olderAvg = olderPrices.reduce((a, b) => a + b, 0) / olderPrices.length;

        const change = (recentAvg - olderAvg) / olderAvg;
        if (change > 0.05) trend = 'increasing';
        else if (change < -0.05) trend = 'decreasing';
      }

      const priceHistory = prices.map(p => ({
        date: new Date(p.recorded_at),
        price: p.price
      }));

      return {
        averagePrice: Math.round(averagePrice * 100) / 100,
        minPrice,
        maxPrice,
        trend,
        priceHistory
      };
    } catch (error) {
      console.error('Error in trackCompetitorTrends:', error, { productId });
      throw error;
    }
  }

  /**
   * Generate competitive positioning insights
   * Requirements: 6.6
   */
  async generateCompetitiveInsights(productId: string): Promise<{
    position: 'premium' | 'competitive' | 'discount';
    priceGap: number;
    recommendation: string;
  }> {
    try {
      const supabase = createClient();

      const { data: product } = await supabase
        .from('products')
        .select('selling_price')
        .eq('id', productId)
        .single();

      if (!product) {
        throw new Error(`Product not found: ${productId}`);
      }

      const competitorPrices = await this.getCompetitorPrices(productId);

      if (competitorPrices.length === 0) {
        return {
          position: 'competitive',
          priceGap: 0,
          recommendation: 'No competitor data available. Add competitor prices for better insights.'
        };
      }

      const avgCompetitorPrice = competitorPrices.reduce((a, b) => a + b, 0) / competitorPrices.length;
      const priceGap = ((product.selling_price - avgCompetitorPrice) / avgCompetitorPrice) * 100;

      let position: 'premium' | 'competitive' | 'discount';
      let recommendation: string;

      if (priceGap > 10) {
        position = 'premium';
        recommendation = `Your price is ${priceGap.toFixed(1)}% higher than competitors. Consider highlighting premium features or reducing price to stay competitive.`;
      } else if (priceGap < -10) {
        position = 'discount';
        recommendation = `Your price is ${Math.abs(priceGap).toFixed(1)}% lower than competitors. You may be leaving money on the table. Consider increasing price.`;
      } else {
        position = 'competitive';
        recommendation = `Your price is competitive (within ${Math.abs(priceGap).toFixed(1)}% of market average). Maintain current pricing strategy.`;
      }

      return {
        position,
        priceGap: Math.round(priceGap * 100) / 100,
        recommendation
      };
    } catch (error) {
      console.error('Error in generateCompetitiveInsights:', error, { productId });
      throw error;
    }
  }

  // ========================================================================
  // Additional Pricing Methods
  // ========================================================================

  /**
   * Get comprehensive pricing analysis
   * Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, 6.6
   */
  async analyzePricing(productId: string): Promise<PricingAnalysis> {
    try {
      const supabase = createClient();

      const { data: product } = await supabase
        .from('products')
        .select('*, inventory_items(*)')
        .eq('id', productId)
        .single();

      if (!product) {
        throw new Error(`Product not found: ${productId}`);
      }

      const costPrice = product.cost_price || 0;
      const currentPrice = product.selling_price;
      const currentMargin = ((currentPrice - costPrice) / currentPrice) * 100;

      const competitorPrices = await this.getCompetitorPrices(productId);
      const averageCompetitorPrice = competitorPrices.length > 0
        ? competitorPrices.reduce((a, b) => a + b, 0) / competitorPrices.length
        : 0;

      const competitiveInsights = await this.generateCompetitiveInsights(productId);
      const stockLevel = this.getStockLevel(product);

      // Determine demand trend (simplified)
      const demandTrend: 'increasing' | 'stable' | 'decreasing' = 'stable';

      const recommendations: string[] = [];

      if (stockLevel === 'high') {
        recommendations.push('Consider promotional pricing to clear excess stock');
      }

      if (stockLevel === 'low') {
        recommendations.push('Stock is low - consider increasing price or restocking');
      }

      if (competitiveInsights.position === 'premium' && competitiveInsights.priceGap > 20) {
        recommendations.push('Price significantly higher than competitors - review pricing strategy');
      }

      if (currentMargin < 15) {
        recommendations.push('Margin is low - consider increasing price or reducing costs');
      }

      return {
        productId,
        costPrice,
        currentPrice,
        currentMargin: Math.round(currentMargin * 100) / 100,
        averageCompetitorPrice,
        marketPosition: competitiveInsights.position,
        demandTrend,
        stockLevel,
        recommendations
      };
    } catch (error) {
      console.error('Error in analyzePricing:', error, { productId });
      throw error;
    }
  }

  /**
   * Calculate channel-specific pricing
   * Requirements: 6.1, 6.2
   */
  async calculateChannelPricing(productId: string): Promise<ChannelPricing[]> {
    try {
      const recommendation = await this.recommendPrice(productId, 'b2c');
      const basePrice = recommendation.recommendedPrice;

      const channelPricing: ChannelPricing[] = [
        {
          channel: 'b2c',
          basePrice,
          discount: 0,
          finalPrice: basePrice
        },
        {
          channel: 'b2b',
          basePrice,
          discount: 10,
          finalPrice: basePrice * 0.9,
          volumeDiscounts: [
            { minQuantity: 10, maxQuantity: 49, discountPercentage: 10 },
            { minQuantity: 50, maxQuantity: 99, discountPercentage: 15 },
            { minQuantity: 100, maxQuantity: 999999, discountPercentage: 20 }
          ]
        },
        {
          channel: 'online',
          basePrice,
          discount: 5,
          finalPrice: basePrice * 0.95
        },
        {
          channel: 'retail',
          basePrice,
          discount: 0,
          finalPrice: basePrice
        }
      ];

      return channelPricing;
    } catch (error) {
      console.error('Error in calculateChannelPricing:', error, { productId });
      throw error;
    }
  }

  /**
   * Identify products with pricing opportunities
   * Requirements: 6.1, 6.2
   */
  async identifyPricingOpportunities(category?: string): Promise<{
    productId: string;
    productName: string;
    opportunity: string;
    potentialImpact: number;
  }[]> {
    try {
      const supabase = createClient();

      let query = supabase
        .from('products')
        .select('id, name, selling_price, cost_price, inventory_items(*)');

      if (category) {
        query = query.eq('category', category);
      }

      const { data: products } = await query.limit(50);

      if (!products) {
        return [];
      }

      const opportunities = [];

      for (const product of products) {
        const analysis = await this.analyzePricing(product.id);

        // Check for underpricing
        if (analysis.marketPosition === 'discount' && analysis.currentMargin > 20) {
          opportunities.push({
            productId: product.id,
            productName: product.name,
            opportunity: 'Underpriced - can increase price',
            potentialImpact: (analysis.averageCompetitorPrice - analysis.currentPrice) * 
              (product.inventory_items?.[0]?.quantity || 0)
          });
        }

        // Check for high stock with normal pricing
        if (analysis.stockLevel === 'high' && analysis.marketPosition === 'competitive') {
          opportunities.push({
            productId: product.id,
            productName: product.name,
            opportunity: 'High stock - promotional pricing recommended',
            potentialImpact: analysis.currentPrice * 0.1 * (product.inventory_items?.[0]?.quantity || 0)
          });
        }
      }

      return opportunities.sort((a, b) => b.potentialImpact - a.potentialImpact);
    } catch (error) {
      console.error('Error in identifyPricingOpportunities:', error, { category });
      throw error;
    }
  }
}

// ============================================================================
// Export singleton instance
// ============================================================================

export const smartPricingEngine = new SmartPricingEngine();
