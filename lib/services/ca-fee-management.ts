// @ts-nocheck
/**
 * CA Fee Management Service
 * 
 * Handles fee calculation, invoice generation, and payment tracking
 * for CA services provided to clients.
 * 
 * Requirements: 6.7
 */

import { createClient } from '@/lib/supabase';

export interface FeeStructure {
  type: 'per_return' | 'monthly_retainer' | 'percentage_turnover' | 'custom';
  gst_filing_fee?: number;
  tds_filing_fee?: number;
  audit_fee?: number;
  tax_planning_fee?: number;
  bookkeeping_fee?: number;
  percentage_rate?: number; // For percentage-based fees
  minimum_fee?: number;
  currency: string;
}

export interface InvoiceLineItem {
  description: string;
  service_type: string;
  quantity: number;
  rate: number;
  amount: number;
}

export interface InvoiceRequest {
  ca_id: string;
  client_id: string;
  filing_task_id?: string;
  line_items: InvoiceLineItem[];
  notes?: string;
  due_days?: number; // Days until payment is due
}

export class CAFeeManagementService {
  private supabase;
  private readonly GST_RATE = 0.18; // 18% GST on professional services

  constructor() {
    this.supabase = createClient();
  }

  /**
   * Calculate fee for a filing task based on fee structure
   */
  async calculateFee(
    assignmentId: string,
    serviceType: string,
    additionalParams?: {
      turnover?: number;
      complexity?: 'simple' | 'medium' | 'complex';
    }
  ) {
    try {
      // Get fee structure from assignment
      const { data: assignment, error } = await this.supabase
        .from('client_ca_assignments')
        .select('fee_structure')
        .eq('id', assignmentId)
        .single();

      if (error) throw error;

      const feeStructure = assignment.fee_structure as FeeStructure;
      let baseFee = 0;

      // Calculate base fee based on structure type
      switch (feeStructure.type) {
        case 'per_return':
          baseFee = this.calculatePerReturnFee(feeStructure, serviceType);
          break;

        case 'percentage_turnover':
          if (!additionalParams?.turnover) {
            throw new Error('Turnover is required for percentage-based fees');
          }
          baseFee = this.calculatePercentageFee(
            feeStructure,
            additionalParams.turnover
          );
          break;

        case 'monthly_retainer':
          baseFee = feeStructure.gst_filing_fee || 0;
          break;

        case 'custom':
          // Custom fees need to be manually specified
          baseFee = 0;
          break;
      }

      // Apply complexity multiplier if provided
      if (additionalParams?.complexity) {
        const multipliers = { simple: 1.0, medium: 1.5, complex: 2.0 };
        baseFee *= multipliers[additionalParams.complexity];
      }

      // Calculate GST
      const gstAmount = baseFee * this.GST_RATE;
      const totalAmount = baseFee + gstAmount;

      return {
        success: true,
        fee: {
          base_fee: baseFee,
          gst_amount: gstAmount,
          total_amount: totalAmount,
          currency: feeStructure.currency
        }
      };
    } catch (error) {
      console.error('Error calculating fee:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to calculate fee'
      };
    }
  }

  /**
   * Generate invoice for CA services
   */
  async generateInvoice(request: InvoiceRequest) {
    try {
      // Calculate totals
      const subtotal = request.line_items.reduce((sum, item) => sum + item.amount, 0);
      const gstAmount = subtotal * this.GST_RATE;
      const totalAmount = subtotal + gstAmount;

      // Generate invoice number
      const invoiceNumber = await this.generateInvoiceNumber(request.ca_id);

      // Calculate due date
      const invoiceDate = new Date();
      const dueDate = new Date();
      dueDate.setDate(dueDate.getDate() + (request.due_days || 15));

      // Insert invoice
      const { data: invoice, error } = await this.supabase
        .from('ca_fee_invoices')
        .insert({
          ca_id: request.ca_id,
          client_id: request.client_id,
          filing_task_id: request.filing_task_id,
          invoice_number: invoiceNumber,
          invoice_date: invoiceDate.toISOString().split('T')[0],
          due_date: dueDate.toISOString().split('T')[0],
          subtotal,
          gst_amount: gstAmount,
          total_amount: totalAmount,
          line_items: request.line_items,
          payment_status: 'pending'
        })
        .select()
        .single();

      if (error) throw error;

      // Update filing task with fee if provided
      if (request.filing_task_id) {
        await this.supabase
          .from('filing_tasks')
          .update({ filing_fee: totalAmount })
          .eq('id', request.filing_task_id);
      }

      return {
        success: true,
        invoice
      };
    } catch (error) {
      console.error('Error generating invoice:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to generate invoice'
      };
    }
  }

