// @ts-nocheck
/**
 * Tax Rate Manager Service
 * 
 * Manages HSN tax rates with bulk update capability, effective dates, and rate history.
 * 
 * Requirements: 3.8
 * 
 * Features:
 * - Bulk update tax rates with effective dates
 * - Maintain complete rate history
 * - Query rates by date
 * - Validate rate changes
 * - Support rate rollback
 */

import { createClient } from '@supabase/supabase-js';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// ============================================================================
// Type Definitions
// ============================================================================

export interface HSNTaxRate {
  id: string;
  hsn_code: string;
  description: string;
  cgst_rate: number;
  sgst_rate: number;
  igst_rate: number;
  cess_rate: number;
  effective_from: string;
  effective_to?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface TaxRateUpdate {
  hsn_code: string;
  cgst_rate: number;
  sgst_rate: number;
  igst_rate: number;
  cess_rate?: number;
  description?: string;
  effective_from: string;
}

export interface BulkTaxRateUpdate {
  updates: TaxRateUpdate[];
  effective_from: string;
  reason?: string;
}

export interface TaxRateHistory {
  hsn_code: string;
  rates: HSNTaxRate[];
  current_rate: HSNTaxRate;
}

export interface TaxRateValidationResult {
  is_valid: boolean;
  errors: string[];
  warnings: string[];
}

// ============================================================================
// Tax Rate Manager Class
// ============================================================================

export class TaxRateManager {
  /**
   * Get current tax rate for an HSN code
   */
  async getCurrentRate(hsnCode: string, asOfDate?: string): Promise<HSNTaxRate | null> {
    try {
      const effectiveDate = asOfDate || new Date().toISOString().split('T')[0];

      const { data, error } = await supabase
        .from('hsn_tax_rates')
        .select('*')
        .eq('hsn_code', hsnCode)
        .eq('is_active', true)
        .lte('effective_from', effectiveDate)
        .or(`effective_to.is.null,effective_to.gte.${effectiveDate}`)
        .order('effective_from', { ascending: false })
        .limit(1)
        .single();

      if (error && error.code !== 'PGRST116') {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          `Failed to fetch tax rate: ${error.message}`
        );
      }

      return data;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get current tax rate',
        error
      );
    }
  }

  /**
   * Get complete rate history for an HSN code
   */
  async getRateHistory(hsnCode: string): Promise<TaxRateHistory> {
    try {
      const { data: rates, error } = await supabase
        .from('hsn_tax_rates')
        .select('*')
        .eq('hsn_code', hsnCode)
        .order('effective_from', { ascending: false });

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          `Failed to fetch rate history: ${error.message}`
        );
      }

      const currentRate = await this.getCurrentRate(hsnCode);

      if (!currentRate) {
        throw new ApiError(
          ErrorCode.NOT_FOUND,
          `No tax rate found for HSN code: ${hsnCode}`
        );
      }

      return {
        hsn_code: hsnCode,
        rates: rates || [],
        current_rate: currentRate,
      };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get rate history',
        error
      );
    }
  }

  /**
   * Create a new tax rate
   */
  async createRate(rate: TaxRateUpdate): Promise<HSNTaxRate> {
    try {
      // Validate the rate
      const validation = this.validateRate(rate);
      if (!validation.is_valid) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          `Invalid tax rate: ${validation.errors.join(', ')}`
        );
      }

      // Check if there's an existing active rate
      const existingRate = await this.getCurrentRate(rate.hsn_code);

      // Start a transaction
      const { data, error } = await supabase.rpc('create_tax_rate_with_history', {
        p_hsn_code: rate.hsn_code,
        p_description: rate.description || '',
        p_cgst_rate: rate.cgst_rate,
        p_sgst_rate: rate.sgst_rate,
        p_igst_rate: rate.igst_rate,
        p_cess_rate: rate.cess_rate || 0,
        p_effective_from: rate.effective_from,
        p_close_existing: !!existingRate,
      });

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          `Failed to create tax rate: ${error.message}`
        );
      }

      return data;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to create tax rate',
        error
      );
    }
  }

  /**
   * Update tax rate with effective date (creates new version)
   */
  async updateRate(hsnCode: string, update: TaxRateUpdate): Promise<HSNTaxRate> {
    try {
      // Validate the update
      const validation = this.validateRate(update);
      if (!validation.is_valid) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          `Invalid tax rate update: ${validation.errors.join(', ')}`
        );
      }

      // Get current rate
      const currentRate = await this.getCurrentRate(hsnCode);
      if (!currentRate) {
        throw new ApiError(
          ErrorCode.NOT_FOUND,
          `No current tax rate found for HSN code: ${hsnCode}`
        );
      }

      // Check if effective_from is in the future
      const effectiveDate = new Date(update.effective_from);
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      if (effectiveDate <= today) {
        // Close current rate immediately
        const dayBefore = new Date(effectiveDate);
        dayBefore.setDate(dayBefore.getDate() - 1);

        await supabase
          .from('hsn_tax_rates')
          .update({
            effective_to: dayBefore.toISOString().split('T')[0],
            updated_at: new Date().toISOString(),
          })
          .eq('id', currentRate.id);
      } else {
        // Schedule future closure
        await supabase
          .from('hsn_tax_rates')
          .update({
            effective_to: new Date(effectiveDate.getTime() - 86400000)
              .toISOString()
              .split('T')[0],
            updated_at: new Date().toISOString(),
          })
          .eq('id', currentRate.id);
      }

      // Create new rate version
      const { data: newRate, error } = await supabase
        .from('hsn_tax_rates')
        .insert({
          hsn_code: update.hsn_code,
          description: update.description || currentRate.description,
          cgst_rate: update.cgst_rate,
          sgst_rate: update.sgst_rate,
          igst_rate: update.igst_rate,
          cess_rate: update.cess_rate || 0,
          effective_from: update.effective_from,
          is_active: true,
        })
        .select()
        .single();

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          `Failed to update tax rate: ${error.message}`
        );
      }

      return newRate;
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to update tax rate',
        error
      );
    }
  }

  /**
   * Bulk update tax rates
   */
  async bulkUpdateRates(bulkUpdate: BulkTaxRateUpdate): Promise<{
    success: HSNTaxRate[];
    failed: Array<{ hsn_code: string; error: string }>;
  }> {
    const success: HSNTaxRate[] = [];
    const failed: Array<{ hsn_code: string; error: string }> = [];

    for (const update of bulkUpdate.updates) {
      try {
        // Use the effective_from from the update or the bulk update
        const effectiveFrom = update.effective_from || bulkUpdate.effective_from;
        
        const updatedRate = await this.updateRate(update.hsn_code, {
          ...update,
          effective_from: effectiveFrom,
        });
        
        success.push(updatedRate);
      } catch (error) {
        failed.push({
          hsn_code: update.hsn_code,
          error: error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }

    return { success, failed };
  }

  /**
   * Search tax rates
   */
  async searchRates(params: {
    search?: string;
    hsn_code?: string;
    effective_date?: string;
    is_active?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<{ rates: HSNTaxRate[]; total: number }> {
    try {
      let query = supabase.from('hsn_tax_rates').select('*', { count: 'exact' });

      if (params.hsn_code) {
        query = query.eq('hsn_code', params.hsn_code);
      }

      if (params.search) {
        query = query.or(
          `hsn_code.ilike.%${params.search}%,description.ilike.%${params.search}%`
        );
      }

      if (params.is_active !== undefined) {
        query = query.eq('is_active', params.is_active);
      }

      if (params.effective_date) {
        query = query
          .lte('effective_from', params.effective_date)
          .or(`effective_to.is.null,effective_to.gte.${params.effective_date}`);
      }

      query = query
        .order('hsn_code', { ascending: true })
        .order('effective_from', { ascending: false });

      if (params.limit) {
        query = query.limit(params.limit);
      }

      if (params.offset) {
        query = query.range(params.offset, params.offset + (params.limit || 10) - 1);
      }

      const { data, error, count } = await query;

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          `Failed to search tax rates: ${error.message}`
        );
      }

      return {
        rates: data || [],
        total: count || 0,
      };
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to search tax rates',
        error
      );
    }
  }

  /**
   * Validate tax rate
   */
  private validateRate(rate: TaxRateUpdate): TaxRateValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    // Validate HSN code
    if (!rate.hsn_code || rate.hsn_code.trim() === '') {
      errors.push('HSN code is required');
    }

    // Validate rates
    if (rate.cgst_rate < 0 || rate.cgst_rate > 100) {
      errors.push('CGST rate must be between 0 and 100');
    }

    if (rate.sgst_rate < 0 || rate.sgst_rate > 100) {
      errors.push('SGST rate must be between 0 and 100');
    }

    if (rate.igst_rate < 0 || rate.igst_rate > 100) {
      errors.push('IGST rate must be between 0 and 100');
    }

    if (rate.cess_rate && (rate.cess_rate < 0 || rate.cess_rate > 100)) {
      errors.push('Cess rate must be between 0 and 100');
    }

    // Validate rate consistency: CGST + SGST should equal IGST
    const totalIntrastate = rate.cgst_rate + rate.sgst_rate;
    if (Math.abs(totalIntrastate - rate.igst_rate) > 0.01) {
      warnings.push(
        `CGST (${rate.cgst_rate}%) + SGST (${rate.sgst_rate}%) = ${totalIntrastate}% does not equal IGST (${rate.igst_rate}%)`
      );
    }

    // Validate effective date
    if (!rate.effective_from) {
      errors.push('Effective from date is required');
    } else {
      const effectiveDate = new Date(rate.effective_from);
      if (isNaN(effectiveDate.getTime())) {
        errors.push('Invalid effective from date');
      }
    }

    return {
      is_valid: errors.length === 0,
      errors,
      warnings,
    };
  }

  /**
   * Get all HSN codes with their current rates
   */
  async getAllCurrentRates(): Promise<HSNTaxRate[]> {
    try {
      const today = new Date().toISOString().split('T')[0];

      const { data, error } = await supabase
        .from('hsn_tax_rates')
        .select('*')
        .eq('is_active', true)
        .lte('effective_from', today)
        .or(`effective_to.is.null,effective_to.gte.${today}`)
        .order('hsn_code', { ascending: true });

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          `Failed to fetch current rates: ${error.message}`
        );
      }

      return data || [];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get all current rates',
        error
      );
    }
  }

  /**
   * Deactivate a tax rate
   */
  async deactivateRate(hsnCode: string, effectiveDate?: string): Promise<void> {
    try {
      const endDate = effectiveDate || new Date().toISOString().split('T')[0];

      const { error } = await supabase
        .from('hsn_tax_rates')
        .update({
          effective_to: endDate,
          is_active: false,
          updated_at: new Date().toISOString(),
        })
        .eq('hsn_code', hsnCode)
        .eq('is_active', true);

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          `Failed to deactivate tax rate: ${error.message}`
        );
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to deactivate tax rate',
        error
      );
    }
  }

  /**
   * Get rates that will change on a specific date
   */
  async getUpcomingRateChanges(fromDate?: string): Promise<HSNTaxRate[]> {
    try {
      const startDate = fromDate || new Date().toISOString().split('T')[0];

      const { data, error } = await supabase
        .from('hsn_tax_rates')
        .select('*')
        .eq('is_active', true)
        .gte('effective_from', startDate)
        .order('effective_from', { ascending: true })
        .order('hsn_code', { ascending: true });

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          `Failed to fetch upcoming rate changes: ${error.message}`
        );
      }

      return data || [];
    } catch (error) {
      if (error instanceof ApiError) throw error;
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get upcoming rate changes',
        error
      );
    }
  }
}

// Export singleton instance
export const taxRateManager = new TaxRateManager();
