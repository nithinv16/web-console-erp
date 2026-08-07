// @ts-nocheck
/**
 * Sales Register Service
 * 
 * Manages separate B2B and B2C sales registers with automatic GSTR-1 classification.
 * Provides views and reports for GST compliance and tax filing.
 * 
 * Requirements: 2.10
 */

import { createClient } from '@supabase/supabase-js';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import type { Database } from '@/types/database';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// =====================================================
// TYPE DEFINITIONS
// =====================================================

export interface B2BSalesRegisterEntry {
  invoice_id: string;
  company_id: string;
  invoice_number: string;
  invoice_date: string;
  invoice_type: string;
  status: string;
  customer_id: string;
  customer_name: string;
  customer_gstin: string;
  customer_state: string;
  customer_pincode: string;
  customer_type: string;
  invoice_gstin: string;
  place_of_supply: string;
  subtotal: number;
  tax_amount: number;
  discount_amount: number;
  total_amount: number;
  paid_amount: number;
  balance_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  cess_amount: number;
  gstr1_classification: 'B2B_INTRASTATE' | 'B2B_INTERSTATE';
  supply_type: 'INTRASTATE' | 'INTERSTATE';
  einvoice_required: boolean;
  ewaybill_required: boolean;
  due_date: string;
  payment_date?: string;
  days_overdue: number;
  created_at: string;
  updated_at: string;
  created_by: string;
}

export interface B2CSalesRegisterEntry {
  invoice_id: string;
  company_id: string;
  invoice_number: string;
  invoice_date: string;
  invoice_type: string;
  status: string;
  customer_id: string;
  customer_name: string;
  customer_gstin?: string;
  customer_state: string;
  customer_pincode: string;
  customer_type: string;
  invoice_gstin?: string;
  payment_method?: 'cash' | 'upi' | 'card' | 'credit';
  receipt_generated: boolean;
  receipt_number?: string;
  subtotal: number;
  tax_amount: number;
  discount_amount: number;
  total_amount: number;
  paid_amount: number;
  balance_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  cess_amount: number;
  gstr1_classification: 'B2C_WITH_GSTIN' | 'B2C_LARGE' | 'B2C_SMALL';
  supply_type: 'INTRASTATE' | 'INTERSTATE';
  einvoice_required: boolean;
  ewaybill_required: boolean;
  due_date: string;
  payment_date?: string;
  created_at: string;
  updated_at: string;
  created_by: string;
}

export interface SalesRegisterFilters {
  from_date?: string;
  to_date?: string;
  customer_id?: string;
  status?: string;
  gstr1_classification?: string;
  supply_type?: 'INTRASTATE' | 'INTERSTATE';
  einvoice_required?: boolean;
  ewaybill_required?: boolean;
}

export interface GSTR1Summary {
  section: 'B2B' | 'B2C';
  classification: string;
  invoice_count: number;
  taxable_value: number;
  cgst: number;
  sgst: number;
  igst: number;
  cess: number;
  total_value: number;
}

export interface GSTR1HSNSummary {
  company_id: string;
  tax_period: string;
  hsn_code: string;
  hsn_description: string;
  total_quantity: number;
  uqc: string;
  taxable_value: number;
  tax_rate: number;
  total_tax: number;
}

export interface SalesRegisterStats {
  total_invoices: number;
  total_value: number;
  b2b_invoices: number;
  b2b_value: number;
  b2c_invoices: number;
  b2c_value: number;
  intrastate_value: number;
  interstate_value: number;
  cgst_total: number;
  sgst_total: number;
  igst_total: number;
  cess_total: number;
}

// =====================================================
// SALES REGISTER SERVICE
// =====================================================

export class SalesRegisterService {
  /**
   * Get B2B sales register entries
   * Requirement 2.10: B2B sales register with GSTR-1 classification
   */
  async getB2BSalesRegister(
    companyId: string,
    filters?: SalesRegisterFilters
  ): Promise<B2BSalesRegisterEntry[]> {
    try {
      let query = supabase
        .from('v_b2b_sales_register')
        .select('*')
        .eq('company_id', companyId)
        .order('invoice_date', { ascending: false });

      if (filters?.from_date) {
        query = query.gte('invoice_date', filters.from_date);
      }

      if (filters?.to_date) {
        query = query.lte('invoice_date', filters.to_date);
      }

      if (filters?.customer_id) {
        query = query.eq('customer_id', filters.customer_id);
      }

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }

      if (filters?.gstr1_classification) {
        query = query.eq('gstr1_classification', filters.gstr1_classification);
      }

      if (filters?.supply_type) {
        query = query.eq('supply_type', filters.supply_type);
      }

      if (filters?.einvoice_required !== undefined) {
        query = query.eq('einvoice_required', filters.einvoice_required);
      }

      if (filters?.ewaybill_required !== undefined) {
        query = query.eq('ewaybill_required', filters.ewaybill_required);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as B2BSalesRegisterEntry[];
    } catch (error) {
      console.error('Error fetching B2B sales register:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch B2B sales register', { error });
    }
  }

