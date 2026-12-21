/**
 * B2C Invoice Workflow Service
 * 
 * Handles B2C-specific invoice workflows including:
 * - Optional GSTIN for B2C customers
 * - Simplified invoice format
 * - Support for cash/UPI/card payments with instant recording
 * - Automatic receipt generation
 * 
 * Requirements: 2.3, 2.7
 */

import { createClient as createSessionClient } from '@/lib/supabase';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { invoiceService, Invoice, InvoiceCreateRequest } from './invoice';
import type { Database } from '@/types/database';

const supabase = createSessionClient();

export interface B2CInvoiceCreateRequest extends InvoiceCreateRequest {
  customer_gstin?: string; // Optional for B2C
  payment_method?: 'cash' | 'upi' | 'card' | 'credit';
  payment_amount?: number; // For instant payment recording
  payment_reference?: string; // UPI transaction ID, card reference, etc.
}

export interface B2CInvoiceDetails extends Invoice {
  customer_gstin?: string;
  simplified_format: boolean;
  payment_method?: 'cash' | 'upi' | 'card' | 'credit';
  receipt_generated: boolean;
  receipt_number?: string;
}

export interface B2CPaymentRecord {
  id: string;
  invoice_id: string;
  payment_method: 'cash' | 'upi' | 'card';
  payment_amount: number;
  payment_reference?: string;
  payment_date: string;
  recorded_by: string;
  receipt_number: string;
}

export interface B2CReceipt {
  receipt_number: string;
  invoice_id: string;
  invoice_number: string;
  customer_name: string;
  payment_date: string;
  payment_method: string;
  amount_paid: number;
  items_summary: string;
  company_name: string;
}

export class B2CInvoiceWorkflowService {
  /**
   * Validate GSTIN format (optional for B2C)
   * Requirement 2.3: Optional GSTIN for B2C
   */
  private validateGSTIN(gstin: string): boolean {
    // GSTIN format: 2 digits (state code) + 10 alphanumeric (PAN) + 1 digit (entity number) + 1 letter (Z) + 1 alphanumeric (checksum)
    const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
    return gstinRegex.test(gstin);
  }

  /**
   * Create B2C invoice with optional GSTIN and simplified format
   * Requirement 2.3: Optional GSTIN for B2C, simplified invoice format
   */
  async createB2CInvoice(
    request: B2CInvoiceCreateRequest,
    /**
     * Session-aware Supabase client. Required on the server (pass the route client):
     * invoiceService.createInvoice and erp_record_payment need the caller's session.
     */
    client?: any
  ): Promise<B2CInvoiceDetails> {
    const db = client ?? supabase;
    try {
      // Validate GSTIN if provided
      if (request.customer_gstin && !this.validateGSTIN(request.customer_gstin)) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Invalid GSTIN format. GSTIN must be 15 characters in the format: 22AAAAA0000A1Z5'
        );
      }

      // Get customer details
      const { data: customer, error: customerError } = await db
        .from('customers')
        .select('*')
        .eq('id', request.customer_id)
        .single();

