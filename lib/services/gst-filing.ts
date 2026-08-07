// @ts-nocheck
/**
 * GST Filing Service
 * 
 * Automated GST return preparation and filing service for Indian businesses.
 * Handles GSTR-1, GSTR-2A/2B reconciliation, GSTR-3B, and annual returns.
 * 
 * Requirements: 5.1-5.10
 */

import { createClient } from '@supabase/supabase-js';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { salesRegisterService } from './sales-register';
import type { Database } from '@/types/database';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

// =====================================================
// TYPE DEFINITIONS
// =====================================================

export type FilingStatus = 'draft' | 'under_review' | 'filed' | 'rejected';
export type ReturnType = 'GSTR1' | 'GSTR2A' | 'GSTR2B' | 'GSTR3B' | 'GSTR9' | 'GSTR9C';

export interface GSTReturn {
  id: string;
  company_id: string;
  return_type: ReturnType;
  tax_period: string; // Format: YYYY-MM-01
  status: FilingStatus;
  prepared_date?: string;
  filed_date?: string;
  acknowledgement_number?: string;
  rejection_reason?: string;
  return_data: any;
  validation_errors: ValidationError[];
  ca_id?: string;
  ca_comments?: string;
  ca_approved_date?: string;
  created_at: string;
  updated_at: string;
  created_by: string;
}

export interface ValidationError {
  field: string;
  message: string;
  severity: 'error' | 'warning';
  invoice_id?: string;
}

export interface GSTR1Data {
  gstin: string;
  tax_period: string;
  legal_name: string;
  trade_name?: string;
  b2b: GSTR1B2BEntry[];
  b2cl: GSTR1B2CLEntry[]; // B2C Large (>2.5 lakh)
  b2cs: GSTR1B2CSEntry[]; // B2C Small
  exports: GSTR1ExportEntry[];
  amendments: GSTR1Amendment[];
  hsn_summary: GSTR1HSNSummary[];
  document_summary: GSTR1DocumentSummary;
}

export interface GSTR1B2BEntry {
  customer_gstin: string;
  customer_name: string;
  invoice_number: string;
  invoice_date: string;
  invoice_value: number;
  place_of_supply: string;
  reverse_charge: boolean;
  invoice_type: 'R' | 'SEZWP' | 'SEZWOP' | 'DE' | 'CBW';
  ecommerce_gstin?: string;
  items: GSTR1Item[];
}

export interface GSTR1B2CLEntry {
  place_of_supply: string;
  invoice_value: number;
  taxable_value: number;
  igst_amount: number;
  cess_amount: number;
}

export interface GSTR1B2CSEntry {
  place_of_supply: string;
  supply_type: 'INTRA' | 'INTER';
  taxable_value: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  cess_amount: number;
}

export interface GSTR1ExportEntry {
  export_type: 'WPAY' | 'WOPAY';
  invoice_number: string;
  invoice_date: string;
  invoice_value: number;
  port_code?: string;
  shipping_bill_number?: string;
  shipping_bill_date?: string;
  items: GSTR1Item[];
}

export interface GSTR1Item {
  hsn_code: string;
  description: string;
  quantity: number;
  uqc: string;
  taxable_value: number;
  tax_rate: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  cess_amount: number;
}

export interface GSTR1Amendment {
  original_invoice_number: string;
  original_invoice_date: string;
  revised_invoice_number: string;
  revised_invoice_date: string;
  amendment_type: 'AMENDMENT' | 'DEBIT_NOTE' | 'CREDIT_NOTE';
  reason: string;
  items: GSTR1Item[];
}

export interface GSTR1HSNSummary {
  hsn_code: string;
  description: string;
  uqc: string;
  total_quantity: number;
  total_value: number;
  taxable_value: number;
  integrated_tax: number;
  central_tax: number;
  state_tax: number;
  cess_amount: number;
}

export interface GSTR1DocumentSummary {
  total_invoices: number;
  total_cancelled_invoices: number;
  total_credit_notes: number;
  total_debit_notes: number;
  invoice_number_range: {
    from: string;
    to: string;
  };
}

export interface GSTR2AData {
  gstin: string;
  tax_period: string;
  b2b: GSTR2AB2BEntry[];
  b2ba: GSTR2AB2BAEntry[]; // Amendments
  cdn: GSTR2ACDNEntry[]; // Credit/Debit Notes
  cdna: GSTR2ACDNAEntry[]; // Credit/Debit Note Amendments
  isd: GSTR2AISDEntry[]; // Input Service Distributor
  impg: GSTR2AIMPGEntry[]; // Import of Goods
  imps: GSTR2AIMPSEntry[]; // Import of Services
}

export interface GSTR2AB2BEntry {
  supplier_gstin: string;
  supplier_name: string;
  invoice_number: string;
  invoice_date: string;
  invoice_value: number;
  place_of_supply: string;
  reverse_charge: boolean;
  itc_available: boolean;
  reason_for_ineligibility?: string;
  items: GSTR2AItem[];
}

export interface GSTR2AB2BAEntry extends GSTR2AB2BEntry {
  original_invoice_number: string;
  original_invoice_date: string;
}

export interface GSTR2ACDNEntry {
  supplier_gstin: string;
  note_number: string;
  note_date: string;
  note_type: 'C' | 'D'; // Credit or Debit
  note_value: number;
  items: GSTR2AItem[];
}

export interface GSTR2ACDNAEntry extends GSTR2ACDNEntry {
  original_note_number: string;
  original_note_date: string;
}

export interface GSTR2AISDEntry {
  isd_gstin: string;
  isd_name: string;
  document_number: string;
  document_date: string;
  itc_igst: number;
  itc_cgst: number;
  itc_sgst: number;
  itc_cess: number;
}

export interface GSTR2AIMPGEntry {
  port_code: string;
  bill_of_entry_number: string;
  bill_of_entry_date: string;
  bill_of_entry_value: number;
  taxable_value: number;
  igst_amount: number;
  cess_amount: number;
}