  /**
   * Record payment for an invoice
   */
  async recordPayment(
    invoiceId: string,
    paymentDetails: {
      payment_date: string;
      payment_reference: string;
      payment_method: string;
      amount_paid: number;
    }
  ) {
    try {
      // Get invoice
      const { data: invoice, error: invoiceError } = await this.supabase
        .from('ca_fee_invoices')
        .select('total_amount, payment_status')
        .eq('id', invoiceId)
        .single();

      if (invoiceError) throw invoiceError;

      if (invoice.payment_status === 'paid') {
        throw new Error('Invoice is already paid');
      }

      if (paymentDetails.amount_paid < invoice.total_amount) {
        throw new Error('Payment amount is less than invoice total');
      }

      // Update invoice
      const { error: updateError } = await this.supabase
        .from('ca_fee_invoices')
        .update({
          payment_status: 'paid',
          payment_date: paymentDetails.payment_date,
          payment_reference: paymentDetails.payment_reference,
          payment_method: paymentDetails.payment_method
        })
        .eq('id', invoiceId);

      if (updateError) throw updateError;

      // Update filing task if linked
      const { data: invoiceData } = await this.supabase
        .from('ca_fee_invoices')
        .select('filing_task_id')
        .eq('id', invoiceId)
        .single();

      if (invoiceData?.filing_task_id) {
        await this.supabase
          .from('filing_tasks')
          .update({
            fee_paid: true,
            fee_payment_date: paymentDetails.payment_date
          })
          .eq('id', invoiceData.filing_task_id);
      }

      return {
        success: true,
        message: 'Payment recorded successfully'
      };
    } catch (error) {
      console.error('Error recording payment:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to record payment'
      };
    }
  }

  /**
   * Get invoices for a CA
   */
  async getInvoices(
    caId: string,
    filters?: {
      status?: string;
      client_id?: string;
      from_date?: string;
      to_date?: string;
    }
  ) {
    try {
      let query = this.supabase
        .from('ca_fee_invoices')
        .select(`
          *,
          client:profiles!client_id(
            id,
            full_name,
            company_name
          )
        `)
        .eq('ca_id', caId);

      if (filters?.status) {
        query = query.eq('payment_status', filters.status);
      }

      if (filters?.client_id) {
        query = query.eq('client_id', filters.client_id);
      }

      if (filters?.from_date) {
        query = query.gte('invoice_date', filters.from_date);
      }

      if (filters?.to_date) {
        query = query.lte('invoice_date', filters.to_date);
      }

      query = query.order('invoice_date', { ascending: false });

      const { data: invoices, error } = await query;

      if (error) throw error;

      return {
        success: true,
        invoices: invoices || []
      };
    } catch (error) {
      console.error('Error fetching invoices:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch invoices'
      };
    }
  }

