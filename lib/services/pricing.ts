import { SupabaseClient } from '@supabase/supabase-js'
import { BaseService } from './base'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { Database } from '@/types/database'
import { escapeOrValue } from '@/lib/utils/postgrest'

// ============================================================================
// Type Definitions
// ============================================================================

export type PricingRuleType = 'customer_specific' | 'volume_based' | 'promotional' | 'base'

export type DiscountType = 'percentage' | 'fixed_amount'

export type PricingRuleStatus = 'active' | 'inactive' | 'expired'

export interface PricingRule {
  id: string
  company_id: string
  rule_type: PricingRuleType
  name: string
  description?: string
  priority: number
  status: PricingRuleStatus
  valid_from: string
  valid_until?: string
  customer_id?: string
  customer_group?: string
  product_id?: string
  product_category_id?: string
  min_quantity?: number
  max_quantity?: number
  discount_type: DiscountType
  discount_value: number
  special_price?: number
  requires_approval: boolean
  approval_threshold?: number
  created_by: string
  created_at: string
  updated_at: string
}

export interface VolumeDiscountTier {
  id: string
  pricing_rule_id: string
  min_quantity: number
  max_quantity?: number
  discount_type: DiscountType
  discount_value: number
  special_price?: number
  created_at: string
}

export interface PriceHistory {
  id: string
  company_id: string
  product_id: string
  customer_id?: string
  old_price: number
  new_price: number
  change_reason: string
  changed_by: string
  effective_date: string
  created_at: string
}

export interface DiscountApproval {
  id: string
  company_id: string
  reference_type: 'quotation' | 'sales_order'
  reference_id: string
  discount_percentage: number
  discount_amount: number
  requested_by: string
  status: 'pending' | 'approved' | 'rejected'
  approved_by?: string
  approval_notes?: string
  created_at: string
  updated_at: string
}

export interface CalculatePriceParams {
  product_id: string
  customer_id?: string
  quantity: number
  base_price: number
  order_date?: string
}

export interface PriceCalculationResult {
  base_price: number
  special_price?: number
  discount_percentage: number
  discount_amount: number
  final_price: number
  unit_price: number
  applied_rules: Array<{
    rule_id: string
    rule_name: string
    rule_type: PricingRuleType
    discount_value: number
  }>
  requires_approval: boolean
}

// ============================================================================
// Pricing Service
// ============================================================================

/**
 * Service for managing pricing rules, discounts, and price calculations
 * Handles customer-specific pricing, volume discounts, promotions, and approval workflows
 */