export interface GSTR2AIMPSEntry {
  invoice_number: string;
  invoice_date: string;
  taxable_value: number;
  igst_amount: number;
  cess_amount: number;
}

export interface GSTR2AItem {
  hsn_code: string;
  taxable_value: number;
  tax_rate: number;
  igst_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  cess_amount: number;
}

export interface GSTR3BData {
  gstin: string;
  tax_period: string;
  legal_name: string;
  // 3.1 - Outward taxable supplies
  outward_supplies: {
    taxable_value: number;
    integrated_tax: number;
    central_tax: number;
    state_tax: number;
    cess: number;
  };
  // 3.2 - Outward taxable supplies (zero rated)
  zero_rated_supplies: {
    taxable_value: number;
    integrated_tax: number;
  };
  // 4 - Eligible ITC
  eligible_itc: {
    inputs: ITCBreakup;
    capital_goods: ITCBreakup;
    input_services: ITCBreakup;
    ineligible_itc: ITCBreakup;
  };
  // 5 - Values of exempt, nil-rated and non-GST inward supplies
  exempt_supplies: {
    inter_state: number;
    intra_state: number;
  };
  // 6 - Payment of tax
  tax_payable: {
    integrated_tax: number;
    central_tax: number;
    state_tax: number;
    cess: number;
  };
  tax_paid: {
    integrated_tax: number;
    central_tax: number;
    state_tax: number;
    cess: number;
    interest: number;
    late_fee: number;
  };
}

export interface ITCBreakup {
  integrated_tax: number;
  central_tax: number;
  state_tax: number;
  cess: number;
}

export interface ReconciliationResult {
  matched: ReconciliationMatch[];
  unmatched_gstr2a: GSTR2AB2BEntry[];
  unmatched_purchases: any[];
  mismatches: ReconciliationMismatch[];
  summary: ReconciliationSummary;
}

export interface ReconciliationMatch {
  purchase_invoice_id: string;
  gstr2a_entry: GSTR2AB2BEntry;
  match_confidence: number;
  match_type: 'exact' | 'fuzzy' | 'manual';
}

export interface ReconciliationMismatch {
  purchase_invoice_id: string;
  gstr2a_entry: GSTR2AB2BEntry;
  mismatch_type: 'amount' | 'tax_rate' | 'date' | 'invoice_number';
  expected_value: any;
  actual_value: any;
  difference: number;
}

export interface ReconciliationSummary {
  total_gstr2a_entries: number;
  total_purchase_invoices: number;
  matched_count: number;
  unmatched_gstr2a_count: number;
  unmatched_purchases_count: number;
  mismatch_count: number;
  match_percentage: number;
  total_itc_claimed: number;
  total_itc_available: number;
  itc_difference: number;
}

export interface FilingDeadline {
  return_type: ReturnType;
  tax_period: string;
  due_date: string;
  days_remaining: number;
  status: 'pending' | 'filed' | 'overdue';
}

export interface ITCMismatchAlert {
  id: string;
  company_id: string;
  tax_period: string;
  mismatch_amount: number;
  threshold_exceeded: boolean;
  supplier_gstin: string;
  supplier_name: string;
  invoice_number: string;
  suggested_action: string;
  created_at: string;
}

// =====================================================
// GST FILING SERVICE
// =====================================================

export class GSTFilingService {
  /**
   * Prepare GSTR-1 return
   * Requirement 5.1: Auto-prepare GSTR-1 by 10th of every month
   */
  async prepareGSTR1(
    companyId: string,
    taxPeriod: string // Format: YYYY-MM-01
  ): Promise<GSTReturn> {
    try {
      // Check if return already exists
      const existing = await this.getReturn(companyId, 'GSTR1', taxPeriod);
      if (existing && existing.status !== 'draft') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          `GSTR-1 for ${taxPeriod} already exists with status: ${existing.status}`
        );
      }

      // Get company details
      const { data: company, error: companyError } = await supabase
        .from('companies')
        .select('*')
        .eq('id', companyId)
        .single();

      if (companyError) throw companyError;

      // Get B2B invoices
      const b2bEntries = await this.prepareGSTR1B2BEntries(companyId, taxPeriod);

      // Get B2C Large invoices (>2.5 lakh)
      const b2clEntries = await this.prepareGSTR1B2CLEntries(companyId, taxPeriod);

      // Get B2C Small invoices
      const b2csEntries = await this.prepareGSTR1B2CSEntries(companyId, taxPeriod);

      // Get export invoices
      const exportEntries = await this.prepareGSTR1ExportEntries(companyId, taxPeriod);

      // Get amendments (credit notes, debit notes)
      const amendments = await this.prepareGSTR1Amendments(companyId, taxPeriod);

      // Get HSN summary
      const hsnSummary = await salesRegisterService.getGSTR1HSNSummary(companyId, taxPeriod);

      // Get document summary
      const documentSummary = await this.prepareGSTR1DocumentSummary(companyId, taxPeriod);

      // Prepare GSTR-1 data
      const gstr1Data: GSTR1Data = {
        gstin: company.gstin,
        tax_period: taxPeriod,
        legal_name: company.legal_name,
        trade_name: company.trade_name,
        b2b: b2bEntries,
        b2cl: b2clEntries,
        b2cs: b2csEntries,
        exports: exportEntries,
        amendments: amendments,
        hsn_summary: hsnSummary.map(h => ({
          hsn_code: h.hsn_code,
          description: h.hsn_description,
          uqc: h.uqc,
          total_quantity: h.total_quantity,
          total_value: h.taxable_value + h.total_tax,
          taxable_value: h.taxable_value,
          integrated_tax: 0, // Will be calculated based on supply type
          central_tax: 0,
          state_tax: 0,
          cess_amount: 0,
        })),
        document_summary: documentSummary,
      };

      // Validate GSTR-1 data
      const validationErrors = await this.validateGSTR1(gstr1Data);

      // Create or update return
      const returnData = {
        company_id: companyId,
        return_type: 'GSTR1' as ReturnType,
        tax_period: taxPeriod,
        status: 'draft' as FilingStatus,
        prepared_date: new Date().toISOString(),
        return_data: gstr1Data,
        validation_errors: validationErrors,
      };