      if (customerError || !customer) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Customer not found');
      }

      // Verify customer is B2C
      if (customer.customer_type !== 'B2C') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Customer must be marked as B2C for B2C invoice workflow'
        );
      }

      // For B2C, due date is typically same as invoice date (immediate payment)
      const dueDate = request.due_date || request.invoice_date;

      // Create base invoice using existing service
      const baseInvoice = await invoiceService.createInvoice({
        ...request,
        due_date: dueDate,
        payment_terms: request.payment_method === 'credit' ? 'Credit' : 'Immediate Payment',
      }, client);

      // Store B2C-specific metadata
      const b2cMetadata = {
        invoice_id: baseInvoice.id,
        customer_gstin: request.customer_gstin || null,
        simplified_format: true,
        payment_method: request.payment_method || 'cash',
        receipt_generated: false,
      };

      const { error: metadataError } = await db
        .from('b2c_invoice_metadata')
        .insert(b2cMetadata);

      if (metadataError) {
        console.error('Error storing B2C metadata:', metadataError);
        // Don't fail the invoice creation, just log the error
      }

      // If payment is made instantly, record it
      let receiptNumber: string | undefined;
      if (request.payment_method && request.payment_method !== 'credit' && request.payment_amount) {
        const paymentRecord = await this.recordInstantPayment({
          invoice_id: baseInvoice.id,
          payment_method: request.payment_method,
          payment_amount: request.payment_amount,
          payment_reference: request.payment_reference,
          payment_date: request.invoice_date,
          recorded_by: request.created_by,
        }, client);
        receiptNumber = paymentRecord.receipt_number;
      }

      return {
        ...baseInvoice,
        customer_gstin: request.customer_gstin,
        simplified_format: true,
        payment_method: request.payment_method,
        receipt_generated: !!receiptNumber,
        receipt_number: receiptNumber,
      } as B2CInvoiceDetails;
    } catch (error) {
      console.error('Error creating B2C invoice:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to create B2C invoice', { error });
    }
  }

  /**
   * Record instant payment for B2C invoice
   * Requirement 2.7: Support cash/UPI/card payments with instant recording
   */
  async recordInstantPayment(payment: {
    invoice_id: string;
    payment_method: 'cash' | 'upi' | 'card';
    payment_amount: number;
    payment_reference?: string;
    payment_date: string;
    recorded_by: string;
  },
    /**
     * Session-aware Supabase client. Required on the server (pass the route client):
     * the module-level client below is anon with no session, so erp_record_payment
     * would fail with 28000 and RLS would hide the invoice.
     */
    client?: any
  ): Promise<B2CPaymentRecord> {
    const db = client ?? supabase;
    try {
      // Get invoice details
      const invoice = await invoiceService.getInvoiceById(payment.invoice_id, db);
      if (!invoice) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Invoice not found');
      }

      // Generate receipt number
      const receiptNumber = await this.generateReceiptNumber(invoice.company_id, db);

      // Create payment record
      const paymentData = {
        invoice_id: payment.invoice_id,
        payment_method: payment.payment_method,
        payment_amount: payment.payment_amount,
        payment_reference: payment.payment_reference,
        payment_date: payment.payment_date,
        recorded_by: payment.recorded_by,
        receipt_number: receiptNumber,
      };

      const { data: paymentRecord, error: paymentError } = await db
        .from('b2c_payment_records')
        .insert(paymentData)
        .select()
        .single();

      if (paymentError) throw paymentError;

      // Post the payment against the invoice through the ERP command, which locks the
      // invoice, caps the amount at what is outstanding and derives paid_amount / status.
      // The previous direct UPDATE wrote balance_amount (a generated column, so it always
      // failed) and a 'partially_paid' status the invoices CHECK does not allow.
      const { error: postError } = await db.rpc('erp_record_payment', {
        p_seller_id: (invoice as any).seller_id ?? invoice.company_id,
        p_invoice_id: payment.invoice_id,
        p_amount: payment.payment_amount,
        p_payment_method: payment.payment_method,
        p_payment_date: payment.payment_date ? String(payment.payment_date).slice(0, 10) : null,
        p_reference_number: payment.payment_reference ?? receiptNumber,
        p_notes: `B2C receipt ${receiptNumber}`,
        p_created_by: payment.recorded_by ?? null,
        // Keyed on the receipt row, so retrying this call cannot post the money twice.
        p_request_id: `b2c-receipt:${paymentRecord.id}`,
      });

      if (postError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          `Receipt ${receiptNumber} was saved but the payment could not be posted to the invoice`,
          { code: postError.code }
        );
      }

      // Update B2C metadata to mark receipt as generated
      await db
        .from('b2c_invoice_metadata')
        .update({
          receipt_generated: true,
          receipt_number: receiptNumber,
        })
        .eq('invoice_id', payment.invoice_id);

      return paymentRecord as B2CPaymentRecord;
    } catch (error) {
      console.error('Error recording instant payment:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to record instant payment', { error });
    }
  }

  /**
   * Generate receipt automatically
   * Requirement 2.7: Generate receipt automatically
   */
  async generateReceipt(invoiceId: string): Promise<B2CReceipt> {
    try {
      // Get invoice details
      const invoice = await invoiceService.getInvoiceById(invoiceId);
      if (!invoice) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Invoice not found');
      }

      // Get B2C metadata
      const { data: metadata } = await supabase
        .from('b2c_invoice_metadata')
        .select('*')
        .eq('invoice_id', invoiceId)
        .single();

      if (!metadata) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'B2C invoice metadata not found');
      }

      // Get payment record
      const { data: paymentRecord } = await supabase
        .from('b2c_payment_records')
        .select('*')
        .eq('invoice_id', invoiceId)
        .order('payment_date', { ascending: false })
        .limit(1)
        .single();

      if (!paymentRecord) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Payment record not found');
      }

      // Get customer details
      const { data: customer } = await supabase
        .from('customers')
        .select('name')
        .eq('id', invoice.customer_id)
        .single();

      // Get company details
      const { data: company } = await supabase
        .from('companies')
        .select('name')
        .eq('id', invoice.company_id)
        .single();

      // Generate items summary
      const itemsSummary = invoice.items
        ?.map((item) => `${item.description} (${item.quantity})`)
        .join(', ') || 'N/A';

      const receipt: B2CReceipt = {
        receipt_number: paymentRecord.receipt_number,
        invoice_id: invoiceId,
        invoice_number: invoice.invoice_number || '',
        customer_name: customer?.name || 'Walk-in Customer',
        payment_date: paymentRecord.payment_date,
        payment_method: paymentRecord.payment_method,
        amount_paid: paymentRecord.payment_amount,
        items_summary: itemsSummary,
        company_name: company?.name || '',
      };

      return receipt;
    } catch (error) {
      console.error('Error generating receipt:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to generate receipt', { error });
    }
  }

  /**
   * Get B2C invoice with full details
   */
  async getB2CInvoiceDetails(invoiceId: string): Promise<B2CInvoiceDetails | null> {
    try {
      const baseInvoice = await invoiceService.getInvoiceById(invoiceId);
      if (!baseInvoice) return null;

      // Get B2C metadata
      const { data: metadata } = await supabase
        .from('b2c_invoice_metadata')
        .select('*')
        .eq('invoice_id', invoiceId)
        .single();

      if (!metadata) {
        // Not a B2C invoice
        return null;
      }

      return {
        ...baseInvoice,
        customer_gstin: metadata.customer_gstin,
        simplified_format: metadata.simplified_format,
        payment_method: metadata.payment_method,
        receipt_generated: metadata.receipt_generated,
        receipt_number: metadata.receipt_number,
      } as B2CInvoiceDetails;
    } catch (error) {
      console.error('Error getting B2C invoice details:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to get B2C invoice details', { error });
    }
  }

  /**
   * Get all B2C invoices for a company
   */
  async getB2CInvoices(companyId: string, filters?: {
    status?: string;
    from_date?: string;
    to_date?: string;
    payment_method?: string;
  }): Promise<B2CInvoiceDetails[]> {
    try {
      let query = supabase
        .from('invoices')
        .select(`
          *,
          items:invoice_items(*),
          b2c_invoice_metadata (*)
        `)
        .eq('company_id', companyId)
        .eq('invoice_type', 'sales')
        .not('b2c_invoice_metadata', 'is', null)
        .order('invoice_date', { ascending: false });

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }

      if (filters?.from_date) {
        query = query.gte('invoice_date', filters.from_date);
      }

      if (filters?.to_date) {
        query = query.lte('invoice_date', filters.to_date);
      }

      const { data: invoices, error } = await query;
      if (error) throw error;

      const b2cInvoices: B2CInvoiceDetails[] = [];

      for (const invoice of invoices || []) {
        const metadata = invoice.b2c_invoice_metadata?.[0];
        if (metadata) {
          // Apply payment method filter if specified
          if (filters?.payment_method && metadata.payment_method !== filters.payment_method) {
            continue;
          }

          b2cInvoices.push({
            ...invoice,
            customer_gstin: metadata.customer_gstin,
            simplified_format: metadata.simplified_format,
            payment_method: metadata.payment_method,
            receipt_generated: metadata.receipt_generated,
            receipt_number: metadata.receipt_number,
          } as B2CInvoiceDetails);
        }
      }

      return b2cInvoices;
    } catch (error) {
      console.error('Error getting B2C invoices:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to get B2C invoices', { error });
    }
  }

  /**
   * Get payment records for an invoice
   */
  async getPaymentRecords(invoiceId: string): Promise<B2CPaymentRecord[]> {
    try {
      const { data, error } = await supabase
        .from('b2c_payment_records')
        .select('*')
        .eq('invoice_id', invoiceId)
        .order('payment_date', { ascending: false });

      if (error) throw error;

      return data as B2CPaymentRecord[];
    } catch (error) {
      console.error('Error getting payment records:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to get payment records', { error });
    }
  }

  /**
   * Generate receipt number
   */
  private async generateReceiptNumber(companyId: string, client?: any): Promise<string> {
    const db = client ?? supabase;
    try {
      // Get the last receipt number for this company
      const { data: lastReceipt } = await db
        .from('b2c_payment_records')
        .select('receipt_number')
        .eq('invoice_id', db
          .from('invoices')
          .select('id')
          .eq('company_id', companyId)
        )
        .order('created_at', { ascending: false })
        .limit(1)
        .single();

      let nextNumber = 1;
      if (lastReceipt?.receipt_number) {
        // Extract number from receipt number (format: RCP-YYYY-NNNN)
        const match = lastReceipt.receipt_number.match(/RCP-\d{4}-(\d+)/);
        if (match) {
          nextNumber = parseInt(match[1]) + 1;
        }
      }

      const year = new Date().getFullYear();
      const paddedNumber = nextNumber.toString().padStart(4, '0');
      return `RCP-${year}-${paddedNumber}`;
    } catch (error) {
      console.error('Error generating receipt number:', error);
      // Fallback to timestamp-based receipt number
      return `RCP-${Date.now()}`;
    }
  }

  /**
   * Get daily sales summary for B2C transactions
   * Useful for end-of-day reconciliation
   */
  async getDailySalesSummary(companyId: string, date: string): Promise<{
    total_invoices: number;
    total_amount: number;
    cash_amount: number;
    upi_amount: number;
    card_amount: number;
    credit_amount: number;
    receipts_generated: number;
  }> {
    try {
      const { data: invoices, error } = await supabase
        .from('invoices')
        .select(`
          *,
          b2c_invoice_metadata (*)
        `)
        .eq('company_id', companyId)
        .eq('invoice_type', 'sales')
        .eq('invoice_date', date)
        .not('b2c_invoice_metadata', 'is', null);

      if (error) throw error;

      let totalInvoices = 0;
      let totalAmount = 0;
      let cashAmount = 0;
      let upiAmount = 0;
      let cardAmount = 0;
      let creditAmount = 0;
      let receiptsGenerated = 0;

      for (const invoice of invoices || []) {
        totalInvoices++;
        totalAmount += invoice.total_amount || 0;

        const metadata = invoice.b2c_invoice_metadata?.[0];
        if (metadata) {
          if (metadata.receipt_generated) {
            receiptsGenerated++;
          }

          const paidAmount = invoice.paid_amount || 0;
          switch (metadata.payment_method) {
            case 'cash':
              cashAmount += paidAmount;
              break;
            case 'upi':
              upiAmount += paidAmount;
              break;
            case 'card':
              cardAmount += paidAmount;
              break;
            case 'credit':
              creditAmount += invoice.balance_amount || 0;
              break;
          }
        }
      }

      return {
        total_invoices: totalInvoices,
        total_amount: totalAmount,
        cash_amount: cashAmount,
        upi_amount: upiAmount,
        card_amount: cardAmount,
        credit_amount: creditAmount,
        receipts_generated: receiptsGenerated,
      };
    } catch (error) {
      console.error('Error getting daily sales summary:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to get daily sales summary', { error });
    }
  }
}

// Export singleton instance
export const b2cInvoiceWorkflowService = new B2CInvoiceWorkflowService();