  /**
   * Get B2C sales register entries
   * Requirement 2.10: B2C sales register
   */
  async getB2CSalesRegister(
    companyId: string,
    filters?: SalesRegisterFilters
  ): Promise<B2CSalesRegisterEntry[]> {
    try {
      let query = supabase
        .from('v_b2c_sales_register')
        .select('*')
        .eq('company_id', companyId)
        .order('invoice_date', { ascending: false });

      if (filters?.from_date) {
        query = query.gte('invoice_date', filters.from_date);
      }

      if (filters?.to_date) {
        query = query.lte('invoice_date', filters.to_date);
      }

      if (filters?.customer_id) {
        query = query.eq('customer_id', filters.customer_id);
      }

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }

      if (filters?.gstr1_classification) {
        query = query.eq('gstr1_classification', filters.gstr1_classification);
      }

      if (filters?.supply_type) {
        query = query.eq('supply_type', filters.supply_type);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as B2CSalesRegisterEntry[];
    } catch (error) {
      console.error('Error fetching B2C sales register:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch B2C sales register', { error });
    }
  }

  /**
   * Get combined sales register (B2B + B2C)
   * Requirement 2.10: Automatic classification for GST returns
   */
  async getSalesRegister(
    companyId: string,
    filters?: SalesRegisterFilters
  ): Promise<(B2BSalesRegisterEntry | B2CSalesRegisterEntry)[]> {
    try {
      let query = supabase
        .from('v_sales_register')
        .select('*')
        .eq('company_id', companyId)
        .order('invoice_date', { ascending: false });

      if (filters?.from_date) {
        query = query.gte('invoice_date', filters.from_date);
      }

      if (filters?.to_date) {
        query = query.lte('invoice_date', filters.to_date);
      }

      if (filters?.customer_id) {
        query = query.eq('customer_id', filters.customer_id);
      }

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }

      if (filters?.supply_type) {
        query = query.eq('supply_type', filters.supply_type);
      }

      const { data, error } = await query;

      if (error) throw error;

      return data as (B2BSalesRegisterEntry | B2CSalesRegisterEntry)[];
    } catch (error) {
      console.error('Error fetching sales register:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch sales register', { error });
    }
  }

  /**
   * Get GSTR-1 summary for a tax period
   * Requirement 2.10: Automatic classification for GST returns
   */
  async getGSTR1Summary(
    companyId: string,
    taxPeriod: string // Format: YYYY-MM-01
  ): Promise<GSTR1Summary[]> {
    try {
      const { data, error } = await supabase.rpc('get_gstr1_summary', {
        p_company_id: companyId,
        p_tax_period: taxPeriod,
      });

      if (error) throw error;

      return data as GSTR1Summary[];
    } catch (error) {
      console.error('Error fetching GSTR-1 summary:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch GSTR-1 summary', { error });
    }
  }

  /**
   * Get GSTR-1 B2B summary
   */
  async getGSTR1B2BSummary(
    companyId: string,
    taxPeriod: string
  ): Promise<GSTR1Summary[]> {
    try {
      const { data, error } = await supabase
        .from('v_gstr1_b2b_summary')
        .select('*')
        .eq('company_id', companyId)
        .eq('tax_period', taxPeriod);

      if (error) throw error;

      return data.map(row => ({
        section: 'B2B' as const,
        classification: row.gstr1_classification,
        invoice_count: row.invoice_count,
        taxable_value: row.taxable_value,
        cgst: row.total_cgst,
        sgst: row.total_sgst,
        igst: row.total_igst,
        cess: row.total_cess,
        total_value: row.total_invoice_value,
      }));
    } catch (error) {
      console.error('Error fetching GSTR-1 B2B summary:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch GSTR-1 B2B summary', { error });
    }
  }

  /**
   * Get GSTR-1 B2C summary
   */
  async getGSTR1B2CSummary(
    companyId: string,
    taxPeriod: string
  ): Promise<GSTR1Summary[]> {
    try {
      const { data, error } = await supabase
        .from('v_gstr1_b2c_summary')
        .select('*')
        .eq('company_id', companyId)
        .eq('tax_period', taxPeriod);

      if (error) throw error;

      return data.map(row => ({
        section: 'B2C' as const,
        classification: row.gstr1_classification,
        invoice_count: row.invoice_count,
        taxable_value: row.taxable_value,
        cgst: row.total_cgst,
        sgst: row.total_sgst,
        igst: row.total_igst,
        cess: row.total_cess,
        total_value: row.total_invoice_value,
      }));
    } catch (error) {
      console.error('Error fetching GSTR-1 B2C summary:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch GSTR-1 B2C summary', { error });
    }
  }

  /**
   * Get GSTR-1 HSN summary
   */
  async getGSTR1HSNSummary(
    companyId: string,
    taxPeriod: string
  ): Promise<GSTR1HSNSummary[]> {
    try {
      const { data, error } = await supabase
        .from('v_gstr1_hsn_summary')
        .select('*')
        .eq('company_id', companyId)
        .eq('tax_period', taxPeriod)
        .order('hsn_code');

      if (error) throw error;

      return data as GSTR1HSNSummary[];
    } catch (error) {
      console.error('Error fetching GSTR-1 HSN summary:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch GSTR-1 HSN summary', { error });
    }
  }

  /**
   * Get sales register statistics
   */
  async getSalesRegisterStats(
    companyId: string,
    fromDate: string,
    toDate: string
  ): Promise<SalesRegisterStats> {
    try {
      // Get all sales register entries for the period
      const entries = await this.getSalesRegister(companyId, {
        from_date: fromDate,
        to_date: toDate,
      });

      const stats: SalesRegisterStats = {
        total_invoices: entries.length,
        total_value: 0,
        b2b_invoices: 0,
        b2b_value: 0,
        b2c_invoices: 0,
        b2c_value: 0,
        intrastate_value: 0,
        interstate_value: 0,
        cgst_total: 0,
        sgst_total: 0,
        igst_total: 0,
        cess_total: 0,
      };

      entries.forEach(entry => {
        stats.total_value += entry.total_amount;
        stats.cgst_total += entry.cgst_amount;
        stats.sgst_total += entry.sgst_amount;
        stats.igst_total += entry.igst_amount;
        stats.cess_total += entry.cess_amount;

        if (entry.customer_type === 'B2B') {
          stats.b2b_invoices++;
          stats.b2b_value += entry.total_amount;
        } else {
          stats.b2c_invoices++;
          stats.b2c_value += entry.total_amount;
        }

        if (entry.supply_type === 'INTRASTATE') {
          stats.intrastate_value += entry.total_amount;
        } else {
          stats.interstate_value += entry.total_amount;
        }
      });

      return stats;
    } catch (error) {
      console.error('Error calculating sales register stats:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to calculate sales register stats', { error });
    }
  }

  /**
   * Export sales register to CSV
   */
  async exportSalesRegisterToCSV(
    companyId: string,
    filters?: SalesRegisterFilters,
    registerType: 'B2B' | 'B2C' | 'ALL' = 'ALL'
  ): Promise<string> {
    try {
      let entries: any[];

      if (registerType === 'B2B') {
        entries = await this.getB2BSalesRegister(companyId, filters);
      } else if (registerType === 'B2C') {
        entries = await this.getB2CSalesRegister(companyId, filters);
      } else {
        entries = await this.getSalesRegister(companyId, filters);
      }

      if (entries.length === 0) {
        return 'No data available for export';
      }

      // Generate CSV headers
      const headers = Object.keys(entries[0]).join(',');

      // Generate CSV rows
      const rows = entries.map(entry => {
        return Object.values(entry)
          .map(value => {
            // Handle null/undefined values
            if (value === null || value === undefined) return '';
            // Escape commas and quotes in string values
            if (typeof value === 'string') {
              return `"${value.replace(/"/g, '""')}"`;
            }
            return value;
          })
          .join(',');
      });

      return [headers, ...rows].join('\n');
    } catch (error) {
      console.error('Error exporting sales register to CSV:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to export sales register', { error });
    }
  }

  /**
   * Get invoices requiring e-invoice generation
   */
  async getInvoicesRequiringEInvoice(
    companyId: string,
    fromDate?: string,
    toDate?: string
  ): Promise<B2BSalesRegisterEntry[]> {
    try {
      const entries = await this.getB2BSalesRegister(companyId, {
        from_date: fromDate,
        to_date: toDate,
        einvoice_required: true,
      });

      return entries;
    } catch (error) {
      console.error('Error fetching invoices requiring e-invoice:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch invoices requiring e-invoice', { error });
    }
  }

  /**
   * Get invoices requiring e-waybill generation
   */
  async getInvoicesRequiringEWaybill(
    companyId: string,
    fromDate?: string,
    toDate?: string
  ): Promise<(B2BSalesRegisterEntry | B2CSalesRegisterEntry)[]> {
    try {
      const entries = await this.getSalesRegister(companyId, {
        from_date: fromDate,
        to_date: toDate,
        ewaybill_required: true,
      });

      return entries;
    } catch (error) {
      console.error('Error fetching invoices requiring e-waybill:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch invoices requiring e-waybill', { error });
    }
  }

  /**
   * Get overdue B2B invoices
   */
  async getOverdueB2BInvoices(companyId: string): Promise<B2BSalesRegisterEntry[]> {
    try {
      const entries = await this.getB2BSalesRegister(companyId);

      // Filter for overdue invoices (days_overdue > 0)
      return entries.filter(entry => entry.days_overdue > 0);
    } catch (error) {
      console.error('Error fetching overdue B2B invoices:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch overdue B2B invoices', { error });
    }
  }

  /**
   * Get sales register by GSTR-1 classification
   */
  async getSalesRegisterByClassification(
    companyId: string,
    classification: string,
    fromDate?: string,
    toDate?: string
  ): Promise<(B2BSalesRegisterEntry | B2CSalesRegisterEntry)[]> {
    try {
      const entries = await this.getSalesRegister(companyId, {
        from_date: fromDate,
        to_date: toDate,
        gstr1_classification: classification,
      });

      return entries;
    } catch (error) {
      console.error('Error fetching sales register by classification:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch sales register by classification', { error });
    }
  }
}

// Export singleton instance
export const salesRegisterService = new SalesRegisterService();