      if (existing) {
        // Update existing return
        const { data, error } = await supabase
          .from('gst_returns')
          .update(returnData)
          .eq('id', existing.id)
          .select()
          .single();

        if (error) throw error;
        return data as GSTReturn;
      } else {
        // Create new return
        const { data, error } = await supabase
          .from('gst_returns')
          .insert(returnData)
          .select()
          .single();

        if (error) throw error;
        return data as GSTReturn;
      }
    } catch (error) {
      console.error('Error preparing GSTR-1:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to prepare GSTR-1', { error });
    }
  }

  /**
   * Prepare B2B entries for GSTR-1
   */
  private async prepareGSTR1B2BEntries(
    companyId: string,
    taxPeriod: string
  ): Promise<GSTR1B2BEntry[]> {
    // Get B2B invoices from sales register
    const { data: invoices, error } = await supabase
      .from('invoices')
      .select(`
        *,
        customers!inner(gstin, name, state_code),
        invoice_items(
          *,
          products(hsn_code, description, uqc)
        )
      `)
      .eq('company_id', companyId)
      .eq('customer_type', 'B2B')
      .gte('invoice_date', taxPeriod)
      .lt('invoice_date', this.getNextMonth(taxPeriod))
      .eq('status', 'posted')
      .order('invoice_date');

    if (error) throw error;

    // Group by customer GSTIN
    const groupedByCustomer = new Map<string, any[]>();
    invoices.forEach(invoice => {
      const gstin = invoice.customers.gstin;
      if (!groupedByCustomer.has(gstin)) {
        groupedByCustomer.set(gstin, []);
      }
      groupedByCustomer.get(gstin)!.push(invoice);
    });

    // Convert to GSTR-1 B2B format
    const b2bEntries: GSTR1B2BEntry[] = [];
    groupedByCustomer.forEach((invoices, gstin) => {
      invoices.forEach(invoice => {
        b2bEntries.push({
          customer_gstin: gstin,
          customer_name: invoice.customers.name,
          invoice_number: invoice.invoice_number,
          invoice_date: invoice.invoice_date,
          invoice_value: invoice.total_amount,
          place_of_supply: invoice.customers.state_code,
          reverse_charge: invoice.reverse_charge || false,
          invoice_type: 'R', // Regular
          items: invoice.invoice_items.map((item: any) => ({
            hsn_code: item.products.hsn_code,
            description: item.products.description,
            quantity: item.quantity,
            uqc: item.products.uqc,
            taxable_value: item.taxable_amount,
            tax_rate: item.tax_rate,
            cgst_amount: item.cgst_amount,
            sgst_amount: item.sgst_amount,
            igst_amount: item.igst_amount,
            cess_amount: item.cess_amount || 0,
          })),
        });
      });
    });

    return b2bEntries;
  }

  /**
   * Prepare B2C Large entries for GSTR-1 (invoices > 2.5 lakh)
   */
  private async prepareGSTR1B2CLEntries(
    companyId: string,
    taxPeriod: string
  ): Promise<GSTR1B2CLEntry[]> {
    const { data: invoices, error } = await supabase
      .from('invoices')
      .select(`
        *,
        customers!inner(state_code)
      `)
      .eq('company_id', companyId)
      .eq('customer_type', 'B2C')
      .gte('invoice_date', taxPeriod)
      .lt('invoice_date', this.getNextMonth(taxPeriod))
      .gt('total_amount', 250000) // > 2.5 lakh
      .eq('status', 'posted');

    if (error) throw error;

    // Group by place of supply
    const groupedByState = new Map<string, any[]>();
    invoices.forEach(invoice => {
      const state = invoice.customers.state_code;
      if (!groupedByState.has(state)) {
        groupedByState.set(state, []);
      }
      groupedByState.get(state)!.push(invoice);
    });

    // Aggregate by state
    const b2clEntries: GSTR1B2CLEntry[] = [];
    groupedByState.forEach((invoices, state) => {
      const totalValue = invoices.reduce((sum, inv) => sum + inv.total_amount, 0);
      const taxableValue = invoices.reduce((sum, inv) => sum + inv.subtotal, 0);
      const igstAmount = invoices.reduce((sum, inv) => sum + (inv.igst_amount || 0), 0);
      const cessAmount = invoices.reduce((sum, inv) => sum + (inv.cess_amount || 0), 0);

      b2clEntries.push({
        place_of_supply: state,
        invoice_value: totalValue,
        taxable_value: taxableValue,
        igst_amount: igstAmount,
        cess_amount: cessAmount,
      });
    });

    return b2clEntries;
  }

  /**
   * Prepare B2C Small entries for GSTR-1 (invoices <= 2.5 lakh)
   */
  private async prepareGSTR1B2CSEntries(
    companyId: string,
    taxPeriod: string
  ): Promise<GSTR1B2CSEntry[]> {
    const { data: invoices, error } = await supabase
      .from('invoices')
      .select(`
        *,
        customers!inner(state_code)
      `)
      .eq('company_id', companyId)
      .eq('customer_type', 'B2C')
      .gte('invoice_date', taxPeriod)
      .lt('invoice_date', this.getNextMonth(taxPeriod))
      .lte('total_amount', 250000) // <= 2.5 lakh
      .eq('status', 'posted');

    if (error) throw error;

    // Get company state for determining supply type
    const { data: company } = await supabase
      .from('companies')
      .select('state_code')
      .eq('id', companyId)
      .single();

    // Group by place of supply and supply type
    const groupedEntries = new Map<string, GSTR1B2CSEntry>();
    invoices.forEach(invoice => {
      const state = invoice.customers.state_code;
      const supplyType = state === company?.state_code ? 'INTRA' : 'INTER';
      const key = `${state}-${supplyType}`;

      if (!groupedEntries.has(key)) {
        groupedEntries.set(key, {
          place_of_supply: state,
          supply_type: supplyType,
          taxable_value: 0,
          cgst_amount: 0,
          sgst_amount: 0,
          igst_amount: 0,
          cess_amount: 0,
        });
      }

      const entry = groupedEntries.get(key)!;
      entry.taxable_value += invoice.subtotal;
      entry.cgst_amount += invoice.cgst_amount || 0;
      entry.sgst_amount += invoice.sgst_amount || 0;
      entry.igst_amount += invoice.igst_amount || 0;
      entry.cess_amount += invoice.cess_amount || 0;
    });

    return Array.from(groupedEntries.values());
  }

  /**
   * Prepare export entries for GSTR-1
   */
  private async prepareGSTR1ExportEntries(
    companyId: string,
    taxPeriod: string
  ): Promise<GSTR1ExportEntry[]> {
    // For now, return empty array - exports would need special handling
    // This would be implemented based on export invoice tracking
    return [];
  }

  /**
   * Prepare amendments for GSTR-1 (credit notes, debit notes)
   */
  private async prepareGSTR1Amendments(
    companyId: string,
    taxPeriod: string
  ): Promise<GSTR1Amendment[]> {
    // For now, return empty array - amendments would need special tracking
    // This would be implemented based on credit/debit note tracking
    return [];
  }

  /**
   * Prepare document summary for GSTR-1
   */
  private async prepareGSTR1DocumentSummary(
    companyId: string,
    taxPeriod: string
  ): Promise<GSTR1DocumentSummary> {
    const { data: invoices, error } = await supabase
      .from('invoices')
      .select('invoice_number, status')
      .eq('company_id', companyId)
      .gte('invoice_date', taxPeriod)
      .lt('invoice_date', this.getNextMonth(taxPeriod))
      .order('invoice_number');

    if (error) throw error;

    const totalInvoices = invoices.filter(i => i.status === 'posted').length;
    const cancelledInvoices = invoices.filter(i => i.status === 'cancelled').length;

    return {
      total_invoices: totalInvoices,
      total_cancelled_invoices: cancelledInvoices,
      total_credit_notes: 0, // Would be tracked separately
      total_debit_notes: 0, // Would be tracked separately
      invoice_number_range: {
        from: invoices[0]?.invoice_number || '',
        to: invoices[invoices.length - 1]?.invoice_number || '',
      },
    };
  }

  /**
   * Validate GSTR-1 data
   */
  private async validateGSTR1(data: GSTR1Data): Promise<ValidationError[]> {
    const errors: ValidationError[] = [];

    // Validate GSTIN format
    if (!this.isValidGSTIN(data.gstin)) {
      errors.push({
        field: 'gstin',
        message: 'Invalid GSTIN format',
        severity: 'error',
      });
    }

    // Validate B2B entries
    data.b2b.forEach((entry, index) => {
      if (!this.isValidGSTIN(entry.customer_gstin)) {
        errors.push({
          field: `b2b[${index}].customer_gstin`,
          message: `Invalid customer GSTIN: ${entry.customer_gstin}`,
          severity: 'error',
        });
      }

      if (!entry.invoice_number) {
        errors.push({
          field: `b2b[${index}].invoice_number`,
          message: 'Invoice number is required',
          severity: 'error',
        });
      }

      if (entry.items.length === 0) {
        errors.push({
          field: `b2b[${index}].items`,
          message: 'At least one item is required',
          severity: 'error',
        });
      }

      // Validate HSN codes
      entry.items.forEach((item, itemIndex) => {
        if (!item.hsn_code || item.hsn_code.length < 4) {
          errors.push({
            field: `b2b[${index}].items[${itemIndex}].hsn_code`,
            message: 'HSN code must be at least 4 digits',
            severity: 'warning',
          });
        }
      });
    });

    return errors;
  }

  /**
   * Fetch GSTR-2A data from GST portal
   * Requirement 5.2: Fetch GSTR-2A from GST portal
   */
  async fetchGSTR2A(
    companyId: string,
    taxPeriod: string
  ): Promise<GSTR2AData> {
    try {
      // In production, this would call the GST portal API
      // For now, we'll return a mock structure
      // This requires GST portal credentials and API integration

      const { data: company } = await supabase
        .from('companies')
        .select('gstin')
        .eq('id', companyId)
        .single();

      // TODO: Implement actual GST portal API call
      // const gstr2aData = await gstPortalClient.fetchGSTR2A(company.gstin, taxPeriod);

      // For now, return empty structure
      return {
        gstin: company?.gstin || '',
        tax_period: taxPeriod,
        b2b: [],
        b2ba: [],
        cdn: [],
        cdna: [],
        isd: [],
        impg: [],
        imps: [],
      };
    } catch (error) {
      console.error('Error fetching GSTR-2A:', error);
      throw new ApiError(ErrorCode.EXTERNAL_API_ERROR, 'Failed to fetch GSTR-2A from GST portal', { error });
    }
  }

  /**
   * Reconcile GSTR-2A with purchase invoices
   * Requirement 5.2: Match with purchase invoices and flag mismatches
   */
  async reconcileGSTR2A(
    companyId: string,
    taxPeriod: string
  ): Promise<ReconciliationResult> {
    try {
      // Fetch GSTR-2A data
      const gstr2aData = await this.fetchGSTR2A(companyId, taxPeriod);

      // Get purchase invoices for the period
      const { data: purchaseInvoices, error } = await supabase
        .from('purchase_orders')
        .select(`
          *,
          suppliers!inner(gstin, name)
        `)
        .eq('company_id', companyId)
        .gte('order_date', taxPeriod)
        .lt('order_date', this.getNextMonth(taxPeriod))
        .eq('status', 'received');

      if (error) throw error;

      const matched: ReconciliationMatch[] = [];
      const mismatches: ReconciliationMismatch[] = [];
      const unmatchedGSTR2A: GSTR2AB2BEntry[] = [];
      const unmatchedPurchases: any[] = [];

      // Create maps for efficient matching
      const gstr2aMap = new Map<string, GSTR2AB2BEntry>();
      gstr2aData.b2b.forEach(entry => {
        const key = `${entry.supplier_gstin}-${entry.invoice_number}`;
        gstr2aMap.set(key, entry);
      });

      const purchaseMap = new Map<string, any>();
      purchaseInvoices.forEach(invoice => {
        const key = `${invoice.suppliers.gstin}-${invoice.invoice_number}`;
        purchaseMap.set(key, invoice);
      });

      // Match GSTR-2A entries with purchase invoices
      gstr2aData.b2b.forEach(gstr2aEntry => {
        const key = `${gstr2aEntry.supplier_gstin}-${gstr2aEntry.invoice_number}`;
        const purchaseInvoice = purchaseMap.get(key);

        if (purchaseInvoice) {
          // Check for mismatches
          const amountDiff = Math.abs(gstr2aEntry.invoice_value - purchaseInvoice.total_amount);
          
          if (amountDiff > 1) { // Allow ₹1 tolerance for rounding
            mismatches.push({
              purchase_invoice_id: purchaseInvoice.id,
              gstr2a_entry: gstr2aEntry,
              mismatch_type: 'amount',
              expected_value: purchaseInvoice.total_amount,
              actual_value: gstr2aEntry.invoice_value,
              difference: amountDiff,
            });
          } else {
            matched.push({
              purchase_invoice_id: purchaseInvoice.id,
              gstr2a_entry: gstr2aEntry,
              match_confidence: 1.0,
              match_type: 'exact',
            });
          }

          purchaseMap.delete(key);
        } else {
          unmatchedGSTR2A.push(gstr2aEntry);
        }
      });

      // Remaining purchase invoices are unmatched
      purchaseMap.forEach(invoice => {
        unmatchedPurchases.push(invoice);
      });

      // Calculate ITC totals
      const totalITCClaimed = purchaseInvoices.reduce((sum, inv) => 
        sum + (inv.cgst_amount || 0) + (inv.sgst_amount || 0) + (inv.igst_amount || 0), 0
      );

      const totalITCAvailable = gstr2aData.b2b.reduce((sum, entry) => 
        sum + entry.items.reduce((itemSum, item) => 
          itemSum + item.cgst_amount + item.sgst_amount + item.igst_amount, 0
        ), 0
      );

      const summary: ReconciliationSummary = {
        total_gstr2a_entries: gstr2aData.b2b.length,
        total_purchase_invoices: purchaseInvoices.length,
        matched_count: matched.length,
        unmatched_gstr2a_count: unmatchedGSTR2A.length,
        unmatched_purchases_count: unmatchedPurchases.length,
        mismatch_count: mismatches.length,
        match_percentage: (matched.length / Math.max(gstr2aData.b2b.length, 1)) * 100,
        total_itc_claimed: totalITCClaimed,
        total_itc_available: totalITCAvailable,
        itc_difference: totalITCAvailable - totalITCClaimed,
      };

      return {
        matched,
        unmatched_gstr2a: unmatchedGSTR2A,
        unmatched_purchases: unmatchedPurchases,
        mismatches,
        summary,
      };
    } catch (error) {
      console.error('Error reconciling GSTR-2A:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to reconcile GSTR-2A', { error });
    }
  }

  /**
   * Prepare GSTR-3B return
   * Requirement 5.3: Auto-calculate tax liability, ITC available, and payment due
   */
  async prepareGSTR3B(
    companyId: string,
    taxPeriod: string
  ): Promise<GSTReturn> {
    try {
      // Get company details
      const { data: company } = await supabase
        .from('companies')
        .select('*')
        .eq('id', companyId)
        .single();

      // Get outward supplies (from GSTR-1)
      const gstr1 = await this.getReturn(companyId, 'GSTR1', taxPeriod);
      const gstr1Data = gstr1?.return_data as GSTR1Data;

      // Calculate outward supplies
      let outwardTaxableValue = 0;
      let outwardIGST = 0;
      let outwardCGST = 0;
      let outwardSGST = 0;
      let outwardCess = 0;

      if (gstr1Data) {
        // B2B supplies
        gstr1Data.b2b.forEach(entry => {
          entry.items.forEach(item => {
            outwardTaxableValue += item.taxable_value;
            outwardIGST += item.igst_amount;
            outwardCGST += item.cgst_amount;
            outwardSGST += item.sgst_amount;
            outwardCess += item.cess_amount;
          });
        });

        // B2C Large supplies
        gstr1Data.b2cl.forEach(entry => {
          outwardTaxableValue += entry.taxable_value;
          outwardIGST += entry.igst_amount;
          outwardCess += entry.cess_amount;
        });

        // B2C Small supplies
        gstr1Data.b2cs.forEach(entry => {
          outwardTaxableValue += entry.taxable_value;
          outwardCGST += entry.cgst_amount;
          outwardSGST += entry.sgst_amount;
          outwardIGST += entry.igst_amount;
          outwardCess += entry.cess_amount;
        });
      }

      // Get eligible ITC from reconciliation
      const reconciliation = await this.reconcileGSTR2A(companyId, taxPeriod);
      
      // Calculate eligible ITC
      const eligibleITC = {
        inputs: {
          integrated_tax: 0,
          central_tax: 0,
          state_tax: 0,
          cess: 0,
        },
        capital_goods: {
          integrated_tax: 0,
          central_tax: 0,
          state_tax: 0,
          cess: 0,
        },
        input_services: {
          integrated_tax: 0,
          central_tax: 0,
          state_tax: 0,
          cess: 0,
        },
        ineligible_itc: {
          integrated_tax: 0,
          central_tax: 0,
          state_tax: 0,
          cess: 0,
        },
      };

      // For now, put all ITC in inputs category
      reconciliation.matched.forEach(match => {
        match.gstr2a_entry.items.forEach(item => {
          eligibleITC.inputs.integrated_tax += item.igst_amount;
          eligibleITC.inputs.central_tax += item.cgst_amount;
          eligibleITC.inputs.state_tax += item.sgst_amount;
          eligibleITC.inputs.cess += item.cess_amount;
        });
      });

      // Calculate tax payable (output tax - ITC)
      const taxPayable = {
        integrated_tax: Math.max(0, outwardIGST - eligibleITC.inputs.integrated_tax),
        central_tax: Math.max(0, outwardCGST - eligibleITC.inputs.central_tax),
        state_tax: Math.max(0, outwardSGST - eligibleITC.inputs.state_tax),
        cess: Math.max(0, outwardCess - eligibleITC.inputs.cess),
      };

      const gstr3bData: GSTR3BData = {
        gstin: company?.gstin || '',
        tax_period: taxPeriod,
        legal_name: company?.legal_name || '',
        outward_supplies: {
          taxable_value: outwardTaxableValue,
          integrated_tax: outwardIGST,
          central_tax: outwardCGST,
          state_tax: outwardSGST,
          cess: outwardCess,
        },
        zero_rated_supplies: {
          taxable_value: 0,
          integrated_tax: 0,
        },
        eligible_itc: eligibleITC,
        exempt_supplies: {
          inter_state: 0,
          intra_state: 0,
        },
        tax_payable: taxPayable,
        tax_paid: {
          integrated_tax: 0,
          central_tax: 0,
          state_tax: 0,
          cess: 0,
          interest: 0,
          late_fee: 0,
        },
      };

      // Validate GSTR-3B data
      const validationErrors = await this.validateGSTR3B(gstr3bData);

      // Create or update return
      const returnData = {
        company_id: companyId,
        return_type: 'GSTR3B' as ReturnType,
        tax_period: taxPeriod,
        status: 'draft' as FilingStatus,
        prepared_date: new Date().toISOString(),
        return_data: gstr3bData,
        validation_errors: validationErrors,
      };

      const existing = await this.getReturn(companyId, 'GSTR3B', taxPeriod);

      if (existing) {
        const { data, error } = await supabase
          .from('gst_returns')
          .update(returnData)
          .eq('id', existing.id)
          .select()
          .single();

        if (error) throw error;
        return data as GSTReturn;
      } else {
        const { data, error } = await supabase
          .from('gst_returns')
          .insert(returnData)
          .select()
          .single();

        if (error) throw error;
        return data as GSTReturn;
      }
    } catch (error) {
      console.error('Error preparing GSTR-3B:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to prepare GSTR-3B', { error });
    }
  }

  /**
   * Validate GSTR-3B data
   */
  private async validateGSTR3B(data: GSTR3BData): Promise<ValidationError[]> {
    const errors: ValidationError[] = [];

    // Validate GSTIN
    if (!this.isValidGSTIN(data.gstin)) {
      errors.push({
        field: 'gstin',
        message: 'Invalid GSTIN format',
        severity: 'error',
      });
    }

    // Validate tax calculations
    const totalOutputTax = 
      data.outward_supplies.integrated_tax +
      data.outward_supplies.central_tax +
      data.outward_supplies.state_tax;

    const totalITC = 
      data.eligible_itc.inputs.integrated_tax +
      data.eligible_itc.inputs.central_tax +
      data.eligible_itc.inputs.state_tax +
      data.eligible_itc.capital_goods.integrated_tax +
      data.eligible_itc.capital_goods.central_tax +
      data.eligible_itc.capital_goods.state_tax +
      data.eligible_itc.input_services.integrated_tax +
      data.eligible_itc.input_services.central_tax +
      data.eligible_itc.input_services.state_tax;

    if (totalITC > totalOutputTax) {
      errors.push({
        field: 'eligible_itc',
        message: 'ITC claimed exceeds output tax liability',
        severity: 'warning',
      });
    }

    return errors;
  }

  /**
   * Submit return for CA review
   * Requirement 5.4: Route to assigned CA partner within 2 hours
   */
  async submitForCAReview(
    returnId: string,
    userId: string
  ): Promise<GSTReturn> {
    try {
      // Get the return
      const gstReturn = await this.getReturnById(returnId);

      if (gstReturn.status !== 'draft') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Only draft returns can be submitted for review'
        );
      }

      // Get assigned CA for the company
      const { data: assignment, error: assignmentError } = await supabase
        .from('client_ca_assignments')
        .select('ca_id')
        .eq('client_id', gstReturn.company_id)
        .contains('service_type', ['gst_filing'])
        .single();

      if (assignmentError || !assignment) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'No CA assigned for GST filing service'
        );
      }

      // Update return status
      const { data, error } = await supabase
        .from('gst_returns')
        .update({
          status: 'under_review',
          ca_id: assignment.ca_id,
          updated_at: new Date().toISOString(),
        })
        .eq('id', returnId)
        .select()
        .single();

      if (error) throw error;

      // Create filing task for CA
      await supabase.from('filing_tasks').insert({
        client_id: gstReturn.company_id,
        ca_id: assignment.ca_id,
        return_type: gstReturn.return_type,
        period: gstReturn.tax_period,
        status: 'under_review',
        gst_return_id: returnId,
      });

      // TODO: Send notification to CA
      // await notificationService.notifyCA(assignment.ca_id, returnId);

      return data as GSTReturn;
    } catch (error) {
      console.error('Error submitting for CA review:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to submit for CA review', { error });
    }
  }

  /**
   * CA approves return
   * Requirement 5.4: CA approval workflow
   */
  async approveReturn(
    returnId: string,
    caId: string,
    comments?: string
  ): Promise<GSTReturn> {
    try {
      const { data, error } = await supabase
        .from('gst_returns')
        .update({
          status: 'filed',
          ca_comments: comments,
          ca_approved_date: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', returnId)
        .eq('ca_id', caId)
        .select()
        .single();

      if (error) throw error;

      // Update filing task
      await supabase
        .from('filing_tasks')
        .update({
          status: 'approved',
          ca_comments: comments,
        })
        .eq('gst_return_id', returnId);

      return data as GSTReturn;
    } catch (error) {
      console.error('Error approving return:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to approve return', { error });
    }
  }

  /**
   * CA rejects return
   * Requirement 5.6: Show reasons for rejection
   */
  async rejectReturn(
    returnId: string,
    caId: string,
    reason: string
  ): Promise<GSTReturn> {
    try {
      const { data, error } = await supabase
        .from('gst_returns')
        .update({
          status: 'rejected',
          rejection_reason: reason,
          ca_comments: reason,
          updated_at: new Date().toISOString(),
        })
        .eq('id', returnId)
        .eq('ca_id', caId)
        .select()
        .single();

      if (error) throw error;

      // Update filing task
      await supabase
        .from('filing_tasks')
        .update({
          status: 'rejected',
          ca_comments: reason,
        })
        .eq('gst_return_id', returnId);

      return data as GSTReturn;
    } catch (error) {
      console.error('Error rejecting return:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to reject return', { error });
    }
  }

  /**
   * File return on GST portal
   * Requirement 5.4: File on GST portal with OTP verification
   */
  async fileReturn(
    returnId: string,
    otp: string
  ): Promise<GSTReturn> {
    try {
      const gstReturn = await this.getReturnById(returnId);

      if (gstReturn.status !== 'filed') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Return must be approved before filing'
        );
      }

      // TODO: Implement actual GST portal filing
      // const result = await gstPortalClient.fileReturn(gstReturn.return_data, otp);

      // For now, just update the status
      const { data, error } = await supabase
        .from('gst_returns')
        .update({
          filed_date: new Date().toISOString(),
          acknowledgement_number: `ACK${Date.now()}`, // Mock acknowledgement
          updated_at: new Date().toISOString(),
        })
        .eq('id', returnId)
        .select()
        .single();

      if (error) throw error;

      return data as GSTReturn;
    } catch (error) {
      console.error('Error filing return:', error);
      throw new ApiError(ErrorCode.EXTERNAL_API_ERROR, 'Failed to file return on GST portal', { error });
    }
  }

  /**
   * Get filing deadlines
   * Requirement 5.7: Alerts 7, 3, and 1 day before deadlines
   */
  async getFilingDeadlines(companyId: string): Promise<FilingDeadline[]> {
    try {
      const deadlines: FilingDeadline[] = [];
      const today = new Date();

      // Get current and previous months
      const currentMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      const previousMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);

      // GSTR-1 deadline: 11th of next month
      const gstr1Deadline = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 11);
      const gstr1Filed = await this.isReturnFiled(companyId, 'GSTR1', this.formatTaxPeriod(previousMonth));

      deadlines.push({
        return_type: 'GSTR1',
        tax_period: this.formatTaxPeriod(previousMonth),
        due_date: gstr1Deadline.toISOString().split('T')[0],
        days_remaining: Math.ceil((gstr1Deadline.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)),
        status: gstr1Filed ? 'filed' : (gstr1Deadline < today ? 'overdue' : 'pending'),
      });

      // GSTR-3B deadline: 20th of next month
      const gstr3bDeadline = new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1, 20);
      const gstr3bFiled = await this.isReturnFiled(companyId, 'GSTR3B', this.formatTaxPeriod(previousMonth));

      deadlines.push({
        return_type: 'GSTR3B',
        tax_period: this.formatTaxPeriod(previousMonth),
        due_date: gstr3bDeadline.toISOString().split('T')[0],
        days_remaining: Math.ceil((gstr3bDeadline.getTime() - today.getTime()) / (1000 * 60 * 60 * 24)),
        status: gstr3bFiled ? 'filed' : (gstr3bDeadline < today ? 'overdue' : 'pending'),
      });

      return deadlines;
    } catch (error) {
      console.error('Error getting filing deadlines:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to get filing deadlines', { error });
    }
  }

  /**
   * Check ITC mismatches and create alerts
   * Requirement 5.8: Alert when mismatch exceeds ₹10,000
   */
  async checkITCMismatches(
    companyId: string,
    taxPeriod: string
  ): Promise<ITCMismatchAlert[]> {
    try {
      const reconciliation = await this.reconcileGSTR2A(companyId, taxPeriod);
      const alerts: ITCMismatchAlert[] = [];

      // Check for large mismatches
      reconciliation.mismatches.forEach(mismatch => {
        if (Math.abs(mismatch.difference) > 10000) {
          alerts.push({
            id: `${companyId}-${taxPeriod}-${mismatch.purchase_invoice_id}`,
            company_id: companyId,
            tax_period: taxPeriod,
            mismatch_amount: mismatch.difference,
            threshold_exceeded: true,
            supplier_gstin: mismatch.gstr2a_entry.supplier_gstin,
            supplier_name: mismatch.gstr2a_entry.supplier_name,
            invoice_number: mismatch.gstr2a_entry.invoice_number,
            suggested_action: 'Contact supplier to verify invoice details and request correction',
            created_at: new Date().toISOString(),
          });
        }
      });

      // Check for unmatched GSTR-2A entries
      reconciliation.unmatched_gstr2a.forEach(entry => {
        const totalTax = entry.items.reduce((sum, item) => 
          sum + item.cgst_amount + item.sgst_amount + item.igst_amount, 0
        );

        if (totalTax > 10000) {
          alerts.push({
            id: `${companyId}-${taxPeriod}-${entry.invoice_number}`,
            company_id: companyId,
            tax_period: taxPeriod,
            mismatch_amount: totalTax,
            threshold_exceeded: true,
            supplier_gstin: entry.supplier_gstin,
            supplier_name: entry.supplier_name,
            invoice_number: entry.invoice_number,
            suggested_action: 'Invoice found in GSTR-2A but not in your records. Verify if invoice was received',
            created_at: new Date().toISOString(),
          });
        }
      });

      // Store alerts in database
      if (alerts.length > 0) {
        await supabase.from('itc_mismatch_alerts').upsert(alerts);
      }

      return alerts;
    } catch (error) {
      console.error('Error checking ITC mismatches:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to check ITC mismatches', { error });
    }
  }

  /**
   * Prepare annual return GSTR-9
   * Requirement 5.9: GSTR-9 (annual return)
   */
  async prepareGSTR9(
    companyId: string,
    financialYear: string // Format: YYYY-YYYY (e.g., 2023-2024)
  ): Promise<GSTReturn> {
    try {
      // Get all monthly returns for the financial year
      const startMonth = `${financialYear.split('-')[0]}-04-01`;
      const endMonth = `${financialYear.split('-')[1]}-03-01`;

      // Aggregate data from all GSTR-1 and GSTR-3B returns
      const { data: returns, error } = await supabase
        .from('gst_returns')
        .select('*')
        .eq('company_id', companyId)
        .in('return_type', ['GSTR1', 'GSTR3B'])
        .gte('tax_period', startMonth)
        .lte('tax_period', endMonth)
        .eq('status', 'filed');

      if (error) throw error;

      // TODO: Implement GSTR-9 aggregation logic
      // This would aggregate all monthly data into annual format

      const gstr9Data = {
        gstin: '',
        financial_year: financialYear,
        // ... aggregate data from monthly returns
      };

      const returnData = {
        company_id: companyId,
        return_type: 'GSTR9' as ReturnType,
        tax_period: startMonth,
        status: 'draft' as FilingStatus,
        prepared_date: new Date().toISOString(),
        return_data: gstr9Data,
        validation_errors: [],
      };

      const { data, error: insertError } = await supabase
        .from('gst_returns')
        .insert(returnData)
        .select()
        .single();

      if (insertError) throw insertError;

      return data as GSTReturn;
    } catch (error) {
      console.error('Error preparing GSTR-9:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to prepare GSTR-9', { error });
    }
  }

  /**
   * Get audit trail for a return
   * Requirement 5.10: Maintain all filed returns, acknowledgements, and payment challans
   */
  async getReturnAuditTrail(returnId: string): Promise<any[]> {
    try {
      const { data, error } = await supabase
        .from('audit_logs')
        .select('*')
        .eq('entity_type', 'gst_return')
        .eq('entity_id', returnId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      return data;
    } catch (error) {
      console.error('Error getting return audit trail:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to get return audit trail', { error });
    }
  }

  // =====================================================
  // HELPER METHODS
  // =====================================================

  /**
   * Get a return by ID
   */
  async getReturnById(returnId: string): Promise<GSTReturn> {
    const { data, error } = await supabase
      .from('gst_returns')
      .select('*')
      .eq('id', returnId)
      .single();

    if (error) throw error;
    return data as GSTReturn;
  }

  /**
   * Get a return by company, type, and period
   */
  async getReturn(
    companyId: string,
    returnType: ReturnType,
    taxPeriod: string
  ): Promise<GSTReturn | null> {
    const { data, error } = await supabase
      .from('gst_returns')
      .select('*')
      .eq('company_id', companyId)
      .eq('return_type', returnType)
      .eq('tax_period', taxPeriod)
      .single();

    if (error && error.code !== 'PGRST116') throw error; // PGRST116 = not found
    return data as GSTReturn | null;
  }

  /**
   * Get all returns for a company
   */
  async getReturns(
    companyId: string,
    filters?: {
      return_type?: ReturnType;
      status?: FilingStatus;
      from_period?: string;
      to_period?: string;
    }
  ): Promise<GSTReturn[]> {
    let query = supabase
      .from('gst_returns')
      .select('*')
      .eq('company_id', companyId)
      .order('tax_period', { ascending: false });

    if (filters?.return_type) {
      query = query.eq('return_type', filters.return_type);
    }

    if (filters?.status) {
      query = query.eq('status', filters.status);
    }

    if (filters?.from_period) {
      query = query.gte('tax_period', filters.from_period);
    }

    if (filters?.to_period) {
      query = query.lte('tax_period', filters.to_period);
    }

    const { data, error } = await query;

    if (error) throw error;
    return data as GSTReturn[];
  }

  /**
   * Check if a return is filed
   */
  private async isReturnFiled(
    companyId: string,
    returnType: ReturnType,
    taxPeriod: string
  ): Promise<boolean> {
    const gstReturn = await this.getReturn(companyId, returnType, taxPeriod);
    return gstReturn?.status === 'filed';
  }

  /**
   * Get next month from a tax period
   */
  private getNextMonth(taxPeriod: string): string {
    const date = new Date(taxPeriod);
    date.setMonth(date.getMonth() + 1);
    return this.formatTaxPeriod(date);
  }

  /**
   * Format date as tax period (YYYY-MM-01)
   */
  private formatTaxPeriod(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    return `${year}-${month}-01`;
  }

  /**
   * Validate GSTIN format
   */
  private isValidGSTIN(gstin: string): boolean {
    // GSTIN format: 2 digits (state code) + 10 alphanumeric (PAN) + 1 digit (entity number) + 1 letter (Z) + 1 alphanumeric (checksum)
    const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
    return gstinRegex.test(gstin);
  }

  /**
   * Schedule automatic GSTR-1 preparation
   * Requirement 5.1: Prepare by 10th of every month
   */
  async scheduleAutomaticPreparation(companyId: string): Promise<void> {
    // This would be called by a cron job or scheduled task
    // For now, it's a placeholder for the scheduling logic
    const today = new Date();
    const currentDay = today.getDate();

    // Prepare GSTR-1 on the 5th of every month for previous month
    if (currentDay === 5) {
      const previousMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const taxPeriod = this.formatTaxPeriod(previousMonth);
      
      try {
        await this.prepareGSTR1(companyId, taxPeriod);
        console.log(`GSTR-1 prepared for ${companyId} for period ${taxPeriod}`);
      } catch (error) {
        console.error(`Failed to prepare GSTR-1 for ${companyId}:`, error);
      }
    }

    // Prepare GSTR-3B on the 15th of every month for previous month
    if (currentDay === 15) {
      const previousMonth = new Date(today.getFullYear(), today.getMonth() - 1, 1);
      const taxPeriod = this.formatTaxPeriod(previousMonth);
      
      try {
        await this.prepareGSTR3B(companyId, taxPeriod);
        console.log(`GSTR-3B prepared for ${companyId} for period ${taxPeriod}`);
      } catch (error) {
        console.error(`Failed to prepare GSTR-3B for ${companyId}:`, error);
      }
    }
  }
}

// Export singleton instance
export const gstFilingService = new GSTFilingService();
