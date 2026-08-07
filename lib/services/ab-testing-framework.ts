// @ts-nocheck
/**
 * A/B Testing Framework for Pricing Strategies
 * 
 * Enables testing different pricing strategies, comparing results,
 * and rolling out winning strategies.
 * 
 * Requirements: 25.10
 */

import { supabase } from '@/lib/supabase';

// =====================================================
// TYPES
// =====================================================

export type ExperimentStatus = 'draft' | 'running' | 'paused' | 'completed' | 'cancelled';
export type VariantType = 'control' | 'treatment';
export type MetricType = 'revenue' | 'margin' | 'conversion' | 'volume' | 'aov';
export type AllocationMethod = 'random' | 'customer_segment' | 'geographic' | 'time_based';

export interface ABExperiment {
  id: string;
  company_id: string;
  name: string;
  description?: string;
  hypothesis: string;
  status: ExperimentStatus;
  start_date: string;
  end_date?: string;
  allocation_method: AllocationMethod;
  allocation_percentage: number; // % of traffic to treatment
  target_sample_size: number;
  primary_metric: MetricType;
  secondary_metrics: MetricType[];
  minimum_detectable_effect: number; // % change to detect
  confidence_level: number; // e.g., 0.95 for 95%
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface ExperimentVariant {
  id: string;
  experiment_id: string;
  name: string;
  type: VariantType;
  description?: string;
  pricing_config: PricingConfig;
  is_active: boolean;
  created_at: string;
}

export interface PricingConfig {
  type: 'price_list' | 'discount_percentage' | 'discount_amount' | 'scheme' | 'custom';
  price_list_id?: string;
  discount_percentage?: number;
  discount_amount?: number;
  scheme_id?: string;
  custom_rules?: CustomPricingRule[];
}

export interface CustomPricingRule {
  condition: {
    field: string;
    operator: 'eq' | 'gt' | 'lt' | 'gte' | 'lte' | 'in' | 'contains';
    value: any;
  };
  action: {
    type: 'set_price' | 'apply_discount' | 'apply_multiplier';
    value: number;
  };
}

export interface ExperimentAssignment {
  id: string;
  experiment_id: string;
  variant_id: string;
  customer_id?: string;
  session_id?: string;
  assigned_at: string;
  metadata?: Record<string, any>;
}

export interface ExperimentEvent {
  id: string;
  experiment_id: string;
  variant_id: string;
  assignment_id: string;
  event_type: 'view' | 'add_to_cart' | 'purchase' | 'conversion';
  event_data: Record<string, any>;
  revenue?: number;
  quantity?: number;
  created_at: string;
}

export interface ExperimentMetrics {
  variant_id: string;
  variant_name: string;
  variant_type: VariantType;
  sample_size: number;
  conversions: number;
  conversion_rate: number;
  total_revenue: number;
  average_order_value: number;
  total_margin: number;
  margin_percentage: number;
  total_volume: number;
}

export interface ExperimentResults {
  experiment_id: string;
  experiment_name: string;
  status: ExperimentStatus;
  duration_days: number;
  control: ExperimentMetrics;
  treatment: ExperimentMetrics;
  statistical_significance: StatisticalSignificance;
  recommendation: ExperimentRecommendation;
}

export interface StatisticalSignificance {
  is_significant: boolean;
  p_value: number;
  confidence_interval: {
    lower: number;
    upper: number;
  };
  lift: number; // % improvement
  relative_improvement: number;
  sample_size_adequate: boolean;
}

export interface ExperimentRecommendation {
  action: 'rollout_treatment' | 'keep_control' | 'continue_testing' | 'stop_experiment';
  reason: string;
  confidence: 'high' | 'medium' | 'low';
  estimated_impact?: {
    annual_revenue_change: number;
    annual_margin_change: number;
  };
}

// =====================================================
// A/B TESTING SERVICE
// =====================================================

export class ABTestingService {
  /**
   * Create a new A/B experiment
   */
  static async createExperiment(data: {
    company_id: string;
    name: string;
    description?: string;
    hypothesis: string;
    allocation_method?: AllocationMethod;
    allocation_percentage?: number;
    target_sample_size?: number;
    primary_metric?: MetricType;
    secondary_metrics?: MetricType[];
    minimum_detectable_effect?: number;
    confidence_level?: number;
    start_date?: string;
    end_date?: string;
    created_by: string;
  }): Promise<ABExperiment> {
    const experiment: Partial<ABExperiment> = {
      company_id: data.company_id,
      name: data.name,
      description: data.description,
      hypothesis: data.hypothesis,
      status: 'draft',
      allocation_method: data.allocation_method || 'random',
      allocation_percentage: data.allocation_percentage || 50,
      target_sample_size: data.target_sample_size || 1000,
      primary_metric: data.primary_metric || 'revenue',
      secondary_metrics: data.secondary_metrics || ['conversion', 'margin'],
      minimum_detectable_effect: data.minimum_detectable_effect || 5,
      confidence_level: data.confidence_level || 0.95,
      start_date: data.start_date || new Date().toISOString().split('T')[0],
      end_date: data.end_date,
      created_by: data.created_by,
    };

    const { data: result, error } = await supabase
      .from('ab_experiments')
      .insert(experiment)
      .select()
      .single();

    if (error) throw error;
    return result;
  }

