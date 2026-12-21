/**
 * Tax Service
 * 
 * Comprehensive GST tax management including tax rates, HSN codes,
 * automatic tax calculations, GST reports (GSTR-1, GSTR-3B), and tax reconciliation.
 * 
 * Requirements: 8.8, 17.6
 */

import { createClient as createSessionClient } from '@/lib/supabase';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { escapeOrValue } from '@/lib/utils/postgrest';

const supabase = createSessionClient();

// ============================================================================
// Type Definitions
// ============================================================================

export interface TaxRate {
  id: string;
  company_id: string;
  tax_name: string;
  tax_type: 'GST' | 'CGST' | 'SGST' | 'IGST' | 'CESS';
  rate: number;
  description?: string;
  is_active: boolean;
  effective_from: string;
  effective_to?: string;
  created_at: string;
  updated_at: string;
}

export interface HSNCode {
  id: string;
  company_id: string;
  hsn_code: string;
  description: string;
  tax_rate_id?: string;
  default_gst_rate?: number;
  category?: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface TaxTransaction {
  id: string;
  company_id: string;
  transaction_date: string;
  transaction_type: 'sales' | 'purchase' | 'credit_note' | 'debit_note';
  reference_type: string;
  reference_id: string;
  reference_number?: string;
  party_id?: string;
  party_name?: string;
  party_gst_number?: string;
  party_state?: string;
  place_of_supply?: string;
  taxable_amount: number;
  cgst_rate: number;
  cgst_amount: number;
  sgst_rate: number;
  sgst_amount: number;
  igst_rate: number;
  igst_amount: number;
  cess_rate: number;
  cess_amount: number;
  total_tax_amount: number;
  total_amount: number;
  hsn_code?: string;
  is_reverse_charge: boolean;
  is_export: boolean;
  is_sez: boolean;
  gst_return_period?: string;
  is_filed: boolean;
  filed_at?: string;
  notes?: string;
  created_by?: string;
  created_at: string;
  updated_at: string;
}

export interface TaxReconciliation {
  id: string;
  company_id: string;
  reconciliation_period: string;
  reconciliation_date: string;
  book_sales_taxable: number;
  book_sales_cgst: number;
  book_sales_sgst: number;
  book_sales_igst: number;
  book_purchase_taxable: number;
  book_purchase_cgst: number;
  book_purchase_sgst: number;
  book_purchase_igst: number;
  gstr1_sales_taxable: number;
  gstr1_sales_cgst: number;
  gstr1_sales_sgst: number;
  gstr1_sales_igst: number;
  gstr3b_purchase_taxable: number;
  gstr3b_purchase_cgst: number;
  gstr3b_purchase_sgst: number;
  gstr3b_purchase_igst: number;
  variance_sales_taxable: number;
  variance_sales_tax: number;
  variance_purchase_taxable: number;
  variance_purchase_tax: number;
  status: 'draft' | 'reconciled' | 'filed';
  reconciled_by?: string;
  notes?: string;
  created_at: string;
  updated_at: string;
}

export interface GSTCalculationResult {
  taxable_amount: number;
  cgst_rate: number;
  cgst_amount: number;
  sgst_rate: number;
  sgst_amount: number;
  igst_rate: number;
  igst_amount: number;
  cess_rate: number;
  cess_amount: number;
  total_tax_amount: number;
  total_amount: number;
}

export interface GSTR1Report {
  period: string;
  b2b_invoices: Array<{
    gstin: string;
    party_name: string;
    invoice_number: string;
    invoice_date: string;
    invoice_value: number;
    place_of_supply: string;
    reverse_charge: string;
    invoice_type: string;
    taxable_value: number;
    igst_amount: number;
    cgst_amount: number;
    sgst_amount: number;
    cess_amount: number;
  }>;
  b2c_summary: Array<{
    place_of_supply: string;
    taxable_value: number;
    igst_amount: number;
    cgst_amount: number;
    sgst_amount: number;
    cess_amount: number;
  }>;
  summary: {
    total_taxable_value: number;
    total_igst: number;
    total_cgst: number;
    total_sgst: number;
    total_cess: number;
    total_tax: number;
  };
}

export interface GSTR3BReport {
  period: string;
  outward_supplies: {
    taxable_value: number;
    igst: number;
    cgst: number;
    sgst: number;
    cess: number;
  };
  inward_supplies: {
    taxable_value: number;
    igst: number;
    cgst: number;
    sgst: number;
    cess: number;
  };
  itc_available: {
    igst: number;
    cgst: number;
    sgst: number;
    cess: number;
  };
  net_tax_liability: {
    igst: number;
    cgst: number;
    sgst: number;
    cess: number;
    total: number;
  };
}

// ============================================================================
// Tax Service Class
// ============================================================================

export class TaxService {
  /**
   * Get all tax rates for a company
   * Requirement 8.8: GST rate configuration
   */
  async getTaxRates(
    companyId: string,
    filters?: {
      tax_type?: string;
      is_active?: boolean;
      effective_date?: string;
    }
  ): Promise<TaxRate[]> {
    try {
      let query = supabase
        .from('tax_rates')
        .select('*')
        .eq('company_id', companyId)
        .order('tax_name', { ascending: true });

      if (filters?.tax_type) {
        query = query.eq('tax_type', filters.tax_type);
      }

      if (filters?.is_active !== undefined) {
        query = query.eq('is_active', filters.is_active);
      }

      if (filters?.effective_date) {
        query = query
          .lte('effective_from', filters.effective_date)
          .or(`effective_to.is.null,effective_to.gte.${escapeOrValue(filters.effective_date)}`);
      }

      const { data, error } = await query;
      if (error) throw error;

      return data as TaxRate[];
    } catch (error) {
      console.error('Error fetching tax rates:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch tax rates', { error });
    }
  }