  /**
   * Get revenue summary for a CA
   */
  async getRevenueSummary(
    caId: string,
    startDate?: string,
    endDate?: string
  ) {
    try {
      let query = this.supabase
        .from('ca_fee_invoices')
        .select('total_amount, payment_status, invoice_date')
        .eq('ca_id', caId);

      if (startDate) {
        query = query.gte('invoice_date', startDate);
      }

      if (endDate) {
        query = query.lte('invoice_date', endDate);
      }

      const { data: invoices, error } = await query;

      if (error) throw error;

      const summary = {
        total_invoiced: 0,
        total_paid: 0,
        total_pending: 0,
        total_overdue: 0,
        invoice_count: invoices?.length || 0,
        paid_count: 0,
        pending_count: 0,
        overdue_count: 0
      };

      const today = new Date();

      invoices?.forEach(invoice => {
        summary.total_invoiced += invoice.total_amount;

        if (invoice.payment_status === 'paid') {
          summary.total_paid += invoice.total_amount;
          summary.paid_count++;
        } else if (invoice.payment_status === 'pending') {
          summary.total_pending += invoice.total_amount;
          summary.pending_count++;
        } else if (invoice.payment_status === 'overdue') {
          summary.total_overdue += invoice.total_amount;
          summary.overdue_count++;
        }
      });

      return {
        success: true,
        summary
      };
    } catch (error) {
      console.error('Error fetching revenue summary:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to fetch revenue summary'
      };
    }
  }

  /**
   * Mark overdue invoices
   */
  async markOverdueInvoices() {
    try {
      const today = new Date().toISOString().split('T')[0];

      const { error } = await this.supabase
        .from('ca_fee_invoices')
        .update({ payment_status: 'overdue' })
        .eq('payment_status', 'pending')
        .lt('due_date', today);

      if (error) throw error;

      return {
        success: true,
        message: 'Overdue invoices marked successfully'
      };
    } catch (error) {
      console.error('Error marking overdue invoices:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to mark overdue invoices'
      };
    }
  }

  /**
   * Cancel an invoice
   */
  async cancelInvoice(invoiceId: string, reason: string) {
    try {
      const { data: invoice, error: fetchError } = await this.supabase
        .from('ca_fee_invoices')
        .select('payment_status')
        .eq('id', invoiceId)
        .single();

      if (fetchError) throw fetchError;

      if (invoice.payment_status === 'paid') {
        throw new Error('Cannot cancel a paid invoice');
      }

      const { error } = await this.supabase
        .from('ca_fee_invoices')
        .update({ payment_status: 'cancelled' })
        .eq('id', invoiceId);

      if (error) throw error;

      // Log cancellation
      console.log(`Invoice ${invoiceId} cancelled. Reason: ${reason}`);

      return {
        success: true,
        message: 'Invoice cancelled successfully'
      };
    } catch (error) {
      console.error('Error cancelling invoice:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to cancel invoice'
      };
    }
  }

  // Private helper methods

  private calculatePerReturnFee(feeStructure: FeeStructure, serviceType: string): number {
    switch (serviceType) {
      case 'gst_filing':
        return feeStructure.gst_filing_fee || 0;
      case 'tds_filing':
        return feeStructure.tds_filing_fee || 0;
      case 'audit':
        return feeStructure.audit_fee || 0;
      case 'tax_planning':
        return feeStructure.tax_planning_fee || 0;
      case 'bookkeeping':
        return feeStructure.bookkeeping_fee || 0;
      default:
        return 0;
    }
  }

  private calculatePercentageFee(feeStructure: FeeStructure, turnover: number): number {
    const percentageFee = turnover * (feeStructure.percentage_rate || 0);
    return Math.max(percentageFee, feeStructure.minimum_fee || 0);
  }

  private async generateInvoiceNumber(caId: string): Promise<string> {
    // Get CA's last invoice number
    const { data: lastInvoice } = await this.supabase
      .from('ca_fee_invoices')
      .select('invoice_number')
      .eq('ca_id', caId)
      .order('created_at', { ascending: false })
      .limit(1)
      .single();

    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, '0');

    if (lastInvoice?.invoice_number) {
      // Extract sequence number and increment
      const parts = lastInvoice.invoice_number.split('-');
      const lastSeq = parseInt(parts[parts.length - 1]) || 0;
      const newSeq = String(lastSeq + 1).padStart(4, '0');
      return `CA-${year}${month}-${newSeq}`;
    }

    // First invoice
    return `CA-${year}${month}-0001`;
  }
}

// Export singleton instance
export const caFeeManagementService = new CAFeeManagementService();