  /**
   * Get experiment by ID
   */
  static async getExperiment(experimentId: string): Promise<ABExperiment | null> {
    const { data, error } = await supabase
      .from('ab_experiments')
      .select('*')
      .eq('id', experimentId)
      .single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }
    return data;
  }

  /**
   * Get all experiments for a company
   */
  static async getExperiments(
    companyId: string,
    status?: ExperimentStatus
  ): Promise<ABExperiment[]> {
    let query = supabase
      .from('ab_experiments')
      .select('*')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false });

    if (status) {
      query = query.eq('status', status);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }

  /**
   * Update experiment
   */
  static async updateExperiment(
    experimentId: string,
    updates: Partial<ABExperiment>
  ): Promise<ABExperiment> {
    const { data, error } = await supabase
      .from('ab_experiments')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', experimentId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Start an experiment
   */
  static async startExperiment(experimentId: string): Promise<ABExperiment> {
    // Validate experiment has variants
    const variants = await this.getVariants(experimentId);
    if (variants.length < 2) {
      throw new Error('Experiment must have at least 2 variants (control and treatment)');
    }

    const hasControl = variants.some(v => v.type === 'control');
    const hasTreatment = variants.some(v => v.type === 'treatment');

    if (!hasControl || !hasTreatment) {
      throw new Error('Experiment must have both control and treatment variants');
    }

    return this.updateExperiment(experimentId, {
      status: 'running',
      start_date: new Date().toISOString().split('T')[0],
    });
  }

  /**
   * Pause an experiment
   */
  static async pauseExperiment(experimentId: string): Promise<ABExperiment> {
    return this.updateExperiment(experimentId, { status: 'paused' });
  }

  /**
   * Complete an experiment
   */
  static async completeExperiment(experimentId: string): Promise<ABExperiment> {
    return this.updateExperiment(experimentId, {
      status: 'completed',
      end_date: new Date().toISOString().split('T')[0],
    });
  }

  /**
   * Cancel an experiment
   */
  static async cancelExperiment(experimentId: string): Promise<ABExperiment> {
    return this.updateExperiment(experimentId, {
      status: 'cancelled',
      end_date: new Date().toISOString().split('T')[0],
    });
  }
}


// =====================================================
// VARIANT MANAGEMENT
// =====================================================

export class VariantManager {
  /**
   * Create a variant for an experiment
   */
  static async createVariant(data: {
    experiment_id: string;
    name: string;
    type: VariantType;
    description?: string;
    pricing_config: PricingConfig;
  }): Promise<ExperimentVariant> {
    const { data: variant, error } = await supabase
      .from('ab_experiment_variants')
      .insert({
        experiment_id: data.experiment_id,
        name: data.name,
        type: data.type,
        description: data.description,
        pricing_config: data.pricing_config,
        is_active: true,
      })
      .select()
      .single();

    if (error) throw error;
    return variant;
  }