  /**
   * Create a new tax rate
   */
  async createTaxRate(input: Omit<TaxRate, 'id' | 'created_at' | 'updated_at'>): Promise<TaxRate> {
    try {
      const { data, error } = await supabase
        .from('tax_rates')
        .insert(input)
        .select()
        .single();

      if (error) throw error;
      return data as TaxRate;
    } catch (error) {
      console.error('Error creating tax rate:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to create tax rate', { error });
    }
  }

  /**
   * Update a tax rate
   */
  async updateTaxRate(id: string, updates: Partial<TaxRate>): Promise<TaxRate> {
    try {
      const { data, error } = await supabase
        .from('tax_rates')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data as TaxRate;
    } catch (error) {
      console.error('Error updating tax rate:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to update tax rate', { error });
    }
  }

  /**
   * Get all HSN codes for a company
   * Requirement 8.8: HSN code management
   */
  async getHSNCodes(
    companyId: string,
    filters?: {
      search?: string;
      is_active?: boolean;
      category?: string;
    }
  ): Promise<HSNCode[]> {
    try {
      let query = supabase
        .from('hsn_codes')
        .select('*')
        .eq('company_id', companyId)
        .order('hsn_code', { ascending: true });

      if (filters?.is_active !== undefined) {
        query = query.eq('is_active', filters.is_active);
      }

      if (filters?.category) {
        query = query.eq('category', filters.category);
      }

      if (filters?.search) {
        query = query.or(
          `hsn_code.ilike.%${escapeOrValue(filters.search)}%,description.ilike.%${escapeOrValue(filters.search)}%`
        );
      }

      const { data, error } = await query;
      if (error) throw error;

      return data as HSNCode[];
    } catch (error) {
      console.error('Error fetching HSN codes:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch HSN codes', { error });
    }
  }

  /**
   * Create a new HSN code
   */
  async createHSNCode(input: Omit<HSNCode, 'id' | 'created_at' | 'updated_at'>): Promise<HSNCode> {
    try {
      const { data, error } = await supabase
        .from('hsn_codes')
        .insert(input)
        .select()
        .single();

      if (error) throw error;
      return data as HSNCode;
    } catch (error) {
      console.error('Error creating HSN code:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to create HSN code', { error });
    }
  }

  /**
   * Update an HSN code
   */
  async updateHSNCode(id: string, updates: Partial<HSNCode>): Promise<HSNCode> {
    try {
      const { data, error } = await supabase
        .from('hsn_codes')
        .update({ ...updates, updated_at: new Date().toISOString() })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;
      return data as HSNCode;
    } catch (error) {
      console.error('Error updating HSN code:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to update HSN code', { error });
    }
  }

