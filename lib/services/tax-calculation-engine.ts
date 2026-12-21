/**
 * Tax Calculation Engine
 * 
 * Enhanced tax calculation service with state-wise logic, reverse charge mechanism,
 * and SEZ zero-rated supply rules.
 * 
 * Requirements: 3.2, 3.3, 3.5, 3.6
 * 
 * Features:
 * - Auto-determine intrastate (CGST+SGST) vs interstate (IGST)
 * - Apply correct GST rates based on HSN code and destination state
 * - Handle reverse charge mechanism
 * - Support SEZ zero-rated supply rules
 * - State-specific cess calculation (e.g., Kerala Flood Cess)
 */

import { createClient as createSessionClient } from '@/lib/supabase';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

const supabase = createSessionClient();

// ============================================================================
// Type Definitions
// ============================================================================

export interface StateTaxRule {
  id: string;
  state_code: string;
  state_name: string;
  country_code: string;
  cgst_applicable: boolean;
  sgst_applicable: boolean;
  igst_applicable: boolean;
  cess_applicable: boolean;
  cess_rate: number;
  special_rules: Record<string, any>;
  is_active: boolean;
}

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
}

export interface TaxCalculationInput {
  // Transaction details
  taxable_amount: number;
  hsn_code?: string;
  
  // Location details
  seller_state_code: string;
  buyer_state_code: string;
  place_of_supply?: string; // For services
  
  // Special scenarios
  is_reverse_charge?: boolean;
  is_sez?: boolean;
  is_export?: boolean;
  
  // Optional overrides
  override_gst_rate?: number;
  override_cess_rate?: number;
  
  // Transaction date for rate lookup
  transaction_date?: string;
}

export interface TaxCalculationResult {
  // Supply type
  supply_type: 'intrastate' | 'interstate';
  is_reverse_charge: boolean;
  is_sez: boolean;
  is_export: boolean;
  
  // Amounts
  taxable_amount: number;
  
  // CGST
  cgst_rate: number;
  cgst_amount: number;
  
  // SGST
  sgst_rate: number;
  sgst_amount: number;
  
  // IGST
  igst_rate: number;
  igst_amount: number;
  
  // Cess
  cess_rate: number;
  cess_amount: number;
  
  // Totals
  total_tax_amount: number;
  total_amount: number;
  
  // Metadata
  hsn_code?: string;
  seller_state: string;
  buyer_state: string;
  place_of_supply: string;
  
  // Tax liability
  tax_liability_on: 'seller' | 'buyer';
  
  // Calculation notes
  notes: string[];
}

export interface PlaceOfSupplyRule {
  transaction_type: 'goods' | 'services';
  determination_basis: string;
  place_of_supply: string;
}

// ============================================================================
// Tax Calculation Engine Class
// ============================================================================

export class TaxCalculationEngine {
  private stateTaxRulesCache: Map<string, StateTaxRule> = new Map();
  private hsnTaxRatesCache: Map<string, HSNTaxRate> = new Map();
  private cacheExpiry: number = 0;
  private readonly CACHE_TTL = 3600000; // 1 hour in milliseconds