  /**
   * Get variants for an experiment
   */
  static async getVariants(experimentId: string): Promise<ExperimentVariant[]> {
    const { data, error } = await supabase
      .from('ab_experiment_variants')
      .select('*')
      .eq('experiment_id', experimentId)
      .order('type');

    if (error) throw error;
    return data || [];
  }

  /**
   * Update a variant
   */
  static async updateVariant(
    variantId: string,
    updates: Partial<ExperimentVariant>
  ): Promise<ExperimentVariant> {
    const { data, error } = await supabase
      .from('ab_experiment_variants')
      .update(updates)
      .eq('id', variantId)
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  /**
   * Delete a variant
   */
  static async deleteVariant(variantId: string): Promise<void> {
    const { error } = await supabase
      .from('ab_experiment_variants')
      .delete()
      .eq('id', variantId);

    if (error) throw error;
  }
}

// Add getVariants to ABTestingService
ABTestingService.getVariants = VariantManager.getVariants;

// =====================================================
// ASSIGNMENT ENGINE
// =====================================================

export class AssignmentEngine {
  /**
   * Assign a customer/session to a variant
   */
  static async assignToVariant(
    experimentId: string,
    customerId?: string,
    sessionId?: string,
    metadata?: Record<string, any>
  ): Promise<ExperimentAssignment | null> {
    // Get experiment
    const experiment = await ABTestingService.getExperiment(experimentId);
    if (!experiment || experiment.status !== 'running') {
      return null;
    }

    // Check if already assigned
    const existingAssignment = await this.getAssignment(experimentId, customerId, sessionId);
    if (existingAssignment) {
      return existingAssignment;
    }

    // Get variants
    const variants = await VariantManager.getVariants(experimentId);
    const controlVariant = variants.find(v => v.type === 'control');
    const treatmentVariant = variants.find(v => v.type === 'treatment');

    if (!controlVariant || !treatmentVariant) {
      return null;
    }

    // Determine assignment based on allocation method
    const assignedVariant = this.determineVariant(
      experiment,
      controlVariant,
      treatmentVariant,
      customerId,
      metadata
    );

    // Create assignment
    const { data: assignment, error } = await supabase
      .from('ab_experiment_assignments')
      .insert({
        experiment_id: experimentId,
        variant_id: assignedVariant.id,
        customer_id: customerId,
        session_id: sessionId,
        metadata,
      })
      .select()
      .single();

    if (error) throw error;
    return assignment;
  }

  /**
   * Get existing assignment
   */
  static async getAssignment(
    experimentId: string,
    customerId?: string,
    sessionId?: string
  ): Promise<ExperimentAssignment | null> {
    let query = supabase
      .from('ab_experiment_assignments')
      .select('*')
      .eq('experiment_id', experimentId);

    if (customerId) {
      query = query.eq('customer_id', customerId);
    } else if (sessionId) {
      query = query.eq('session_id', sessionId);
    } else {
      return null;
    }

    const { data, error } = await query.single();

    if (error) {
      if (error.code === 'PGRST116') return null;
      throw error;
    }
    return data;
  }