  /**
   * Delete an HSN code
   */
  async deleteHSNCode(id: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('hsn_codes')
        .delete()
        .eq('id', id);

      if (error) throw error;
    } catch (error) {
      console.error('Error deleting HSN code:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to delete HSN code', { error });
    }
  }

  /**
   * Calculate GST for a transaction
   * Requirement 8.8: Automatic tax calculations on transactions
   */
  async calculateGST(
    companyId: string,
    taxableAmount: number,
    gstRate: number,
    companyState: string,
    partyState: string,
    cessRate: number = 0
  ): Promise<GSTCalculationResult> {
    try {
      const isIntrastate = companyState === partyState;

      let cgst_rate = 0;
      let cgst_amount = 0;
      let sgst_rate = 0;
      let sgst_amount = 0;
      let igst_rate = 0;
      let igst_amount = 0;

      if (isIntrastate) {
        // Intrastate: CGST + SGST
        cgst_rate = gstRate / 2;
        cgst_amount = Math.round((taxableAmount * cgst_rate / 100) * 100) / 100;
        sgst_rate = gstRate / 2;
        sgst_amount = Math.round((taxableAmount * sgst_rate / 100) * 100) / 100;
      } else {
        // Interstate: IGST
        igst_rate = gstRate;
        igst_amount = Math.round((taxableAmount * igst_rate / 100) * 100) / 100;
      }

      const cess_amount = cessRate > 0 
        ? Math.round((taxableAmount * cessRate / 100) * 100) / 100 
        : 0;

      const total_tax_amount = cgst_amount + sgst_amount + igst_amount + cess_amount;
      const total_amount = taxableAmount + total_tax_amount;

      return {
        taxable_amount: taxableAmount,
        cgst_rate,
        cgst_amount,
        sgst_rate,
        sgst_amount,
        igst_rate,
        igst_amount,
        cess_rate: cessRate,
        cess_amount,
        total_tax_amount,
        total_amount,
      };
    } catch (error) {
      console.error('Error calculating GST:', error);
      throw new ApiError(ErrorCode.INTERNAL_ERROR, 'Failed to calculate GST', { error });
    }
  }

  /**
   * Record a tax transaction
   */
  async recordTaxTransaction(
    input: Omit<TaxTransaction, 'id' | 'created_at' | 'updated_at'>
  ): Promise<TaxTransaction> {
    try {
      // Set GST return period (YYYY-MM format)
      const transactionDate = new Date(input.transaction_date);
      const gst_return_period = `${transactionDate.getFullYear()}-${String(
        transactionDate.getMonth() + 1
      ).padStart(2, '0')}`;

      const { data, error } = await supabase
        .from('tax_transactions')
        .insert({
          ...input,
          gst_return_period,
        })
        .select()
        .single();

      if (error) throw error;
      return data as TaxTransaction;
    } catch (error) {
      console.error('Error recording tax transaction:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to record tax transaction', { error });
    }
  }

  /**
   * Get tax transactions
   */
  async getTaxTransactions(
    companyId: string,
    filters?: {
      from_date?: string;
      to_date?: string;
      transaction_type?: string;
      gst_return_period?: string;
      is_filed?: boolean;
    }
  ): Promise<TaxTransaction[]> {
    try {
      let query = supabase
        .from('tax_transactions')
        .select('*')
        .eq('company_id', companyId)
        .order('transaction_date', { ascending: false });

      if (filters?.from_date) {
        query = query.gte('transaction_date', filters.from_date);
      }

      if (filters?.to_date) {
        query = query.lte('transaction_date', filters.to_date);
      }

      if (filters?.transaction_type) {
        query = query.eq('transaction_type', filters.transaction_type);
      }

      if (filters?.gst_return_period) {
        query = query.eq('gst_return_period', filters.gst_return_period);
      }

      if (filters?.is_filed !== undefined) {
        query = query.eq('is_filed', filters.is_filed);
      }

      const { data, error } = await query;
      if (error) throw error;

      return data as TaxTransaction[];
    } catch (error) {
      console.error('Error fetching tax transactions:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch tax transactions', { error });
    }
  }