  /**
   * Calculate tax for a transaction
   * Requirement 3.2: Auto-determine intrastate vs interstate and apply correct rates
   */
  async calculateTax(input: TaxCalculationInput): Promise<TaxCalculationResult> {
    try {
      // Validate input
      this.validateInput(input);

      // Refresh cache if needed
      await this.refreshCacheIfNeeded();

      // Determine place of supply
      const placeOfSupply = input.place_of_supply || input.buyer_state_code;

      // Determine supply type (intrastate vs interstate)
      const supplyType = this.determineSupplyType(
        input.seller_state_code,
        placeOfSupply
      );

      // Handle special scenarios
      if (input.is_export) {
        return this.calculateExportTax(input, supplyType, placeOfSupply);
      }

      if (input.is_sez) {
        return this.calculateSEZTax(input, supplyType, placeOfSupply);
      }

      // Get applicable tax rates
      const taxRates = await this.getApplicableTaxRates(
        input.hsn_code,
        input.transaction_date,
        input.override_gst_rate
      );

      // Get state-specific rules
      const sellerStateRules = await this.getStateTaxRules(input.seller_state_code);
      const buyerStateRules = await this.getStateTaxRules(input.buyer_state_code);

      // Calculate tax based on supply type
      let result: TaxCalculationResult;

      if (supplyType === 'intrastate') {
        result = this.calculateIntrastateTax(
          input,
          taxRates,
          sellerStateRules,
          placeOfSupply
        );
      } else {
        result = this.calculateInterstateTax(
          input,
          taxRates,
          sellerStateRules,
          buyerStateRules,
          placeOfSupply
        );
      }

      // Handle reverse charge mechanism
      if (input.is_reverse_charge) {
        result.is_reverse_charge = true;
        result.tax_liability_on = 'buyer';
        result.notes.push('Reverse charge mechanism applicable - tax liability on buyer');
      }

      return result;
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to calculate tax',
        { error: error instanceof Error ? error.message : 'Unknown error' }
      );
    }
  }

  /**
   * Validate input parameters
   */
  private validateInput(input: TaxCalculationInput): void {
    if (!input.taxable_amount || input.taxable_amount < 0) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Invalid taxable amount'
      );
    }

    if (!input.seller_state_code) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Seller state code is required'
      );
    }

    if (!input.buyer_state_code) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Buyer state code is required'
      );
    }
  }

  /**
   * Refresh cache if expired
   */
  private async refreshCacheIfNeeded(): Promise<void> {
    const now = Date.now();
    if (now > this.cacheExpiry) {
      await this.loadStateTaxRules();
      await this.loadHSNTaxRates();
      this.cacheExpiry = now + this.CACHE_TTL;
    }
  }

  /**
   * Load state tax rules into cache
   */
  /**
   * Load state-specific cess rules, if any are configured.
   *
   * NOT fatal when absent. `state_tax_rules` is declared in sql/ but was never deployed, so
   * this threw and took initialize() — and therefore the entire engine — down with it.
   *
   * A state-specific cess on top of GST is the exception, not the rule. No configured rules
   * correctly means no additional cess, which getStateTaxRules() below now returns.
   */
  private async loadStateTaxRules(): Promise<void> {
    this.stateTaxRulesCache.clear();

    try {
      const { data, error } = await supabase
        .from('state_tax_rules')
        .select('*')
        .eq('is_active', true);

      if (error) {
        console.warn(
          '[tax] state_tax_rules is unavailable; proceeding with no state-specific cess.',
          error.message
        );
        return;
      }

      data?.forEach((rule: StateTaxRule) => {
        this.stateTaxRulesCache.set(rule.state_code, rule);
      });
    } catch (error) {
      console.warn('[tax] Could not load state tax rules:', error);
    }
  }

  /**
   * Load HSN tax rates into cache
   */
  /**
   * Load HSN rates from erp_hsn_codes.
   *
   * Repointed from `hsn_tax_rates`, which is declared in sql/tax_management_migration.sql
   * but was never deployed — so this query failed on every call. The master now lives in
   * erp_hsn_codes (migration 20260916000007) as a single total rate per code, which this
   * splits into CGST/SGST halves for the intrastate case.
   */
  private async loadHSNTaxRates(): Promise<void> {
    const { data, error } = await supabase
      .from('erp_hsn_codes')
      .select('code, description, tax_rate, effective_from');

    if (error) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to load HSN tax rates from erp_hsn_codes',
        { error: error.message }
      );
    }

    this.hsnTaxRatesCache.clear();
    data?.forEach((row: any) => {
      const total = Number(row.tax_rate);
      this.hsnTaxRatesCache.set(row.code, {
        id: row.code,
        hsn_code: row.code,
        description: row.description,
        // A single total is stored; the halves are derived. Keeping them consistent here
        // is what stops a caller seeing cgst + sgst that does not equal igst.
        cgst_rate: total / 2,
        sgst_rate: total / 2,
        igst_rate: total,
        cess_rate: 0,
        effective_from: row.effective_from,
        is_active: true,
      } as HSNTaxRate);
    });
  }

  /**
   * Determine supply type based on seller and buyer locations
   * Requirement 3.2: Auto-determine intrastate (CGST+SGST) vs interstate (IGST)
   */
  private determineSupplyType(
    sellerState: string,
    placeOfSupply: string
  ): 'intrastate' | 'interstate' {
    return sellerState === placeOfSupply ? 'intrastate' : 'interstate';
  }

  /**
   * Get applicable tax rates for HSN code
   * Requirement 3.3: Apply correct GST rates based on HSN code
   */
  private async getApplicableTaxRates(
    hsnCode?: string,
    transactionDate?: string,
    overrideRate?: number
  ): Promise<HSNTaxRate> {
    // If override rate is provided, use it
    if (overrideRate !== undefined) {
      return {
        id: 'override',
        hsn_code: hsnCode || '0000',
        description: 'Override rate',
        cgst_rate: overrideRate / 2,
        sgst_rate: overrideRate / 2,
        igst_rate: overrideRate,
        cess_rate: 0,
        effective_from: transactionDate || new Date().toISOString(),
        is_active: true
      };
    }

    // If no HSN code, use default (0% rate)
    if (!hsnCode) {
      return {
        id: 'default',
        hsn_code: '0000',
        description: 'Default rate',
        cgst_rate: 0,
        sgst_rate: 0,
        igst_rate: 0,
        cess_rate: 0,
        effective_from: transactionDate || new Date().toISOString(),
        is_active: true
      };
    }

    // Try to get from cache
    const cachedRate = this.hsnTaxRatesCache.get(hsnCode);
    if (cachedRate) {
      return cachedRate;
    }

    // Query database for specific HSN code
    const txnDate = transactionDate || new Date().toISOString().split('T')[0];
    const { data, error } = await supabase
      .from('erp_hsn_codes')
      .select('code, description, tax_rate, effective_from')
      .eq('code', hsnCode)
      .lte('effective_from', txnDate)
      .maybeSingle();

    if (error || !data) {
      // NO hardcoded fallback.
      //
      // This previously returned cgst 9 / sgst 9 / igst 18 for any unknown code. Because
      // `hsn_tax_rates` did not exist, `error` was ALWAYS set — so this engine answered 18%
      // for every HSN code ever passed to it, and /api/tax/calculate,
      // /api/tax/calculate-bulk and /api/tax/validate all inherited that. Post-GST-2.0 most
      // of a grocery catalogue is 5%, so it was silently wrong nearly everywhere.
      //
      // Failing loudly is the correct behaviour: a missing rate that blocks a calculation
      // is recoverable, a wrong rate that reaches an issued invoice is not.
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        `No GST rate is configured for HSN ${hsnCode}. Add it to erp_hsn_codes, or pass an ` +
          'explicit rate on the line.',
        { hsn_code: hsnCode, transaction_date: txnDate }
      );
    }

    const total = Number(data.tax_rate);

    return {
      id: data.code,
      hsn_code: data.code,
      description: data.description,
      cgst_rate: total / 2,
      sgst_rate: total / 2,
      igst_rate: total,
      cess_rate: 0,
      effective_from: data.effective_from,
      is_active: true,
    } as HSNTaxRate;
  }

  /**
   * Get state tax rules
   */
  private async getStateTaxRules(stateCode: string): Promise<StateTaxRule> {
    // Try cache first
    const cachedRule = this.stateTaxRulesCache.get(stateCode);
    if (cachedRule) {
      return cachedRule;
    }

    // Query database
    const { data, error } = await supabase
      .from('state_tax_rules')
      .select('*')
      .eq('state_code', stateCode)
      .eq('is_active', true)
      .maybeSingle();

    if (error || !data) {
      // A neutral rule, not a throw. Previously this raised NOT_FOUND for every state,
      // because the table does not exist — so no tax calculation could complete at all.
      //
      // `cess_applicable: false` is the correct default: only a handful of states have ever
      // levied a cess on top of GST, and calculateIntrastateTax() adds nothing when this is
      // false. The state name falls back to the code so the invoice note stays readable.
      const neutral: StateTaxRule = {
        state_code: stateCode,
        state_name: stateCode,
        cess_applicable: false,
        cess_rate: 0,
        is_active: true,
      } as StateTaxRule;

      this.stateTaxRulesCache.set(stateCode, neutral);
      return neutral;
    }

    return data as StateTaxRule;
  }

  /**
   * Calculate intrastate tax (CGST + SGST)
   * Requirement 3.2: Apply CGST+SGST for intrastate transactions
   */
  private calculateIntrastateTax(
    input: TaxCalculationInput,
    taxRates: HSNTaxRate,
    stateRules: StateTaxRule,
    placeOfSupply: string
  ): TaxCalculationResult {
    const notes: string[] = [];
    
    // Calculate CGST and SGST
    const cgstRate = taxRates.cgst_rate;
    const sgstRate = taxRates.sgst_rate;
    const cgstAmount = this.roundAmount((input.taxable_amount * cgstRate) / 100);
    const sgstAmount = this.roundAmount((input.taxable_amount * sgstRate) / 100);

    // Calculate cess if applicable
    let cessRate = input.override_cess_rate !== undefined 
      ? input.override_cess_rate 
      : taxRates.cess_rate;
    
    // Add state-specific cess (e.g., Kerala Flood Cess)
    if (stateRules.cess_applicable && stateRules.cess_rate > 0) {
      cessRate += stateRules.cess_rate;
      notes.push(`State-specific cess applied: ${stateRules.cess_rate}% (${stateRules.state_name})`);
    }

    const cessAmount = this.roundAmount((input.taxable_amount * cessRate) / 100);

    const totalTaxAmount = cgstAmount + sgstAmount + cessAmount;
    const totalAmount = input.taxable_amount + totalTaxAmount;

    notes.push(`Intrastate supply within ${stateRules.state_name}`);
    notes.push(`CGST @ ${cgstRate}% + SGST @ ${sgstRate}% = ${cgstRate + sgstRate}%`);

    return {
      supply_type: 'intrastate',
      is_reverse_charge: input.is_reverse_charge || false,
      is_sez: false,
      is_export: false,
      taxable_amount: input.taxable_amount,
      cgst_rate: cgstRate,
      cgst_amount: cgstAmount,
      sgst_rate: sgstRate,
      sgst_amount: sgstAmount,
      igst_rate: 0,
      igst_amount: 0,
      cess_rate: cessRate,
      cess_amount: cessAmount,
      total_tax_amount: totalTaxAmount,
      total_amount: totalAmount,
      hsn_code: taxRates.hsn_code,
      seller_state: input.seller_state_code,
      buyer_state: input.buyer_state_code,
      place_of_supply: placeOfSupply,
      tax_liability_on: 'seller',
      notes
    };
  }

  /**
   * Calculate interstate tax (IGST)
   * Requirement 3.2: Apply IGST for interstate transactions
   */
  private calculateInterstateTax(
    input: TaxCalculationInput,
    taxRates: HSNTaxRate,
    sellerStateRules: StateTaxRule,
    buyerStateRules: StateTaxRule,
    placeOfSupply: string
  ): TaxCalculationResult {
    const notes: string[] = [];
    
    // Calculate IGST
    const igstRate = taxRates.igst_rate;
    const igstAmount = this.roundAmount((input.taxable_amount * igstRate) / 100);

    // Calculate cess if applicable
    const cessRate = input.override_cess_rate !== undefined 
      ? input.override_cess_rate 
      : taxRates.cess_rate;
    const cessAmount = this.roundAmount((input.taxable_amount * cessRate) / 100);

    const totalTaxAmount = igstAmount + cessAmount;
    const totalAmount = input.taxable_amount + totalTaxAmount;

    notes.push(`Interstate supply from ${sellerStateRules.state_name} to ${buyerStateRules.state_name}`);
    notes.push(`IGST @ ${igstRate}%`);

    // Check for special state rules
    if (buyerStateRules.special_rules && Object.keys(buyerStateRules.special_rules).length > 0) {
      notes.push(`Special rules applicable for ${buyerStateRules.state_name}`);
    }

    return {
      supply_type: 'interstate',
      is_reverse_charge: input.is_reverse_charge || false,
      is_sez: false,
      is_export: false,
      taxable_amount: input.taxable_amount,
      cgst_rate: 0,
      cgst_amount: 0,
      sgst_rate: 0,
      sgst_amount: 0,
      igst_rate: igstRate,
      igst_amount: igstAmount,
      cess_rate: cessRate,
      cess_amount: cessAmount,
      total_tax_amount: totalTaxAmount,
      total_amount: totalAmount,
      hsn_code: taxRates.hsn_code,
      seller_state: input.seller_state_code,
      buyer_state: input.buyer_state_code,
      place_of_supply: placeOfSupply,
      tax_liability_on: 'seller',
      notes
    };
  }

  /**
   * Calculate tax for export transactions
   * Requirement 3.6: Handle export scenarios (zero-rated)
   */
  private calculateExportTax(
    input: TaxCalculationInput,
    supplyType: 'intrastate' | 'interstate',
    placeOfSupply: string
  ): TaxCalculationResult {
    const notes: string[] = [];
    notes.push('Export supply - zero-rated');
    notes.push('No GST applicable on exports');

    return {
      supply_type: supplyType,
      is_reverse_charge: false,
      is_sez: false,
      is_export: true,
      taxable_amount: input.taxable_amount,
      cgst_rate: 0,
      cgst_amount: 0,
      sgst_rate: 0,
      sgst_amount: 0,
      igst_rate: 0,
      igst_amount: 0,
      cess_rate: 0,
      cess_amount: 0,
      total_tax_amount: 0,
      total_amount: input.taxable_amount,
      hsn_code: input.hsn_code,
      seller_state: input.seller_state_code,
      buyer_state: input.buyer_state_code,
      place_of_supply: placeOfSupply,
      tax_liability_on: 'seller',
      notes
    };
  }

  /**
   * Calculate tax for SEZ transactions
   * Requirement 3.6: Support SEZ zero-rated supply rules
   */
  private calculateSEZTax(
    input: TaxCalculationInput,
    supplyType: 'intrastate' | 'interstate',
    placeOfSupply: string
  ): TaxCalculationResult {
    const notes: string[] = [];
    notes.push('Supply to SEZ - zero-rated');
    notes.push('No GST applicable on supplies to SEZ');
    notes.push('Ensure proper SEZ documentation is maintained');

    return {
      supply_type: supplyType,
      is_reverse_charge: false,
      is_sez: true,
      is_export: false,
      taxable_amount: input.taxable_amount,
      cgst_rate: 0,
      cgst_amount: 0,
      sgst_rate: 0,
      sgst_amount: 0,
      igst_rate: 0,
      igst_amount: 0,
      cess_rate: 0,
      cess_amount: 0,
      total_tax_amount: 0,
      total_amount: input.taxable_amount,
      hsn_code: input.hsn_code,
      seller_state: input.seller_state_code,
      buyer_state: input.buyer_state_code,
      place_of_supply: placeOfSupply,
      tax_liability_on: 'seller',
      notes
    };
  }

  /**
   * Round amount to 2 decimal places
   */
  private roundAmount(amount: number): number {
    return Math.round(amount * 100) / 100;
  }

  /**
   * Determine place of supply for services
   * Requirement 3.7: Track Place of Supply (PoS) rules for services
   */
  async determinePlaceOfSupply(
    transactionType: 'goods' | 'services',
    sellerState: string,
    buyerState: string,
    buyerLocation?: string
  ): Promise<PlaceOfSupplyRule> {
    if (transactionType === 'goods') {
      // For goods, place of supply is where goods are delivered
      return {
        transaction_type: 'goods',
        determination_basis: 'Delivery location',
        place_of_supply: buyerState
      };
    }

    // For services, place of supply depends on buyer location
    // If buyer is registered, place of supply is buyer's location
    // If buyer is unregistered, place of supply is where service is performed
    return {
      transaction_type: 'services',
      determination_basis: 'Buyer location (registered)',
      place_of_supply: buyerLocation || buyerState
    };
  }

  /**
   * Validate reverse charge applicability
   * Requirement 3.5: Handle reverse charge mechanism
   */
  isReverseChargeApplicable(
    serviceCategory: string,
    sellerRegistered: boolean,
    buyerRegistered: boolean
  ): boolean {
    // Reverse charge categories as per GST rules
    const reverseChargeCategories = [
      'GTA', // Goods Transport Agency
      'ADVOCATE', // Advocate services
      'SPONSORSHIP', // Sponsorship services
      'RECOVERY_AGENT', // Recovery agent services
      'DIRECTOR', // Director services
      'INSURANCE_AGENT', // Insurance agent services
    ];

    // Reverse charge applies when:
    // 1. Service is in reverse charge category
    // 2. Seller is unregistered and buyer is registered
    if (reverseChargeCategories.includes(serviceCategory.toUpperCase())) {
      return true;
    }

    if (!sellerRegistered && buyerRegistered) {
      return true;
    }

    return false;
  }

  /**
   * Calculate tax for multiple line items
   */
  async calculateTaxForLineItems(
    lineItems: Array<TaxCalculationInput>
  ): Promise<TaxCalculationResult[]> {
    const results: TaxCalculationResult[] = [];

    for (const item of lineItems) {
      const result = await this.calculateTax(item);
      results.push(result);
    }

    return results;
  }

  /**
   * Get tax summary for multiple line items
   */
  async getTaxSummary(
    lineItems: Array<TaxCalculationInput>
  ): Promise<{
    total_taxable_amount: number;
    total_cgst: number;
    total_sgst: number;
    total_igst: number;
    total_cess: number;
    total_tax: number;
    total_amount: number;
    line_items: TaxCalculationResult[];
  }> {
    const results = await this.calculateTaxForLineItems(lineItems);

    const summary = results.reduce(
      (acc, result) => ({
        total_taxable_amount: acc.total_taxable_amount + result.taxable_amount,
        total_cgst: acc.total_cgst + result.cgst_amount,
        total_sgst: acc.total_sgst + result.sgst_amount,
        total_igst: acc.total_igst + result.igst_amount,
        total_cess: acc.total_cess + result.cess_amount,
        total_tax: acc.total_tax + result.total_tax_amount,
        total_amount: acc.total_amount + result.total_amount,
        line_items: [...acc.line_items, result]
      }),
      {
        total_taxable_amount: 0,
        total_cgst: 0,
        total_sgst: 0,
        total_igst: 0,
        total_cess: 0,
        total_tax: 0,
        total_amount: 0,
        line_items: [] as TaxCalculationResult[]
      }
    );

    return summary;
  }
}

// ============================================================================
// Export singleton instance
// ============================================================================

export const taxCalculationEngine = new TaxCalculationEngine(); 