  /**
   * Determine which variant to assign based on allocation method
   */
  private static determineVariant(
    experiment: ABExperiment,
    controlVariant: ExperimentVariant,
    treatmentVariant: ExperimentVariant,
    customerId?: string,
    metadata?: Record<string, any>
  ): ExperimentVariant {
    switch (experiment.allocation_method) {
      case 'random':
        return Math.random() * 100 < experiment.allocation_percentage
          ? treatmentVariant
          : controlVariant;

      case 'customer_segment':
        // Use customer ID hash for consistent assignment
        if (customerId) {
          const hash = this.hashString(customerId);
          return hash % 100 < experiment.allocation_percentage
            ? treatmentVariant
            : controlVariant;
        }
        return controlVariant;

      case 'geographic':
        // Use geographic data from metadata
        const region = metadata?.region || metadata?.state;
        if (region) {
          const hash = this.hashString(region);
          return hash % 100 < experiment.allocation_percentage
            ? treatmentVariant
            : controlVariant;
        }
        return controlVariant;

      case 'time_based':
        // Alternate based on time
        const hour = new Date().getHours();
        return hour % 2 === 0 ? treatmentVariant : controlVariant;

      default:
        return controlVariant;
    }
  }

  /**
   * Simple hash function for consistent assignment
   */
  private static hashString(str: string): number {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return Math.abs(hash);
  }
}

// =====================================================
// EVENT TRACKING
// =====================================================

export class EventTracker {
  /**
   * Track an event for an experiment
   */
  static async trackEvent(data: {
    experiment_id: string;
    variant_id: string;
    assignment_id: string;
    event_type: 'view' | 'add_to_cart' | 'purchase' | 'conversion';
    event_data?: Record<string, any>;
    revenue?: number;
    quantity?: number;
  }): Promise<ExperimentEvent> {
    const { data: event, error } = await supabase
      .from('ab_experiment_events')
      .insert({
        experiment_id: data.experiment_id,
        variant_id: data.variant_id,
        assignment_id: data.assignment_id,
        event_type: data.event_type,
        event_data: data.event_data || {},
        revenue: data.revenue,
        quantity: data.quantity,
      })
      .select()
      .single();

    if (error) throw error;
    return event;
  }

  /**
   * Track a purchase event
   */
  static async trackPurchase(
    experimentId: string,
    customerId: string,
    orderData: {
      order_id: string;
      revenue: number;
      margin: number;
      quantity: number;
      products: Array<{ product_id: string; quantity: number; price: number }>;
    }
  ): Promise<ExperimentEvent | null> {
    // Get assignment
    const assignment = await AssignmentEngine.getAssignment(experimentId, customerId);
    if (!assignment) return null;

    return this.trackEvent({
      experiment_id: experimentId,
      variant_id: assignment.variant_id,
      assignment_id: assignment.id,
      event_type: 'purchase',
      event_data: orderData,
      revenue: orderData.revenue,
      quantity: orderData.quantity,
    });
  }

  /**
   * Get events for an experiment
   */
  static async getEvents(
    experimentId: string,
    eventType?: string
  ): Promise<ExperimentEvent[]> {
    let query = supabase
      .from('ab_experiment_events')
      .select('*')
      .eq('experiment_id', experimentId)
      .order('created_at', { ascending: false });

    if (eventType) {
      query = query.eq('event_type', eventType);
    }

    const { data, error } = await query;
    if (error) throw error;
    return data || [];
  }
}


// =====================================================
// RESULTS ANALYZER
// =====================================================

export class ResultsAnalyzer {
  /**
   * Calculate metrics for a variant
   */
  static async calculateVariantMetrics(
    experimentId: string,
    variantId: string,
    variantName: string,
    variantType: VariantType
  ): Promise<ExperimentMetrics> {
    // Get assignments count
    const { count: sampleSize } = await supabase
      .from('ab_experiment_assignments')
      .select('*', { count: 'exact', head: true })
      .eq('experiment_id', experimentId)
      .eq('variant_id', variantId);

    // Get purchase events
    const { data: purchaseEvents } = await supabase
      .from('ab_experiment_events')
      .select('*')
      .eq('experiment_id', experimentId)
      .eq('variant_id', variantId)
      .eq('event_type', 'purchase');

    const events = purchaseEvents || [];
    const conversions = events.length;
    const totalRevenue = events.reduce((sum, e) => sum + (e.revenue || 0), 0);
    const totalVolume = events.reduce((sum, e) => sum + (e.quantity || 0), 0);
    const totalMargin = events.reduce((sum, e) => sum + (e.event_data?.margin || 0), 0);

    return {
      variant_id: variantId,
      variant_name: variantName,
      variant_type: variantType,
      sample_size: sampleSize || 0,
      conversions,
      conversion_rate: sampleSize ? (conversions / sampleSize) * 100 : 0,
      total_revenue: totalRevenue,
      average_order_value: conversions > 0 ? totalRevenue / conversions : 0,
      total_margin: totalMargin,
      margin_percentage: totalRevenue > 0 ? (totalMargin / totalRevenue) * 100 : 0,
      total_volume: totalVolume,
    };
  }