  /**
   * Generate GSTR-1 report
   * Requirement 8.8: Create GST reports (GSTR-1)
   */
  async generateGSTR1Report(companyId: string, period: string): Promise<GSTR1Report> {
    try {
      // Get all sales transactions for the period
      const transactions = await this.getTaxTransactions(companyId, {
        gst_return_period: period,
        transaction_type: 'sales',
      });

      // B2B Invoices (with GSTIN)
      const b2b_invoices = transactions
        .filter(t => t.party_gst_number)
        .map(t => ({
          gstin: t.party_gst_number || '',
          party_name: t.party_name || '',
          invoice_number: t.reference_number || '',
          invoice_date: t.transaction_date,
          invoice_value: t.total_amount,
          place_of_supply: t.place_of_supply || '',
          reverse_charge: t.is_reverse_charge ? 'Y' : 'N',
          invoice_type: t.is_export ? 'Export' : 'Regular',
          taxable_value: t.taxable_amount,
          igst_amount: t.igst_amount,
          cgst_amount: t.cgst_amount,
          sgst_amount: t.sgst_amount,
          cess_amount: t.cess_amount,
        }));

      // B2C Summary (without GSTIN, grouped by place of supply)
      const b2c_transactions = transactions.filter(t => !t.party_gst_number);
      const b2c_grouped = new Map<string, any>();

      b2c_transactions.forEach(t => {
        const key = t.place_of_supply || 'Unknown';
        if (!b2c_grouped.has(key)) {
          b2c_grouped.set(key, {
            place_of_supply: key,
            taxable_value: 0,
            igst_amount: 0,
            cgst_amount: 0,
            sgst_amount: 0,
            cess_amount: 0,
          });
        }
        const group = b2c_grouped.get(key)!;
        group.taxable_value += t.taxable_amount;
        group.igst_amount += t.igst_amount;
        group.cgst_amount += t.cgst_amount;
        group.sgst_amount += t.sgst_amount;
        group.cess_amount += t.cess_amount;
      });

      const b2c_summary = Array.from(b2c_grouped.values());

      // Calculate summary
      const summary = {
        total_taxable_value: transactions.reduce((sum, t) => sum + t.taxable_amount, 0),
        total_igst: transactions.reduce((sum, t) => sum + t.igst_amount, 0),
        total_cgst: transactions.reduce((sum, t) => sum + t.cgst_amount, 0),
        total_sgst: transactions.reduce((sum, t) => sum + t.sgst_amount, 0),
        total_cess: transactions.reduce((sum, t) => sum + t.cess_amount, 0),
        total_tax: transactions.reduce((sum, t) => sum + t.total_tax_amount, 0),
      };

      return {
        period,
        b2b_invoices,
        b2c_summary,
        summary,
      };
    } catch (error) {
      console.error('Error generating GSTR-1 report:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to generate GSTR-1 report', { error });
    }
  }

  /**
   * Generate GSTR-3B report
   * Requirement 8.8: Create GST reports (GSTR-3B)
   */
  async generateGSTR3BReport(companyId: string, period: string): Promise<GSTR3BReport> {
    try {
      // Get sales transactions (outward supplies)
      const salesTransactions = await this.getTaxTransactions(companyId, {
        gst_return_period: period,
        transaction_type: 'sales',
      });

      // Get purchase transactions (inward supplies)
      const purchaseTransactions = await this.getTaxTransactions(companyId, {
        gst_return_period: period,
        transaction_type: 'purchase',
      });

      // Calculate outward supplies
      const outward_supplies = {
        taxable_value: salesTransactions.reduce((sum, t) => sum + t.taxable_amount, 0),
        igst: salesTransactions.reduce((sum, t) => sum + t.igst_amount, 0),
        cgst: salesTransactions.reduce((sum, t) => sum + t.cgst_amount, 0),
        sgst: salesTransactions.reduce((sum, t) => sum + t.sgst_amount, 0),
        cess: salesTransactions.reduce((sum, t) => sum + t.cess_amount, 0),
      };

      // Calculate inward supplies
      const inward_supplies = {
        taxable_value: purchaseTransactions.reduce((sum, t) => sum + t.taxable_amount, 0),
        igst: purchaseTransactions.reduce((sum, t) => sum + t.igst_amount, 0),
        cgst: purchaseTransactions.reduce((sum, t) => sum + t.cgst_amount, 0),
        sgst: purchaseTransactions.reduce((sum, t) => sum + t.sgst_amount, 0),
        cess: purchaseTransactions.reduce((sum, t) => sum + t.cess_amount, 0),
      };

      // ITC (Input Tax Credit) available - same as inward supplies for simplification
      const itc_available = {
        igst: inward_supplies.igst,
        cgst: inward_supplies.cgst,
        sgst: inward_supplies.sgst,
        cess: inward_supplies.cess,
      };

      // Calculate net tax liability
      const net_tax_liability = {
        igst: Math.max(0, outward_supplies.igst - itc_available.igst),
        cgst: Math.max(0, outward_supplies.cgst - itc_available.cgst),
        sgst: Math.max(0, outward_supplies.sgst - itc_available.sgst),
        cess: Math.max(0, outward_supplies.cess - itc_available.cess),
        total: 0,
      };

      net_tax_liability.total =
        net_tax_liability.igst +
        net_tax_liability.cgst +
        net_tax_liability.sgst +
        net_tax_liability.cess;

      return {
        period,
        outward_supplies,
        inward_supplies,
        itc_available,
        net_tax_liability,
      };
    } catch (error) {
      console.error('Error generating GSTR-3B report:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to generate GSTR-3B report', { error });
    }
  }

