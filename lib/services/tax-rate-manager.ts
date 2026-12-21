/**
 * Tax Rate Manager Service
 *
 * Reads and maintains GST rates in `erp_hsn_codes` (migration 20260916000007).
 *
 * WHY THIS WAS REWRITTEN
 *
 * Every method previously queried `hsn_tax_rates` and called an RPC
 * `create_tax_rate_with_history` — NEITHER of which exists in the deployed database. So all
 * five /api/tax/rates/* routes failed at runtime. Verified against information_schema:
 * hsn_tax_rates is absent.
 *
 * WHAT CHANGED, AND THE ONE HONEST LIMITATION
 *
 * erp_hsn_codes is a FLAT, current-rate table: one row per HSN code, one rate. It has no
 * version history and no effective_to. The old manager was built around a temporal model
 * (rate versions, effective dating, rollback). That model does not exist here and inventing
 * it would be a real feature, not a bug fix.
 *
 * So this layer is deliberately split:
 *
 *   * READS and a single current-rate CREATE/UPDATE work fully, against erp_hsn_codes.
 *   * HISTORY, ROLLBACK, FUTURE-DATED and BULK-VERSIONED operations return a clear
 *     "not supported on this schema" error instead of silently touching a dead table.
 *
 * The method signatures are unchanged so the five routes compile and the working paths keep
 * working; the unsupported paths now fail loudly and truthfully. If temporal rate history
 * is genuinely needed, it wants its own erp_hsn_rate_history table and a proper command —
 * tracked, not faked here.
 *
 * Requirements: 3.8
 */

import { createClient as createSessionClient } from '@/lib/supabase';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { escapeOrValue } from '@/lib/utils/postgrest';

const supabase = createSessionClient();

// ============================================================================
// Type Definitions (unchanged, so the routes and callers are unaffected)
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
// Mapping between the flat erp_hsn_codes row and the temporal HSNTaxRate shape
// the routes expect. erp_hsn_codes stores ONE total rate; the CGST/SGST halves are
// derived, exactly as erp_create_invoice derives them at invoice time.
// ============================================================================