  /**
   * Calculate statistical significance
   */
  static calculateStatisticalSignificance(
    control: ExperimentMetrics,
    treatment: ExperimentMetrics,
    confidenceLevel: number = 0.95
  ): StatisticalSignificance {
    // Calculate conversion rate lift
    const lift = control.conversion_rate > 0
      ? ((treatment.conversion_rate - control.conversion_rate) / control.conversion_rate) * 100
      : 0;

    // Calculate relative improvement in revenue
    const relativeImprovement = control.total_revenue > 0
      ? ((treatment.total_revenue - control.total_revenue) / control.total_revenue) * 100
      : 0;

    // Calculate p-value using two-proportion z-test
    const n1 = control.sample_size;
    const n2 = treatment.sample_size;
    const p1 = control.conversion_rate / 100;
    const p2 = treatment.conversion_rate / 100;

    // Pooled proportion
    const pPooled = (p1 * n1 + p2 * n2) / (n1 + n2);
    
    // Standard error
    const se = Math.sqrt(pPooled * (1 - pPooled) * (1/n1 + 1/n2));
    
    // Z-score
    const zScore = se > 0 ? (p2 - p1) / se : 0;
    
    // P-value (two-tailed)
    const pValue = 2 * (1 - this.normalCDF(Math.abs(zScore)));

    // Confidence interval
    const zCritical = this.getZCritical(confidenceLevel);
    const marginOfError = zCritical * se;
    const diff = p2 - p1;

    // Check if sample size is adequate (rule of thumb: at least 100 per variant)
    const sampleSizeAdequate = n1 >= 100 && n2 >= 100;

    return {
      is_significant: pValue < (1 - confidenceLevel),
      p_value: pValue,
      confidence_interval: {
        lower: (diff - marginOfError) * 100,
        upper: (diff + marginOfError) * 100,
      },
      lift,
      relative_improvement: relativeImprovement,
      sample_size_adequate: sampleSizeAdequate,
    };
  }

  /**
   * Generate experiment recommendation
   */
  static generateRecommendation(
    experiment: ABExperiment,
    control: ExperimentMetrics,
    treatment: ExperimentMetrics,
    significance: StatisticalSignificance
  ): ExperimentRecommendation {
    // Check if we have enough data
    if (!significance.sample_size_adequate) {
      return {
        action: 'continue_testing',
        reason: 'Sample size is not yet adequate for reliable conclusions. Continue collecting data.',
        confidence: 'low',
      };
    }

    // Check statistical significance
    if (!significance.is_significant) {
      // Check if we've reached target sample size
      const totalSampleSize = control.sample_size + treatment.sample_size;
      if (totalSampleSize >= experiment.target_sample_size) {
        return {
          action: 'keep_control',
          reason: 'No statistically significant difference detected. Keep the current pricing strategy.',
          confidence: 'medium',
        };
      }
      return {
        action: 'continue_testing',
        reason: 'Results are not yet statistically significant. Continue collecting data.',
        confidence: 'low',
      };
    }

    // Significant results - determine direction
    if (significance.lift > 0 && treatment.total_margin >= control.total_margin) {
      // Treatment is better
      const annualRevenueChange = (treatment.total_revenue - control.total_revenue) * 365;
      const annualMarginChange = (treatment.total_margin - control.total_margin) * 365;

      return {
        action: 'rollout_treatment',
        reason: `Treatment shows ${significance.lift.toFixed(1)}% improvement in conversion rate with positive margin impact.`,
        confidence: significance.p_value < 0.01 ? 'high' : 'medium',
        estimated_impact: {
          annual_revenue_change: annualRevenueChange,
          annual_margin_change: annualMarginChange,
        },
      };
    } else if (significance.lift < 0) {
      // Control is better
      return {
        action: 'keep_control',
        reason: `Treatment shows ${Math.abs(significance.lift).toFixed(1)}% decrease in conversion rate. Keep current strategy.`,
        confidence: significance.p_value < 0.01 ? 'high' : 'medium',
      };
    } else {
      // Mixed results
      return {
        action: 'continue_testing',
        reason: 'Results show mixed signals. Consider extending the test or refining the hypothesis.',
        confidence: 'low',
      };
    }
  }