  /**
   * Get or create tax reconciliation for a period
   * Requirement 8.8: Tax reconciliation functionality
   */
  async getTaxReconciliation(
    companyId: string,
    period: string
  ): Promise<TaxReconciliation | null> {
    try {
      const { data, error } = await supabase
        .from('tax_reconciliation')
        .select('*')
        .eq('company_id', companyId)
        .eq('reconciliation_period', period)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null;
        throw error;
      }

      return data as TaxReconciliation;
    } catch (error) {
      console.error('Error fetching tax reconciliation:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch tax reconciliation', { error });
    }
  }

  /**
   * Create or update tax reconciliation
   */
  async reconcileTaxes(
    companyId: string,
    period: string,
    gstr1Data: GSTR1Report,
    gstr3bData: GSTR3BReport,
    userId: string
  ): Promise<TaxReconciliation> {
    try {
      // Get book values from transactions
      const salesTransactions = await this.getTaxTransactions(companyId, {
        gst_return_period: period,
        transaction_type: 'sales',
      });

      const purchaseTransactions = await this.getTaxTransactions(companyId, {
        gst_return_period: period,
        transaction_type: 'purchase',
      });

      const book_sales_taxable = salesTransactions.reduce((sum, t) => sum + t.taxable_amount, 0);
      const book_sales_cgst = salesTransactions.reduce((sum, t) => sum + t.cgst_amount, 0);
      const book_sales_sgst = salesTransactions.reduce((sum, t) => sum + t.sgst_amount, 0);
      const book_sales_igst = salesTransactions.reduce((sum, t) => sum + t.igst_amount, 0);

      const book_purchase_taxable = purchaseTransactions.reduce((sum, t) => sum + t.taxable_amount, 0);
      const book_purchase_cgst = purchaseTransactions.reduce((sum, t) => sum + t.cgst_amount, 0);
      const book_purchase_sgst = purchaseTransactions.reduce((sum, t) => sum + t.sgst_amount, 0);
      const book_purchase_igst = purchaseTransactions.reduce((sum, t) => sum + t.igst_amount, 0);

      // Calculate variances
      const variance_sales_taxable = book_sales_taxable - gstr1Data.summary.total_taxable_value;
      const variance_sales_tax =
        book_sales_cgst + book_sales_sgst + book_sales_igst -
        (gstr1Data.summary.total_cgst + gstr1Data.summary.total_sgst + gstr1Data.summary.total_igst);

      const variance_purchase_taxable = book_purchase_taxable - gstr3bData.inward_supplies.taxable_value;
      const variance_purchase_tax =
        book_purchase_cgst + book_purchase_sgst + book_purchase_igst -
        (gstr3bData.inward_supplies.cgst + gstr3bData.inward_supplies.sgst + gstr3bData.inward_supplies.igst);

      const reconciliationData = {
        company_id: companyId,
        reconciliation_period: period,
        reconciliation_date: new Date().toISOString().split('T')[0],
        book_sales_taxable,
        book_sales_cgst,
        book_sales_sgst,
        book_sales_igst,
        book_purchase_taxable,
        book_purchase_cgst,
        book_purchase_sgst,
        book_purchase_igst,
        gstr1_sales_taxable: gstr1Data.summary.total_taxable_value,
        gstr1_sales_cgst: gstr1Data.summary.total_cgst,
        gstr1_sales_sgst: gstr1Data.summary.total_sgst,
        gstr1_sales_igst: gstr1Data.summary.total_igst,
        gstr3b_purchase_taxable: gstr3bData.inward_supplies.taxable_value,
        gstr3b_purchase_cgst: gstr3bData.inward_supplies.cgst,
        gstr3b_purchase_sgst: gstr3bData.inward_supplies.sgst,
        gstr3b_purchase_igst: gstr3bData.inward_supplies.igst,
        variance_sales_taxable,
        variance_sales_tax,
        variance_purchase_taxable,
        variance_purchase_tax,
        status: 'reconciled' as const,
        reconciled_by: userId,
      };

      // Check if reconciliation exists
      const existing = await this.getTaxReconciliation(companyId, period);

      if (existing) {
        // Update existing
        const { data, error } = await supabase
          .from('tax_reconciliation')
          .update({ ...reconciliationData, updated_at: new Date().toISOString() })
          .eq('id', existing.id)
          .select()
          .single();

        if (error) throw error;
        return data as TaxReconciliation;
      } else {
        // Create new
        const { data, error } = await supabase
          .from('tax_reconciliation')
          .insert(reconciliationData)
          .select()
          .single();

        if (error) throw error;
        return data as TaxReconciliation;
      }
    } catch (error) {
      console.error('Error reconciling taxes:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to reconcile taxes', { error });
    }
  }

  /**
   * Mark transactions as filed
   */
  async markTransactionsAsFiled(
    companyId: string,
    period: string,
    userId: string
  ): Promise<void> {
    try {
      const { error } = await supabase
        .from('tax_transactions')
        .update({
          is_filed: true,
          filed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('company_id', companyId)
        .eq('gst_return_period', period)
        .eq('is_filed', false);

      if (error) throw error;
    } catch (error) {
      console.error('Error marking transactions as filed:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to mark transactions as filed', { error });
    }
  }

  /**
   * Get tax summary for a period
   */
  async getTaxSummary(
    companyId: string,
    fromDate: string,
    toDate: string
  ): Promise<{
    sales: { taxable: number; cgst: number; sgst: number; igst: number; total: number };
    purchases: { taxable: number; cgst: number; sgst: number; igst: number; total: number };
    net_liability: { cgst: number; sgst: number; igst: number; total: number };
  }> {
    try {
      const { data, error } = await supabase.rpc('get_tax_summary', {
        p_company_id: companyId,
        p_from_date: fromDate,
        p_to_date: toDate,
      });

      if (error) throw error;

      // Process the data
      const sales = data?.find((d: any) => d.transaction_type === 'sales') || {
        total_taxable_amount: 0,
        total_cgst: 0,
        total_sgst: 0,
        total_igst: 0,
        total_tax: 0,
      };

      const purchases = data?.find((d: any) => d.transaction_type === 'purchase') || {
        total_taxable_amount: 0,
        total_cgst: 0,
        total_sgst: 0,
        total_igst: 0,
        total_tax: 0,
      };

      return {
        sales: {
          taxable: sales.total_taxable_amount,
          cgst: sales.total_cgst,
          sgst: sales.total_sgst,
          igst: sales.total_igst,
          total: sales.total_tax,
        },
        purchases: {
          taxable: purchases.total_taxable_amount,
          cgst: purchases.total_cgst,
          sgst: purchases.total_sgst,
          igst: purchases.total_igst,
          total: purchases.total_tax,
        },
        net_liability: {
          cgst: Math.max(0, sales.total_cgst - purchases.total_cgst),
          sgst: Math.max(0, sales.total_sgst - purchases.total_sgst),
          igst: Math.max(0, sales.total_igst - purchases.total_igst),
          total: Math.max(0, sales.total_tax - purchases.total_tax),
        },
      };
    } catch (error) {
      console.error('Error getting tax summary:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to get tax summary', { error });
    }
  }
}

// Export singleton instance
export const taxService = new TaxService();