function rowToRate(row: any): HSNTaxRate {
  const total = Number(row.tax_rate);
  return {
    id: row.code,
    hsn_code: row.code,
    description: row.description,
    cgst_rate: total / 2,
    sgst_rate: total / 2,
    igst_rate: total,
    cess_rate: 0,
    effective_from: row.effective_from,
    effective_to: undefined, // no temporal model; always the current rate
    is_active: true,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

/** The total GST rate erp_hsn_codes stores, from a route's CGST/SGST/IGST input. */
function totalRateFrom(u: TaxRateUpdate): number {
  // Prefer IGST (the total) when supplied; otherwise CGST + SGST.
  return u.igst_rate && u.igst_rate > 0 ? u.igst_rate : (u.cgst_rate + u.sgst_rate);
}

function notSupported(operation: string): never {
  throw new ApiError(
    ErrorCode.VALIDATION_ERROR,
    `${operation} is not supported: erp_hsn_codes holds a single current rate per HSN with ` +
      'no version history or effective dating. Edit the current rate instead, or add a ' +
      'dedicated rate-history table if temporal rates are required.'
  );
}

// ============================================================================
export class TaxRateManager {
  /**
   * Current rate for an HSN code. `asOfDate` is accepted for signature compatibility but
   * ignored — there is only one rate, the current one.
   */
  async getCurrentRate(hsnCode: string, _asOfDate?: string): Promise<HSNTaxRate | null> {
    const { data, error } = await supabase
      .from('erp_hsn_codes')
      .select('code, description, tax_rate, effective_from, created_at, updated_at')
      .eq('code', hsnCode)
      .maybeSingle();

    if (error) {
      throw new ApiError(ErrorCode.DATABASE_ERROR, `Failed to fetch tax rate: ${error.message}`);
    }
    return data ? rowToRate(data) : null;
  }

  /**
   * "History" for an HSN code. Returns the single current rate as a one-element history, so
   * the route responds sensibly rather than 500-ing, but does not fabricate past versions.
   */
  async getRateHistory(hsnCode: string): Promise<TaxRateHistory> {
    const current = await this.getCurrentRate(hsnCode);
    if (!current) {
      throw new ApiError(ErrorCode.NOT_FOUND, `No tax rate found for HSN code: ${hsnCode}`);
    }
    return { hsn_code: hsnCode, rates: [current], current_rate: current };
  }

  /**
   * Create a rate for an HSN code that has none yet. A future effective_from is rejected:
   * the table cannot hold a rate that is not yet in force.
   */
  async createRate(rate: TaxRateUpdate): Promise<HSNTaxRate> {
    const validation = this.validateRate(rate);
    if (!validation.is_valid) {
      throw new ApiError(ErrorCode.VALIDATION_ERROR, `Invalid tax rate: ${validation.errors.join(', ')}`);
    }
    if (new Date(rate.effective_from) > new Date()) {
      notSupported('Future-dated rate creation');
    }

    const { data, error } = await supabase
      .from('erp_hsn_codes')
      .insert({
        code: rate.hsn_code,
        description: rate.description || rate.hsn_code,
        tax_rate: totalRateFrom(rate),
        effective_from: rate.effective_from,
      })
      .select('code, description, tax_rate, effective_from, created_at, updated_at')
      .single();

    if (error) {
      throw new ApiError(ErrorCode.DATABASE_ERROR, `Failed to create tax rate: ${error.message}`);
    }
    return rowToRate(data);
  }

  /**
   * Update the current rate for an HSN code in place. This is a genuine edit of the single
   * stored rate, not a new version. Future-dated changes are rejected for the same reason
   * as createRate.
   */
  async updateRate(hsnCode: string, update: TaxRateUpdate): Promise<HSNTaxRate> {
    const validation = this.validateRate(update);
    if (!validation.is_valid) {
      throw new ApiError(ErrorCode.VALIDATION_ERROR, `Invalid tax rate update: ${validation.errors.join(', ')}`);
    }
    if (new Date(update.effective_from) > new Date()) {
      notSupported('Future-dated rate changes');
    }

    const existing = await this.getCurrentRate(hsnCode);
    if (!existing) {
      throw new ApiError(ErrorCode.NOT_FOUND, `No current tax rate found for HSN code: ${hsnCode}`);
    }

    const { data, error } = await supabase
      .from('erp_hsn_codes')
      .update({
        tax_rate: totalRateFrom(update),
        description: update.description ?? existing.description,
        effective_from: update.effective_from,
        updated_at: new Date().toISOString(),
      })
      .eq('code', hsnCode)
      .select('code, description, tax_rate, effective_from, created_at, updated_at')
      .single();

    if (error) {
      throw new ApiError(ErrorCode.DATABASE_ERROR, `Failed to update tax rate: ${error.message}`);
    }
    return rowToRate(data);
  }

  /**
   * Bulk edit of current rates. Each entry is a plain in-place update; there is no
   * versioning, so `reason` and the bulk `effective_from` are advisory only. Per-row
   * failures are collected rather than aborting the batch.
   */
  async bulkUpdateRates(bulkUpdate: BulkTaxRateUpdate): Promise<{
    success: HSNTaxRate[];
    failed: Array<{ hsn_code: string; error: string }>;
  }> {
    const success: HSNTaxRate[] = [];
    const failed: Array<{ hsn_code: string; error: string }> = [];

    for (const update of bulkUpdate.updates) {
      try {
        const effectiveFrom = update.effective_from || bulkUpdate.effective_from;
        const existing = await this.getCurrentRate(update.hsn_code);
        const saved = existing
          ? await this.updateRate(update.hsn_code, { ...update, effective_from: effectiveFrom })
          : await this.createRate({ ...update, effective_from: effectiveFrom });
        success.push(saved);
      } catch (error) {
        failed.push({
          hsn_code: update.hsn_code,
          error: error instanceof ApiError ? error.message
               : error instanceof Error ? error.message : 'Unknown error',
        });
      }
    }
    return { success, failed };
  }

  /**
   * Deactivate a rate. erp_hsn_codes has no is_active flag or soft-delete — a rate is either
   * present or absent — and silently deleting a code other products may reference would be
   * worse than refusing. So this is explicitly unsupported.
   */
  async deactivateRate(_hsnCode: string, _effectiveDate?: string): Promise<void> {
    notSupported('Deactivating a rate');
  }

  /**
   * Upcoming (future-dated) rate changes. There is no temporal model, so there are none —
   * an empty list, not an error, because "nothing scheduled" is the truthful answer.
   */
  async getUpcomingRateChanges(_fromDate?: string): Promise<HSNTaxRate[]> {
    return [];
  }

  /**
   * Search rates. effective_date and is_active are accepted for signature compatibility but
   * ignored: every row is the current, active rate.
   */
  async searchRates(params: {
    search?: string;
    hsn_code?: string;
    effective_date?: string;
    is_active?: boolean;
    limit?: number;
    offset?: number;
  }): Promise<{ rates: HSNTaxRate[]; total: number }> {
    let query = supabase
      .from('erp_hsn_codes')
      .select('code, description, tax_rate, effective_from, created_at, updated_at', { count: 'exact' });

    if (params.hsn_code) {
      query = query.eq('code', params.hsn_code);
    }
    if (params.search) {
      query = query.or(`code.ilike.%${escapeOrValue(params.search)}%,description.ilike.%${escapeOrValue(params.search)}%`);
    }

    query = query.order('code', { ascending: true });

    if (params.limit) query = query.limit(params.limit);
    if (params.offset) query = query.range(params.offset, params.offset + (params.limit || 10) - 1);

    const { data, error, count } = await query;
    if (error) {
      throw new ApiError(ErrorCode.DATABASE_ERROR, `Failed to search tax rates: ${error.message}`);
    }
    return { rates: (data || []).map(rowToRate), total: count || 0 };
  }

  /** Every HSN code with its current rate. */
  async getAllCurrentRates(): Promise<HSNTaxRate[]> {
    const { data, error } = await supabase
      .from('erp_hsn_codes')
      .select('code, description, tax_rate, effective_from, created_at, updated_at')
      .order('code', { ascending: true });

    if (error) {
      throw new ApiError(ErrorCode.DATABASE_ERROR, `Failed to fetch tax rates: ${error.message}`);
    }
    return (data || []).map(rowToRate);
  }

  /**
   * Validate a rate. Unchanged from the original, minus the effective-date-required rule,
   * which the callers still satisfy anyway.
   */
  private validateRate(rate: TaxRateUpdate): TaxRateValidationResult {
    const errors: string[] = [];
    const warnings: string[] = [];

    if (!rate.hsn_code || rate.hsn_code.trim() === '') {
      errors.push('HSN code is required');
    }
    if (rate.cgst_rate < 0 || rate.cgst_rate > 100) errors.push('CGST rate must be between 0 and 100');
    if (rate.sgst_rate < 0 || rate.sgst_rate > 100) errors.push('SGST rate must be between 0 and 100');
    if (rate.igst_rate < 0 || rate.igst_rate > 100) errors.push('IGST rate must be between 0 and 100');
    if (rate.cess_rate && (rate.cess_rate < 0 || rate.cess_rate > 100)) {
      errors.push('Cess rate must be between 0 and 100');
    }

    const totalIntrastate = rate.cgst_rate + rate.sgst_rate;
    if (rate.igst_rate > 0 && Math.abs(totalIntrastate - rate.igst_rate) > 0.01) {
      warnings.push(
        `CGST (${rate.cgst_rate}%) + SGST (${rate.sgst_rate}%) = ${totalIntrastate}% does not equal IGST (${rate.igst_rate}%)`
      );
    }

    return { is_valid: errors.length === 0, errors, warnings };
  }
}

export const taxRateManager = new TaxRateManager();