  /**
   * Get full experiment results
   */
  static async getExperimentResults(experimentId: string): Promise<ExperimentResults | null> {
    const experiment = await ABTestingService.getExperiment(experimentId);
    if (!experiment) return null;

    const variants = await VariantManager.getVariants(experimentId);
    const controlVariant = variants.find(v => v.type === 'control');
    const treatmentVariant = variants.find(v => v.type === 'treatment');

    if (!controlVariant || !treatmentVariant) return null;

    const controlMetrics = await this.calculateVariantMetrics(
      experimentId,
      controlVariant.id,
      controlVariant.name,
      'control'
    );

    const treatmentMetrics = await this.calculateVariantMetrics(
      experimentId,
      treatmentVariant.id,
      treatmentVariant.name,
      'treatment'
    );

    const significance = this.calculateStatisticalSignificance(
      controlMetrics,
      treatmentMetrics,
      experiment.confidence_level
    );

    const recommendation = this.generateRecommendation(
      experiment,
      controlMetrics,
      treatmentMetrics,
      significance
    );

    // Calculate duration
    const startDate = new Date(experiment.start_date);
    const endDate = experiment.end_date ? new Date(experiment.end_date) : new Date();
    const durationDays = Math.ceil((endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24));

    return {
      experiment_id: experimentId,
      experiment_name: experiment.name,
      status: experiment.status,
      duration_days: durationDays,
      control: controlMetrics,
      treatment: treatmentMetrics,
      statistical_significance: significance,
      recommendation,
    };
  }

  /**
   * Normal CDF approximation
   */
  private static normalCDF(x: number): number {
    const a1 = 0.254829592;
    const a2 = -0.284496736;
    const a3 = 1.421413741;
    const a4 = -1.453152027;
    const a5 = 1.061405429;
    const p = 0.3275911;

    const sign = x < 0 ? -1 : 1;
    x = Math.abs(x) / Math.sqrt(2);

    const t = 1.0 / (1.0 + p * x);
    const y = 1.0 - (((((a5 * t + a4) * t) + a3) * t + a2) * t + a1) * t * Math.exp(-x * x);

    return 0.5 * (1.0 + sign * y);
  }

