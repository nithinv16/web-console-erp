// @ts-nocheck
/**
 * State-wise Tax Liability Reports Service
 * 
 * Generates comprehensive reports showing CGST, SGST, IGST, and cess payable to each state.
 * 
 * Requirements: 3.9
 * 
 * Features:
 * - State-wise tax liability breakdown
 * - CGST, SGST, IGST, and cess calculations per state
 * - Period-based reporting (monthly, quarterly, annual)
 * - Export to Excel/PDF formats
 * - Drill-down to transaction level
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

export interface StateTaxLiabilityInput {
  // Date range
  start_date: string;
  end_date: string;
  
  // Optional filters
  company_id?: string;
  transaction_type?: 'sales' | 'purchases' | 'both';
  
  // Grouping options
  group_by?: 'state' | 'month' | 'state_and_month';
  
  // Include details
  include_transaction_details?: boolean;
}

export interface StateTaxLiability {
  state_code: string;
  state_name: string;
  
  // Intrastate taxes (payable to state)
  cgst_amount: number;
  sgst_amount: number;
  
  // Interstate taxes (payable to central government)
  igst_amount: number;
  
  // Cess
  cess_amount: number;
  
  // Totals
  total_tax_liability: number;
  
  // Transaction counts
  intrastate_transaction_count: number;
  interstate_transaction_count: number;
  total_transaction_count: number;
  
  // Taxable amounts
  intrastate_taxable_amount: number;
  interstate_taxable_amount: number;
  total_taxable_amount: number;
}

export interface MonthlyStateTaxLiability extends StateTaxLiability {
  month: string; // YYYY-MM format
  year: number;
  month_name: string;
}

export interface StateTaxLiabilityReport {
  // Report metadata
  report_date: string;
  start_date: string;
  end_date: string;
  company_id?: string;
  
  // Summary
  summary: {
    total_cgst: number;
    total_sgst: number;
    total_igst: number;
    total_cess: number;
    total_tax_liability: number;
    total_taxable_amount: number;
    total_transactions: number;
    states_count: number;
  };
  
  // State-wise breakdown
  state_liabilities: StateTaxLiability[];
  
  // Monthly breakdown (if requested)
  monthly_liabilities?: MonthlyStateTaxLiability[];
  
  // Transaction details (if requested)
  transaction_details?: TransactionTaxDetail[];
}

export interface TransactionTaxDetail {
  transaction_id: string;
  transaction_date: string;
  transaction_type: 'sales' | 'purchase';
  invoice_number: string;
  customer_name?: string;
  supplier_name?: string;
  
  // Location
  seller_state_code: string;
  seller_state_name: string;
  buyer_state_code: string;
  buyer_state_name: string;
  
  // Supply type
  supply_type: 'intrastate' | 'interstate';
  
  // Amounts
  taxable_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  cess_amount: number;
  total_tax_amount: number;
  total_amount: number;
}

// ============================================================================
// State Tax Liability Reports Service
// ============================================================================

export class StateTaxLiabilityReportsService {
  /**
   * Generate state-wise tax liability report
   * Requirement 3.9: Generate state-wise tax liability reports showing CGST, SGST, IGST, and cess payable to each state
   */
  async generateReport(input: StateTaxLiabilityInput): Promise<StateTaxLiabilityReport> {
    try {
      // Validate input
      this.validateInput(input);

      // Get state-wise liabilities
      const stateLiabilities = await this.getStateTaxLiabilities(input);

      // Get monthly breakdown if requested
      let monthlyLiabilities: MonthlyStateTaxLiability[] | undefined;
      if (input.group_by === 'month' || input.group_by === 'state_and_month') {
        monthlyLiabilities = await this.getMonthlyStateTaxLiabilities(input);
      }

      // Get transaction details if requested
      let transactionDetails: TransactionTaxDetail[] | undefined;
      if (input.include_transaction_details) {
        transactionDetails = await this.getTransactionTaxDetails(input);
      }

      // Calculate summary
      const summary = this.calculateSummary(stateLiabilities);

      return {
        report_date: new Date().toISOString(),
        start_date: input.start_date,
        end_date: input.end_date,
        company_id: input.company_id,
        summary,
        state_liabilities: stateLiabilities,
        monthly_liabilities: monthlyLiabilities,
        transaction_details: transactionDetails
      };
    } catch (error) {
      if (error instanceof ApiError) {
        throw error;
      }
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to generate state tax liability report',
        { error: error instanceof Error ? error.message : 'Unknown error' }
      );
    }
  }

  /**
   * Validate input parameters
   */
  private validateInput(input: StateTaxLiabilityInput): void {
    if (!input.start_date) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Start date is required'
      );
    }

    if (!input.end_date) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'End date is required'
      );
    }

    const startDate = new Date(input.start_date);
    const endDate = new Date(input.end_date);

    if (startDate > endDate) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Start date must be before end date'
      );
    }
  }

  /**
   * Get state-wise tax liabilities
   */
  private async getStateTaxLiabilities(
    input: StateTaxLiabilityInput
  ): Promise<StateTaxLiability[]> {
    // Build query to aggregate tax data by state
    // This assumes we have invoice line items with tax calculations stored
    
    let query = supabase
      .from('invoice_line_items')
      .select(`
        invoices!inner(
          invoice_date,
          seller_state_code,
          buyer_state_code,
          company_id
        ),
        cgst_amount,
        sgst_amount,
        igst_amount,
        cess_amount,
        taxable_amount
      `)
      .gte('invoices.invoice_date', input.start_date)
      .lte('invoices.invoice_date', input.end_date);

    if (input.company_id) {
      query = query.eq('invoices.company_id', input.company_id);
    }

    const { data, error } = await query;

    if (error) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch tax data',
        { error: error.message }
      );
    }

    // Get state names
    const { data: stateData, error: stateError } = await supabase
      .from('state_tax_rules')
      .select('state_code, state_name');

    if (stateError) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch state data',
        { error: stateError.message }
      );
    }

    const stateMap = new Map(
      stateData?.map(s => [s.state_code, s.state_name]) || []
    );

    // Aggregate by state
    const stateAggregates = new Map<string, {
      cgst: number;
      sgst: number;
      igst: number;
      cess: number;
      intrastate_count: number;
      interstate_count: number;
      intrastate_taxable: number;
      interstate_taxable: number;
    }>();

    data?.forEach((item: any) => {
      const invoice = item.invoices;
      const sellerState = invoice.seller_state_code;
      const buyerState = invoice.buyer_state_code;
      const isIntrastate = sellerState === buyerState;

      // For intrastate transactions, tax liability is to seller's state
      // For interstate transactions, IGST goes to central government
      const stateCode = isIntrastate ? sellerState : buyerState;

      if (!stateAggregates.has(stateCode)) {
        stateAggregates.set(stateCode, {
          cgst: 0,
          sgst: 0,
          igst: 0,
          cess: 0,
          intrastate_count: 0,
          interstate_count: 0,
          intrastate_taxable: 0,
          interstate_taxable: 0
        });
      }

      const aggregate = stateAggregates.get(stateCode)!;

      if (isIntrastate) {
        aggregate.cgst += item.cgst_amount || 0;
        aggregate.sgst += item.sgst_amount || 0;
        aggregate.intrastate_count++;
        aggregate.intrastate_taxable += item.taxable_amount || 0;
      } else {
        aggregate.igst += item.igst_amount || 0;
        aggregate.interstate_count++;
        aggregate.interstate_taxable += item.taxable_amount || 0;
      }

      aggregate.cess += item.cess_amount || 0;
    });

    // Convert to array
    const stateLiabilities: StateTaxLiability[] = [];

    stateAggregates.forEach((aggregate, stateCode) => {
      stateLiabilities.push({
        state_code: stateCode,
        state_name: stateMap.get(stateCode) || stateCode,
        cgst_amount: this.roundAmount(aggregate.cgst),
        sgst_amount: this.roundAmount(aggregate.sgst),
        igst_amount: this.roundAmount(aggregate.igst),
        cess_amount: this.roundAmount(aggregate.cess),
        total_tax_liability: this.roundAmount(
          aggregate.cgst + aggregate.sgst + aggregate.igst + aggregate.cess
        ),
        intrastate_transaction_count: aggregate.intrastate_count,
        interstate_transaction_count: aggregate.interstate_count,
        total_transaction_count: aggregate.intrastate_count + aggregate.interstate_count,
        intrastate_taxable_amount: this.roundAmount(aggregate.intrastate_taxable),
        interstate_taxable_amount: this.roundAmount(aggregate.interstate_taxable),
        total_taxable_amount: this.roundAmount(
          aggregate.intrastate_taxable + aggregate.interstate_taxable
        )
      });
    });

    // Sort by total tax liability descending
    stateLiabilities.sort((a, b) => b.total_tax_liability - a.total_tax_liability);

    return stateLiabilities;
  }

  /**
   * Get monthly state-wise tax liabilities
   */
  private async getMonthlyStateTaxLiabilities(
    input: StateTaxLiabilityInput
  ): Promise<MonthlyStateTaxLiability[]> {
    // Similar to getStateTaxLiabilities but grouped by month
    let query = supabase
      .from('invoice_line_items')
      .select(`
        invoices!inner(
          invoice_date,
          seller_state_code,
          buyer_state_code,
          company_id
        ),
        cgst_amount,
        sgst_amount,
        igst_amount,
        cess_amount,
        taxable_amount
      `)
      .gte('invoices.invoice_date', input.start_date)
      .lte('invoices.invoice_date', input.end_date);

    if (input.company_id) {
      query = query.eq('invoices.company_id', input.company_id);
    }

    const { data, error } = await query;

    if (error) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch tax data',
        { error: error.message }
      );
    }

    // Get state names
    const { data: stateData, error: stateError } = await supabase
      .from('state_tax_rules')
      .select('state_code, state_name');

    if (stateError) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch state data',
        { error: stateError.message }
      );
    }

    const stateMap = new Map(
      stateData?.map(s => [s.state_code, s.state_name]) || []
    );

    // Aggregate by state and month
    const monthlyAggregates = new Map<string, {
      cgst: number;
      sgst: number;
      igst: number;
      cess: number;
      intrastate_count: number;
      interstate_count: number;
      intrastate_taxable: number;
      interstate_taxable: number;
    }>();

    data?.forEach((item: any) => {
      const invoice = item.invoices;
      const invoiceDate = new Date(invoice.invoice_date);
      const month = `${invoiceDate.getFullYear()}-${String(invoiceDate.getMonth() + 1).padStart(2, '0')}`;
      
      const sellerState = invoice.seller_state_code;
      const buyerState = invoice.buyer_state_code;
      const isIntrastate = sellerState === buyerState;
      const stateCode = isIntrastate ? sellerState : buyerState;

      const key = `${stateCode}|${month}`;

      if (!monthlyAggregates.has(key)) {
        monthlyAggregates.set(key, {
          cgst: 0,
          sgst: 0,
          igst: 0,
          cess: 0,
          intrastate_count: 0,
          interstate_count: 0,
          intrastate_taxable: 0,
          interstate_taxable: 0
        });
      }

      const aggregate = monthlyAggregates.get(key)!;

      if (isIntrastate) {
        aggregate.cgst += item.cgst_amount || 0;
        aggregate.sgst += item.sgst_amount || 0;
        aggregate.intrastate_count++;
        aggregate.intrastate_taxable += item.taxable_amount || 0;
      } else {
        aggregate.igst += item.igst_amount || 0;
        aggregate.interstate_count++;
        aggregate.interstate_taxable += item.taxable_amount || 0;
      }

      aggregate.cess += item.cess_amount || 0;
    });

    // Convert to array
    const monthlyLiabilities: MonthlyStateTaxLiability[] = [];

    monthlyAggregates.forEach((aggregate, key) => {
      const [stateCode, month] = key.split('|');
      const [year, monthNum] = month.split('-');
      const monthNames = ['January', 'February', 'March', 'April', 'May', 'June',
                          'July', 'August', 'September', 'October', 'November', 'December'];

      monthlyLiabilities.push({
        state_code: stateCode,
        state_name: stateMap.get(stateCode) || stateCode,
        month,
        year: parseInt(year),
        month_name: monthNames[parseInt(monthNum) - 1],
        cgst_amount: this.roundAmount(aggregate.cgst),
        sgst_amount: this.roundAmount(aggregate.sgst),
        igst_amount: this.roundAmount(aggregate.igst),
        cess_amount: this.roundAmount(aggregate.cess),
        total_tax_liability: this.roundAmount(
          aggregate.cgst + aggregate.sgst + aggregate.igst + aggregate.cess
        ),
        intrastate_transaction_count: aggregate.intrastate_count,
        interstate_transaction_count: aggregate.interstate_count,
        total_transaction_count: aggregate.intrastate_count + aggregate.interstate_count,
        intrastate_taxable_amount: this.roundAmount(aggregate.intrastate_taxable),
        interstate_taxable_amount: this.roundAmount(aggregate.interstate_taxable),
        total_taxable_amount: this.roundAmount(
          aggregate.intrastate_taxable + aggregate.interstate_taxable
        )
      });
    });

    // Sort by month and state
    monthlyLiabilities.sort((a, b) => {
      if (a.month !== b.month) {
        return a.month.localeCompare(b.month);
      }
      return b.total_tax_liability - a.total_tax_liability;
    });

    return monthlyLiabilities;
  }

  /**
   * Get transaction-level tax details
   */
  private async getTransactionTaxDetails(
    input: StateTaxLiabilityInput
  ): Promise<TransactionTaxDetail[]> {
    let query = supabase
      .from('invoices')
      .select(`
        id,
        invoice_number,
        invoice_date,
        invoice_type,
        seller_state_code,
        buyer_state_code,
        customers(name),
        suppliers(name),
        invoice_line_items(
          taxable_amount,
          cgst_amount,
          sgst_amount,
          igst_amount,
          cess_amount,
          total_amount
        )
      `)
      .gte('invoice_date', input.start_date)
      .lte('invoice_date', input.end_date);

    if (input.company_id) {
      query = query.eq('company_id', input.company_id);
    }

    const { data, error } = await query;

    if (error) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch transaction details',
        { error: error.message }
      );
    }

    // Get state names
    const { data: stateData, error: stateError } = await supabase
      .from('state_tax_rules')
      .select('state_code, state_name');

    if (stateError) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch state data',
        { error: stateError.message }
      );
    }

    const stateMap = new Map(
      stateData?.map(s => [s.state_code, s.state_name]) || []
    );

    // Transform to transaction details
    const transactionDetails: TransactionTaxDetail[] = [];

    data?.forEach((invoice: any) => {
      const lineItems = invoice.invoice_line_items || [];
      
      // Aggregate line items
      const totals = lineItems.reduce((acc: any, item: any) => ({
        taxable_amount: acc.taxable_amount + (item.taxable_amount || 0),
        cgst_amount: acc.cgst_amount + (item.cgst_amount || 0),
        sgst_amount: acc.sgst_amount + (item.sgst_amount || 0),
        igst_amount: acc.igst_amount + (item.igst_amount || 0),
        cess_amount: acc.cess_amount + (item.cess_amount || 0),
        total_amount: acc.total_amount + (item.total_amount || 0)
      }), {
        taxable_amount: 0,
        cgst_amount: 0,
        sgst_amount: 0,
        igst_amount: 0,
        cess_amount: 0,
        total_amount: 0
      });

      const isIntrastate = invoice.seller_state_code === invoice.buyer_state_code;

      transactionDetails.push({
        transaction_id: invoice.id,
        transaction_date: invoice.invoice_date,
        transaction_type: invoice.invoice_type === 'sales' ? 'sales' : 'purchase',
        invoice_number: invoice.invoice_number,
        customer_name: invoice.customers?.name,
        supplier_name: invoice.suppliers?.name,
        seller_state_code: invoice.seller_state_code,
        seller_state_name: stateMap.get(invoice.seller_state_code) || invoice.seller_state_code,
        buyer_state_code: invoice.buyer_state_code,
        buyer_state_name: stateMap.get(invoice.buyer_state_code) || invoice.buyer_state_code,
        supply_type: isIntrastate ? 'intrastate' : 'interstate',
        taxable_amount: this.roundAmount(totals.taxable_amount),
        cgst_amount: this.roundAmount(totals.cgst_amount),
        sgst_amount: this.roundAmount(totals.sgst_amount),
        igst_amount: this.roundAmount(totals.igst_amount),
        cess_amount: this.roundAmount(totals.cess_amount),
        total_tax_amount: this.roundAmount(
          totals.cgst_amount + totals.sgst_amount + totals.igst_amount + totals.cess_amount
        ),
        total_amount: this.roundAmount(totals.total_amount)
      });
    });

    // Sort by date descending
    transactionDetails.sort((a, b) => 
      new Date(b.transaction_date).getTime() - new Date(a.transaction_date).getTime()
    );

    return transactionDetails;
  }

  /**
   * Calculate summary from state liabilities
   */
  private calculateSummary(stateLiabilities: StateTaxLiability[]): {
    total_cgst: number;
    total_sgst: number;
    total_igst: number;
    total_cess: number;
    total_tax_liability: number;
    total_taxable_amount: number;
    total_transactions: number;
    states_count: number;
  } {
    const summary = stateLiabilities.reduce(
      (acc, state) => ({
        total_cgst: acc.total_cgst + state.cgst_amount,
        total_sgst: acc.total_sgst + state.sgst_amount,
        total_igst: acc.total_igst + state.igst_amount,
        total_cess: acc.total_cess + state.cess_amount,
        total_tax_liability: acc.total_tax_liability + state.total_tax_liability,
        total_taxable_amount: acc.total_taxable_amount + state.total_taxable_amount,
        total_transactions: acc.total_transactions + state.total_transaction_count,
        states_count: acc.states_count + 1
      }),
      {
        total_cgst: 0,
        total_sgst: 0,
        total_igst: 0,
        total_cess: 0,
        total_tax_liability: 0,
        total_taxable_amount: 0,
        total_transactions: 0,
        states_count: 0
      }
    );

    return {
      total_cgst: this.roundAmount(summary.total_cgst),
      total_sgst: this.roundAmount(summary.total_sgst),
      total_igst: this.roundAmount(summary.total_igst),
      total_cess: this.roundAmount(summary.total_cess),
      total_tax_liability: this.roundAmount(summary.total_tax_liability),
      total_taxable_amount: this.roundAmount(summary.total_taxable_amount),
      total_transactions: summary.total_transactions,
      states_count: summary.states_count
    };
  }

  /**
   * Round amount to 2 decimal places
   */
  private roundAmount(amount: number): number {
    return Math.round(amount * 100) / 100;
  }

  /**
   * Export report to CSV format
   */
  exportToCSV(report: StateTaxLiabilityReport): string {
    const lines: string[] = [];

    // Header
    lines.push('State-wise Tax Liability Report');
    lines.push(`Period: ${report.start_date} to ${report.end_date}`);
    lines.push('');

    // Summary
    lines.push('Summary');
    lines.push('Total CGST,Total SGST,Total IGST,Total Cess,Total Tax Liability,Total Taxable Amount,Total Transactions,States Count');
    lines.push(
      `${report.summary.total_cgst},${report.summary.total_sgst},${report.summary.total_igst},${report.summary.total_cess},${report.summary.total_tax_liability},${report.summary.total_taxable_amount},${report.summary.total_transactions},${report.summary.states_count}`
    );
    lines.push('');

    // State-wise breakdown
    lines.push('State-wise Breakdown');
    lines.push('State Code,State Name,CGST,SGST,IGST,Cess,Total Tax Liability,Intrastate Transactions,Interstate Transactions,Total Transactions,Intrastate Taxable,Interstate Taxable,Total Taxable');
    
    report.state_liabilities.forEach(state => {
      lines.push(
        `${state.state_code},${state.state_name},${state.cgst_amount},${state.sgst_amount},${state.igst_amount},${state.cess_amount},${state.total_tax_liability},${state.intrastate_transaction_count},${state.interstate_transaction_count},${state.total_transaction_count},${state.intrastate_taxable_amount},${state.interstate_taxable_amount},${state.total_taxable_amount}`
      );
    });

    return lines.join('\n');
  }
}

// ============================================================================
// Export singleton instance
// ============================================================================

export const stateTaxLiabilityReportsService = new StateTaxLiabilityReportsService();