export class PricingService extends BaseService<PricingRule> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'pricing_rules')
  }

  // ============================================================================
  // Pricing Rule Management
  // ============================================================================

  /**
   * Create a new pricing rule
   */
  async createPricingRule(
    companyId: string,
    ruleData: Omit<PricingRule, 'id' | 'company_id' | 'created_at' | 'updated_at'>,
    userId: string
  ): Promise<PricingRule> {
    try {
      // Validate rule data
      this.validatePricingRule(ruleData)

      const { data, error } = await this.supabase
        .from('pricing_rules')
        .insert({
          company_id: companyId,
          ...ruleData,
          created_by: userId,
        })
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to create pricing rule',
          { originalError: error }
        )
      }

      return data as PricingRule
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error creating pricing rule',
        { originalError: error }
      )
    }
  }

  /**
   * Update an existing pricing rule
   */
  async updatePricingRule(
    companyId: string,
    ruleId: string,
    updateData: Partial<Omit<PricingRule, 'id' | 'company_id' | 'created_at' | 'created_by'>>
  ): Promise<PricingRule> {
    try {
      if (updateData.rule_type || updateData.discount_type || updateData.discount_value !== undefined) {
        const fullData = { ...updateData } as any
        this.validatePricingRule(fullData)
      }

      const { data, error } = await this.supabase
        .from('pricing_rules')
        .update({
          ...updateData,
          updated_at: new Date().toISOString(),
        })
        .eq('id', ruleId)
        .eq('company_id', companyId)
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to update pricing rule',
          { originalError: error }
        )
      }

      return data as PricingRule
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error updating pricing rule',
        { originalError: error }
      )
    }
  }

  /**
   * Get pricing rules with filters
   */
  async getPricingRules(
    companyId: string,
    filters?: {
      rule_type?: PricingRuleType
      status?: PricingRuleStatus
      customer_id?: string
      product_id?: string
      active_on_date?: string
    }
  ): Promise<PricingRule[]> {
    try {
      let query = this.supabase
        .from('pricing_rules')
        .select('*')
        .eq('company_id', companyId)

      if (filters?.rule_type) {
        query = query.eq('rule_type', filters.rule_type)
      }

      if (filters?.status) {
        query = query.eq('status', filters.status)
      }

      if (filters?.customer_id) {
        query = query.eq('customer_id', filters.customer_id)
      }

      if (filters?.product_id) {
        query = query.eq('product_id', filters.product_id)
      }

      if (filters?.active_on_date) {
        query = query
          .lte('valid_from', filters.active_on_date)
          .or(`valid_until.is.null,valid_until.gte.${escapeOrValue(filters.active_on_date)}`)
      }

      query = query.order('priority', { ascending: false })

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch pricing rules',
          { originalError: error }
        )
      }

      return data as PricingRule[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching pricing rules',
        { originalError: error }
      )
    }
  }

  /**
   * Delete a pricing rule
   */
  async deletePricingRule(companyId: string, ruleId: string): Promise<void> {
    try {
      const { error } = await this.supabase
        .from('pricing_rules')
        .delete()
        .eq('id', ruleId)
        .eq('company_id', companyId)

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to delete pricing rule',
          { originalError: error }
        )
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error deleting pricing rule',
        { originalError: error }
      )
    }
  }

  // ============================================================================
  // Volume Discount Tiers
  // ============================================================================

  /**
   * Create volume discount tiers for a pricing rule
   */
  async createVolumeTiers(
    pricingRuleId: string,
    tiers: Array<Omit<VolumeDiscountTier, 'id' | 'pricing_rule_id' | 'created_at'>>
  ): Promise<VolumeDiscountTier[]> {
    try {
      // Validate tiers don't overlap
      this.validateVolumeTiers(tiers)

      const tiersData = tiers.map(tier => ({
        pricing_rule_id: pricingRuleId,
        ...tier,
      }))

      const { data, error } = await this.supabase
        .from('volume_discount_tiers')
        .insert(tiersData)
        .select()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to create volume discount tiers',
          { originalError: error }
        )
      }

      return data as VolumeDiscountTier[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error creating volume discount tiers',
        { originalError: error }
      )
    }
  }

  /**
   * Get volume discount tiers for a pricing rule
   */
  async getVolumeTiers(pricingRuleId: string): Promise<VolumeDiscountTier[]> {
    try {
      const { data, error } = await this.supabase
        .from('volume_discount_tiers')
        .select('*')
        .eq('pricing_rule_id', pricingRuleId)
        .order('min_quantity', { ascending: true })

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch volume discount tiers',
          { originalError: error }
        )
      }

      return data as VolumeDiscountTier[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching volume discount tiers',
        { originalError: error }
      )
    }
  }

  // ============================================================================
  // Price Calculation
  // ============================================================================

  /**
   * Calculate price for a product based on all applicable pricing rules
   */
  async calculatePrice(
    companyId: string,
    params: CalculatePriceParams
  ): Promise<PriceCalculationResult> {
    try {
      const { product_id, customer_id, quantity, base_price, order_date } = params
      const effectiveDate = order_date || new Date().toISOString()

      // Get all applicable pricing rules
      const applicableRules = await this.getApplicablePricingRules(
        companyId,
        product_id,
        customer_id,
        quantity,
        effectiveDate
      )

      // Sort by priority (highest first)
      applicableRules.sort((a, b) => b.priority - a.priority)

      // Work on the line total (unit price x quantity): percentage discounts apply to
      // it and fixed discounts are per unit (discount_value * quantity).
      let finalPrice = base_price * quantity
      let specialPrice: number | undefined
      let totalDiscountPercentage = 0
      let totalDiscountAmount = 0
      const appliedRules: PriceCalculationResult['applied_rules'] = []
      let requiresApproval = false

      // Apply rules in priority order
      for (const rule of applicableRules) {
        let ruleDiscount = 0
        let ruleDiscountPercentage = 0

        // Handle volume-based pricing with tiers
        if (rule.rule_type === 'volume_based') {
          const tiers = await this.getVolumeTiers(rule.id)
          const applicableTier = tiers.find(
            tier =>
              quantity >= tier.min_quantity &&
              (!tier.max_quantity || quantity <= tier.max_quantity)
          )

          if (applicableTier) {
            if (applicableTier.special_price) {
              specialPrice = applicableTier.special_price
              finalPrice = applicableTier.special_price * quantity
            } else if (applicableTier.discount_type === 'percentage') {
              ruleDiscountPercentage = applicableTier.discount_value
              ruleDiscount = (finalPrice * applicableTier.discount_value) / 100
            } else {
              ruleDiscount = applicableTier.discount_value * quantity
            }
          }
        } else {
          // Handle other rule types
          if (rule.special_price) {
            specialPrice = rule.special_price
            finalPrice = rule.special_price * quantity
          } else if (rule.discount_type === 'percentage') {
            ruleDiscountPercentage = rule.discount_value
            ruleDiscount = (finalPrice * rule.discount_value) / 100
          } else {
            ruleDiscount = rule.discount_value * quantity
          }
        }

        if (ruleDiscount > 0 || specialPrice) {
          finalPrice -= ruleDiscount
          totalDiscountAmount += ruleDiscount
          totalDiscountPercentage += ruleDiscountPercentage

          appliedRules.push({
            rule_id: rule.id,
            rule_name: rule.name,
            rule_type: rule.rule_type,
            discount_value: ruleDiscount,
          })

          // Check if approval is required
          if (rule.requires_approval) {
            if (
              !rule.approval_threshold ||
              ruleDiscountPercentage >= rule.approval_threshold ||
              (ruleDiscount / (base_price * quantity)) * 100 >= rule.approval_threshold
            ) {
              requiresApproval = true
            }
          }
        }
      }

      // Ensure final price doesn't go negative
      finalPrice = Math.max(0, finalPrice)

      return {
        base_price: base_price * quantity,
        special_price: specialPrice ? specialPrice * quantity : undefined,
        discount_percentage: totalDiscountPercentage,
        discount_amount: totalDiscountAmount,
        final_price: finalPrice,
        unit_price: quantity > 0 ? finalPrice / quantity : 0,
        applied_rules: appliedRules,
        requires_approval: requiresApproval,
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error calculating price',
        { originalError: error }
      )
    }
  }

  /**
   * Get applicable pricing rules for a product
   */
  private async getApplicablePricingRules(
    companyId: string,
    productId: string,
    customerId: string | undefined,
    quantity: number,
    effectiveDate: string
  ): Promise<PricingRule[]> {
    try {
      // Get product details to check category
      const { data: product } = await this.supabase
        .from('erp_products')
        .select('category_id')
        .eq('id', productId)
        .single()

      let query = this.supabase
        .from('pricing_rules')
        .select('*')
        .eq('company_id', companyId)
        .eq('status', 'active')
        .lte('valid_from', effectiveDate)

      // Build complex OR condition for applicability
      const conditions: string[] = []

      // Base pricing (applies to all)
      conditions.push('rule_type.eq.base')

      // Customer-specific pricing
      if (customerId) {
        conditions.push(`customer_id.eq.${customerId}`)
      }

      // Product-specific pricing
      conditions.push(`product_id.eq.${productId}`)

      // Category-specific pricing
      if (product?.category_id) {
        conditions.push(`product_category_id.eq.${product.category_id}`)
      }

      // Volume-based pricing (check quantity range)
      conditions.push('rule_type.eq.volume_based')

      // Promotional pricing (applies to all)
      conditions.push('rule_type.eq.promotional')

      query = query.or(conditions.join(','))

      // Check valid_until
      query = query.or(`valid_until.is.null,valid_until.gte.${escapeOrValue(effectiveDate)}`)

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch applicable pricing rules',
          { originalError: error }
        )
      }

      // Filter rules based on quantity constraints
      const filteredRules = (data as PricingRule[]).filter(rule => {
        if (rule.min_quantity && quantity < rule.min_quantity) {
          return false
        }
        if (rule.max_quantity && quantity > rule.max_quantity) {
          return false
        }
        return true
      })

      return filteredRules
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching applicable pricing rules',
        { originalError: error }
      )
    }
  }

  // ============================================================================
  // Price History
  // ============================================================================

  /**
   * Record price change in history
   */
  async recordPriceChange(
    companyId: string,
    productId: string,
    oldPrice: number,
    newPrice: number,
    changeReason: string,
    userId: string,
    customerId?: string,
    effectiveDate?: string
  ): Promise<PriceHistory> {
    try {
      const { data, error } = await this.supabase
        .from('price_history')
        .insert({
          company_id: companyId,
          product_id: productId,
          customer_id: customerId,
          old_price: oldPrice,
          new_price: newPrice,
          change_reason: changeReason,
          changed_by: userId,
          effective_date: effectiveDate || new Date().toISOString(),
        })
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to record price change',
          { originalError: error }
        )
      }

      return data as PriceHistory
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error recording price change',
        { originalError: error }
      )
    }
  }

  /**
   * Get price history for a product
   */
  async getPriceHistory(
    companyId: string,
    productId: string,
    customerId?: string,
    options?: {
      start_date?: string
      end_date?: string
      limit?: number
    }
  ): Promise<PriceHistory[]> {
    try {
      let query = this.supabase
        .from('price_history')
        .select('*')
        .eq('company_id', companyId)
        .eq('product_id', productId)

      if (customerId) {
        query = query.eq('customer_id', customerId)
      }

      if (options?.start_date) {
        query = query.gte('effective_date', options.start_date)
      }

      if (options?.end_date) {
        query = query.lte('effective_date', options.end_date)
      }

      query = query.order('effective_date', { ascending: false })

      if (options?.limit) {
        query = query.limit(options.limit)
      }

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch price history',
          { originalError: error }
        )
      }

      return data as PriceHistory[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching price history',
        { originalError: error }
      )
    }
  }

  // ============================================================================
  // Discount Approval Workflow
  // ============================================================================

  /**
   * Request discount approval
   */
  async requestDiscountApproval(
    companyId: string,
    referenceType: 'quotation' | 'sales_order',
    referenceId: string,
    discountPercentage: number,
    discountAmount: number,
    userId: string
  ): Promise<DiscountApproval> {
    try {
      const { data, error } = await this.supabase
        .from('discount_approvals')
        .insert({
          company_id: companyId,
          reference_type: referenceType,
          reference_id: referenceId,
          discount_percentage: discountPercentage,
          discount_amount: discountAmount,
          requested_by: userId,
          status: 'pending',
        })
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to request discount approval',
          { originalError: error }
        )
      }

      return data as DiscountApproval
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error requesting discount approval',
        { originalError: error }
      )
    }
  }

  /**
   * Approve or reject discount
   */
  async processDiscountApproval(
    companyId: string,
    approvalId: string,
    status: 'approved' | 'rejected',
    approverId: string,
    notes?: string
  ): Promise<DiscountApproval> {
    try {
      const { data, error } = await this.supabase
        .from('discount_approvals')
        .update({
          status,
          approved_by: approverId,
          approval_notes: notes,
          updated_at: new Date().toISOString(),
        })
        .eq('id', approvalId)
        .eq('company_id', companyId)
        .select()
        .single()

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to process discount approval',
          { originalError: error }
        )
      }

      return data as DiscountApproval
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error processing discount approval',
        { originalError: error }
      )
    }
  }

  /**
   * Get pending discount approvals
   */
  async getPendingApprovals(companyId: string): Promise<DiscountApproval[]> {
    try {
      const { data, error } = await this.supabase
        .from('discount_approvals')
        .select('*')
        .eq('company_id', companyId)
        .eq('status', 'pending')
        .order('created_at', { ascending: false })

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch pending approvals',
          { originalError: error }
        )
      }

      return data as DiscountApproval[]
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching pending approvals',
        { originalError: error }
      )
    }
  }

  /**
   * Check if discount requires approval
   */
  async checkDiscountApprovalRequired(
    companyId: string,
    discountPercentage: number
  ): Promise<boolean> {
    try {
      // Get company settings for discount approval threshold
      const { data: settings } = await this.supabase
        .from('erp_system_settings')
        .select('settings')
        .eq('company_id', companyId)
        .single()

      const threshold = settings?.settings?.discount_approval_threshold || 10

      return discountPercentage > threshold
    } catch (error) {
      // Default to requiring approval for discounts > 10%
      return discountPercentage > 10
    }
  }

  // ============================================================================
  // Validation Helpers
  // ============================================================================

  /**
   * Validate pricing rule data
   */
  private validatePricingRule(rule: any): void {
    if (!rule.name || rule.name.trim() === '') {
      throw new ApiError(ErrorCode.VALIDATION_ERROR, 'Pricing rule name is required')
    }

    if (!rule.rule_type) {
      throw new ApiError(ErrorCode.VALIDATION_ERROR, 'Rule type is required')
    }

    if (!rule.discount_type && !rule.special_price) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Either discount type or special price must be specified'
      )
    }

    if (rule.discount_type === 'percentage' && (rule.discount_value < 0 || rule.discount_value > 100)) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Percentage discount must be between 0 and 100'
      )
    }

    if (rule.discount_type === 'fixed_amount' && rule.discount_value < 0) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Fixed discount amount cannot be negative'
      )
    }

    if (rule.valid_until && rule.valid_from && new Date(rule.valid_until) < new Date(rule.valid_from)) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Valid until date must be after valid from date'
      )
    }

    if (rule.min_quantity && rule.max_quantity && rule.min_quantity > rule.max_quantity) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Minimum quantity cannot be greater than maximum quantity'
      )
    }
  }

  /**
   * Validate volume discount tiers don't overlap
   */
  private validateVolumeTiers(tiers: Array<Omit<VolumeDiscountTier, 'id' | 'pricing_rule_id' | 'created_at'>>): void {
    const sortedTiers = [...tiers].sort((a, b) => a.min_quantity - b.min_quantity)

    for (let i = 0; i < sortedTiers.length - 1; i++) {
      const current = sortedTiers[i]
      const next = sortedTiers[i + 1]

      if (current.max_quantity && current.max_quantity >= next.min_quantity) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Volume discount tiers cannot overlap'
        )
      }
    }
  }
}