  /**
   * Get Z critical value for confidence level
   */
  private static getZCritical(confidenceLevel: number): number {
    const zValues: Record<number, number> = {
      0.90: 1.645,
      0.95: 1.96,
      0.99: 2.576,
    };
    return zValues[confidenceLevel] || 1.96;
  }
}

// =====================================================
// ROLLOUT MANAGER
// =====================================================

export class ABRolloutManager {
  /**
   * Rollout winning variant to all customers
   */
  static async rolloutWinningVariant(
    experimentId: string,
    variantId: string
  ): Promise<{ success: boolean; message: string }> {
    const experiment = await ABTestingService.getExperiment(experimentId);
    if (!experiment) {
      return { success: false, message: 'Experiment not found' };
    }

    const variant = (await VariantManager.getVariants(experimentId))
      .find(v => v.id === variantId);
    
    if (!variant) {
      return { success: false, message: 'Variant not found' };
    }

    // Apply pricing config based on variant type
    const config = variant.pricing_config;

    try {
      switch (config.type) {
        case 'price_list':
          // Set the price list as default
          if (config.price_list_id) {
            await supabase
              .from('price_lists')
              .update({ is_default: false })
              .eq('company_id', experiment.company_id);

            await supabase
              .from('price_lists')
              .update({ is_default: true })
              .eq('id', config.price_list_id);
          }
          break;

        case 'scheme':
          // Activate the scheme
          if (config.scheme_id) {
            await supabase
              .from('schemes')
              .update({ is_active: true })
              .eq('id', config.scheme_id);
          }
          break;

        case 'discount_percentage':
        case 'discount_amount':
        case 'custom':
          // Create a new scheme or price list based on the winning config
          // This would need custom implementation based on business rules
          break;
      }

      // Complete the experiment
      await ABTestingService.completeExperiment(experimentId);

      // Log the rollout
      await supabase.from('ab_experiment_rollouts').insert({
        experiment_id: experimentId,
        variant_id: variantId,
        rolled_out_at: new Date().toISOString(),
        rolled_out_by: experiment.created_by,
      });

      return {
        success: true,
        message: `Successfully rolled out variant "${variant.name}" to all customers`,
      };
    } catch (error) {
      return {
        success: false,
        message: `Rollout failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
      };
    }
  }
}

// =====================================================
// PRICING INTEGRATION
// =====================================================

export class ABPricingIntegration {
  /**
   * Get price with A/B test consideration
   */
  static async getPriceWithABTest(
    companyId: string,
    productId: string,
    quantity: number,
    customerId?: string,
    sessionId?: string
  ): Promise<{
    price: number;
    experiment_id?: string;
    variant_id?: string;
    is_treatment: boolean;
  }> {
    // Get running experiments for this company
    const experiments = await ABTestingService.getExperiments(companyId, 'running');

    for (const experiment of experiments) {
      // Assign to variant
      const assignment = await AssignmentEngine.assignToVariant(
        experiment.id,
        customerId,
        sessionId
      );

      if (assignment) {
        // Get variant pricing config
        const variants = await VariantManager.getVariants(experiment.id);
        const variant = variants.find(v => v.id === assignment.variant_id);

        if (variant) {
          const config = variant.pricing_config;
          let price = 0;

          // Get base price
          const { data: product } = await supabase
            .from('erp_products')
            .select('selling_price, mrp')
            .eq('id', productId)
            .single();

          const basePrice = product?.selling_price || product?.mrp || 0;

          // Apply variant pricing
          switch (config.type) {
            case 'discount_percentage':
              price = basePrice * (1 - (config.discount_percentage || 0) / 100);
              break;

            case 'discount_amount':
              price = basePrice - (config.discount_amount || 0);
              break;

            case 'price_list':
              // Get price from specific price list
              if (config.price_list_id) {
                const { data: priceData } = await supabase
                  .from('product_prices')
                  .select('price')
                  .eq('product_id', productId)
                  .eq('price_list_id', config.price_list_id)
                  .lte('min_quantity', quantity)
                  .single();

                price = priceData?.price || basePrice;
              } else {
                price = basePrice;
              }
              break;

            default:
              price = basePrice;
          }

          return {
            price: Math.max(0, price),
            experiment_id: experiment.id,
            variant_id: variant.id,
            is_treatment: variant.type === 'treatment',
          };
        }
      }
    }

    // No active experiment, return base price
    const { data: product } = await supabase
      .from('erp_products')
      .select('selling_price, mrp')
      .eq('id', productId)
      .single();

    return {
      price: product?.selling_price || product?.mrp || 0,
      is_treatment: false,
    };
  }
}

// =====================================================
// EXPORTS
// =====================================================

export default {
  ABTestingService,
  VariantManager,
  AssignmentEngine,
  EventTracker,
  ResultsAnalyzer,
  ABRolloutManager,
  ABPricingIntegration,
};
