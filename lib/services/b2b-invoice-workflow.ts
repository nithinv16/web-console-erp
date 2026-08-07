// @ts-nocheck
/**
 * B2B Invoice Workflow Service
 * 
 * Handles B2B-specific invoice workflows including:
 * - GSTIN validation and mandate
 * - Detailed invoice templates with HSN and tax breakup
 * - Credit terms and payment due date tracking
 * - Automated payment reminders
 * - Interest calculation on overdue amounts
 * 
 * Requirements: 2.2, 2.6, 2.9
 */

import { createClient } from '@supabase/supabase-js';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import { invoiceService, Invoice, InvoiceCreateRequest } from './invoice';
import type { Database } from '@/types/database';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export interface B2BInvoiceCreateRequest extends InvoiceCreateRequest {
  customer_gstin: string; // Mandatory for B2B
  place_of_supply: string; // State code for tax calculation
  hsn_codes?: string[]; // HSN codes for items
  payment_terms_days?: number; // Credit days
  interest_rate?: number; // Annual interest rate for overdue amounts
}

export interface B2BInvoiceDetails extends Invoice {
  customer_gstin: string;
  place_of_supply: string;
  tax_breakup: {
    cgst: number;
    sgst: number;
    igst: number;
    cess: number;
  };
  payment_due_date: string;
  days_overdue: number;
  interest_amount: number;
  reminder_sent_count: number;
  last_reminder_date?: string;
}

export interface PaymentReminder {
  id: string;
  invoice_id: string;
  reminder_type: 'initial' | '3_days' | '1_day' | 'overdue';
  sent_date: string;
  sent_via: 'email' | 'sms' | 'whatsapp';
  status: 'sent' | 'failed' | 'pending';
}

export interface InterestCalculation {
  invoice_id: string;
  principal_amount: number;
  days_overdue: number;
  interest_rate: number; // Annual rate
  interest_amount: number;
  total_amount_due: number;
}

export class B2BInvoiceWorkflowService {
  /**
   * Validate GSTIN format
   * Requirement 2.2: Mandate GSTIN entry for B2B invoices
   */
  private validateGSTIN(gstin: string): boolean {
    // GSTIN format: 2 digits (state code) + 10 alphanumeric (PAN) + 1 digit (entity number) + 1 letter (Z) + 1 alphanumeric (checksum)
    const gstinRegex = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
    return gstinRegex.test(gstin);
  }

  /**
   * Validate GSTIN against GST portal (real-time validation)
   * Requirement 2.2: Validate GSTIN in real-time against GST portal
   */
  async validateGSTINRealTime(gstin: string): Promise<{
    valid: boolean;
    legal_name?: string;
    trade_name?: string;
    status?: 'Active' | 'Cancelled' | 'Suspended';
    registration_date?: string;
    state_code?: string;
    error?: string;
  }> {
    try {
      // Format validation first
      if (!this.validateGSTIN(gstin)) {
        return {
          valid: false,
          error: 'Invalid GSTIN format',
        };
      }

      // TODO: Integrate with actual GST portal API
      // For now, we'll do a mock validation
      // In production, this would call the GST portal API or a third-party service
      
      // Mock response for demonstration
      // In real implementation, call: https://api.gst.gov.in/taxpayerapi/v1.0/taxpayer
      const mockValidation = {
        valid: true,
        legal_name: 'Sample Company Pvt Ltd',
        trade_name: 'Sample Company',
        status: 'Active' as const,
        registration_date: '2017-07-01',
        state_code: gstin.substring(0, 2),
      };

      return mockValidation;
    } catch (error) {
      console.error('Error validating GSTIN:', error);
      return {
        valid: false,
        error: 'Failed to validate GSTIN with GST portal',
      };
    }
  }

  /**
   * Create B2B invoice with mandatory GSTIN validation
   * Requirement 2.2: Mandate GSTIN entry for B2B invoices
   */
  async createB2BInvoice(request: B2BInvoiceCreateRequest): Promise<B2BInvoiceDetails> {
    try {
      // Validate GSTIN format
      if (!this.validateGSTIN(request.customer_gstin)) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Invalid GSTIN format. GSTIN must be 15 characters in the format: 22AAAAA0000A1Z5'
        );
      }

      // Real-time GSTIN validation
      const gstinValidation = await this.validateGSTINRealTime(request.customer_gstin);
      if (!gstinValidation.valid) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          `GSTIN validation failed: ${gstinValidation.error || 'Invalid GSTIN'}`
        );
      }

      // Check if GSTIN is active
      if (gstinValidation.status !== 'Active') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          `GSTIN is ${gstinValidation.status}. Cannot create invoice for inactive GSTIN.`
        );
      }

      // Get customer details
      const { data: customer, error: customerError } = await supabase
        .from('customers')
        .select('*')
        .eq('id', request.customer_id)
        .single();

      if (customerError || !customer) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Customer not found');
      }

      // Verify customer is B2B
      if (customer.customer_type !== 'B2B') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Customer must be marked as B2B for B2B invoice workflow'
        );
      }

      // Calculate payment due date based on credit terms
      const creditDays = request.payment_terms_days || customer.credit_days || 30;
      const dueDate = this.calculateDueDate(request.invoice_date, creditDays);

      // Create base invoice using existing service
      const baseInvoice = await invoiceService.createInvoice({
        ...request,
        due_date: dueDate,
        payment_terms: `Net ${creditDays} days`,
      });

      // Store B2B-specific metadata
      const b2bMetadata = {
        invoice_id: baseInvoice.id,
        customer_gstin: request.customer_gstin,
        place_of_supply: request.place_of_supply,
        interest_rate: request.interest_rate || 18, // Default 18% per annum
        reminder_sent_count: 0,
      };

      const { error: metadataError } = await supabase
        .from('b2b_invoice_metadata')
        .insert(b2bMetadata);

      if (metadataError) {
        console.error('Error storing B2B metadata:', metadataError);
        // Don't fail the invoice creation, just log the error
      }

      // Calculate tax breakup
      const taxBreakup = await this.calculateTaxBreakup(
        baseInvoice,
        request.place_of_supply,
        customer.address?.state || ''
      );

      return {
        ...baseInvoice,
        customer_gstin: request.customer_gstin,
        place_of_supply: request.place_of_supply,
        tax_breakup: taxBreakup,
        payment_due_date: dueDate,
        days_overdue: 0,
        interest_amount: 0,
        reminder_sent_count: 0,
      } as B2BInvoiceDetails;
    } catch (error) {
      console.error('Error creating B2B invoice:', error);
      if (error instanceof ApiError) throw error;
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to create B2B invoice', { error });
    }
  }

  /**
   * Calculate tax breakup (CGST/SGST for intrastate, IGST for interstate)
   * Requirement 2.2: Generate detailed invoice template with HSN and tax breakup
   */
  private async calculateTaxBreakup(
    invoice: Invoice,
    placeOfSupply: string,
    customerState: string
  ): Promise<{ cgst: number; sgst: number; igst: number; cess: number }> {
    try {
      // Get company state from invoice
      const { data: company } = await supabase
        .from('companies')
        .select('address')
        .eq('id', invoice.company_id)
        .single();

      const companyState = company?.address?.state || '';
      const isIntrastate = companyState === customerState;

      const totalTax = invoice.tax_amount || 0;

      if (isIntrastate) {
        // Intrastate: Split equally between CGST and SGST
        return {
          cgst: totalTax / 2,
          sgst: totalTax / 2,
          igst: 0,
          cess: 0,
        };
      } else {
        // Interstate: All as IGST
        return {
          cgst: 0,
          sgst: 0,
          igst: totalTax,
          cess: 0,
        };
      }
    } catch (error) {
      console.error('Error calculating tax breakup:', error);
      // Return default breakup
      return {
        cgst: 0,
        sgst: 0,
        igst: invoice.tax_amount || 0,
        cess: 0,
      };
    }
  }

  /**
   * Get B2B invoice with full details
   */
  async getB2BInvoiceDetails(invoiceId: string): Promise<B2BInvoiceDetails | null> {
    try {
      const baseInvoice = await invoiceService.getInvoiceById(invoiceId);
      if (!baseInvoice) return null;

      // Get B2B metadata
      const { data: metadata } = await supabase
        .from('b2b_invoice_metadata')
        .select('*')
        .eq('invoice_id', invoiceId)
        .single();

      if (!metadata) {
        // Not a B2B invoice
        return null;
      }

      // Calculate days overdue
      const daysOverdue = this.calculateDaysOverdue(baseInvoice.due_date || '');

      // Calculate interest if overdue
      const interestCalc = daysOverdue > 0
        ? this.calculateInterest(
            baseInvoice.balance_amount || 0,
            daysOverdue,
            metadata.interest_rate || 18
          )
        : { interest_amount: 0 };

      // Get customer for state info
      const { data: customer } = await supabase
        .from('customers')
        .select('address')
        .eq('id', baseInvoice.customer_id)
        .single();

      // Calculate tax breakup
      const taxBreakup = await this.calculateTaxBreakup(
        baseInvoice,
        metadata.place_of_supply,
        customer?.address?.state || ''
      );

      return {
        ...baseInvoice,
        customer_gstin: metadata.customer_gstin,
        place_of_supply: metadata.place_of_supply,
        tax_breakup: taxBreakup,
        payment_due_date: baseInvoice.due_date || '',
        days_overdue: daysOverdue,
        interest_amount: interestCalc.interest_amount,
        reminder_sent_count: metadata.reminder_sent_count || 0,
        last_reminder_date: metadata.last_reminder_date,
      } as B2BInvoiceDetails;
    } catch (error) {
      console.error('Error getting B2B invoice details:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to get B2B invoice details', { error });
    }
  }

  /**
   * Calculate interest on overdue amounts
   * Requirement 2.6: Calculate interest on overdue amounts
   */
  calculateInterest(
    principalAmount: number,
    daysOverdue: number,
    annualInterestRate: number
  ): InterestCalculation {
    // Simple interest calculation: (P * R * T) / 100
    // Where T is in years, so days / 365
    const interestAmount = (principalAmount * annualInterestRate * daysOverdue) / (365 * 100);

    return {
      invoice_id: '',
      principal_amount: principalAmount,
      days_overdue: daysOverdue,
      interest_rate: annualInterestRate,
      interest_amount: Math.round(interestAmount * 100) / 100, // Round to 2 decimal places
      total_amount_due: principalAmount + interestAmount,
    };
  }

  /**
   * Send automated payment reminder
   * Requirement 2.6: Send automated payment reminders
   */
  async sendPaymentReminder(
    invoiceId: string,
    reminderType: 'initial' | '3_days' | '1_day' | 'overdue',
    sendVia: 'email' | 'sms' | 'whatsapp' = 'email'
  ): Promise<PaymentReminder> {
    try {
      const invoice = await this.getB2BInvoiceDetails(invoiceId);
      if (!invoice) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'B2B invoice not found');
      }

      // Get customer details
      const { data: customer } = await supabase
        .from('customers')
        .select('name, email, phone')
        .eq('id', invoice.customer_id)
        .single();

      if (!customer) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Customer not found');
      }

      // Create reminder message
      const message = this.generateReminderMessage(invoice, reminderType);

      // TODO: Integrate with actual email/SMS/WhatsApp service
      // For now, we'll just log and create a record
      console.log(`Sending ${reminderType} reminder for invoice ${invoice.invoice_number} to ${customer.name}`);
      console.log(`Message: ${message}`);

      // Create reminder record
      const reminderData = {
        invoice_id: invoiceId,
        reminder_type: reminderType,
        sent_date: new Date().toISOString(),
        sent_via: sendVia,
        status: 'sent' as const,
        recipient_email: customer.email,
        recipient_phone: customer.phone,
        message_content: message,
      };

      const { data: reminder, error } = await supabase
        .from('payment_reminders')
        .insert(reminderData)
        .select()
        .single();

      if (error) throw error;

      // Update reminder count in metadata
      await supabase
        .from('b2b_invoice_metadata')
        .update({
          reminder_sent_count: (invoice.reminder_sent_count || 0) + 1,
          last_reminder_date: new Date().toISOString(),
        })
        .eq('invoice_id', invoiceId);

      return reminder as PaymentReminder;
    } catch (error) {
      console.error('Error sending payment reminder:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to send payment reminder', { error });
    }
  }

  /**
   * Generate reminder message based on type
   */
  private generateReminderMessage(invoice: B2BInvoiceDetails, reminderType: string): string {
    const dueDate = new Date(invoice.payment_due_date).toLocaleDateString();
    const amount = invoice.balance_amount?.toFixed(2) || '0.00';

    switch (reminderType) {
      case 'initial':
        return `Dear Customer, this is a reminder that invoice ${invoice.invoice_number} for ₹${amount} is due on ${dueDate}. Please ensure timely payment. Thank you.`;
      
      case '3_days':
        return `Dear Customer, invoice ${invoice.invoice_number} for ₹${amount} is due in 3 days (${dueDate}). Please arrange payment to avoid late fees. Thank you.`;
      
      case '1_day':
        return `Dear Customer, invoice ${invoice.invoice_number} for ₹${amount} is due tomorrow (${dueDate}). Please make payment today to avoid interest charges. Thank you.`;
      
      case 'overdue':
        const interestAmount = invoice.interest_amount?.toFixed(2) || '0.00';
        return `Dear Customer, invoice ${invoice.invoice_number} for ₹${amount} is now ${invoice.days_overdue} days overdue. Interest of ₹${interestAmount} has been applied. Total amount due: ₹${(parseFloat(amount) + parseFloat(interestAmount)).toFixed(2)}. Please make immediate payment. Thank you.`;
      
      default:
        return `Payment reminder for invoice ${invoice.invoice_number}`;
    }
  }

  /**
   * Process automated reminders for all overdue invoices
   * Requirement 2.6: Track credit terms and payment due dates, send automated reminders
   */
  async processAutomatedReminders(): Promise<{
    processed: number;
    sent: number;
    failed: number;
  }> {
    try {
      const today = new Date();
      const todayStr = today.toISOString().split('T')[0];

      // Get all unpaid B2B invoices
      const { data: invoices, error } = await supabase
        .from('invoices')
        .select(`
          *,
          b2b_invoice_metadata (*)
        `)
        .eq('invoice_type', 'sales')
        .neq('status', 'paid')
        .neq('status', 'cancelled')
        .not('b2b_invoice_metadata', 'is', null);

      if (error) throw error;

      let processed = 0;
      let sent = 0;
      let failed = 0;

      for (const invoice of invoices || []) {
        processed++;

        try {
          const dueDate = new Date(invoice.due_date);
          const daysUntilDue = Math.ceil((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

          let shouldSend = false;
          let reminderType: 'initial' | '3_days' | '1_day' | 'overdue' = 'initial';

          if (daysUntilDue === 7) {
            shouldSend = true;
            reminderType = 'initial';
          } else if (daysUntilDue === 3) {
            shouldSend = true;
            reminderType = '3_days';
          } else if (daysUntilDue === 1) {
            shouldSend = true;
            reminderType = '1_day';
          } else if (daysUntilDue < 0) {
            // Overdue - send reminder every 7 days
            const daysOverdue = Math.abs(daysUntilDue);
            if (daysOverdue % 7 === 0) {
              shouldSend = true;
              reminderType = 'overdue';
            }
          }

          if (shouldSend) {
            await this.sendPaymentReminder(invoice.id, reminderType);
            sent++;
          }
        } catch (err) {
          console.error(`Failed to send reminder for invoice ${invoice.id}:`, err);
          failed++;
        }
      }

      return { processed, sent, failed };
    } catch (error) {
      console.error('Error processing automated reminders:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to process automated reminders', { error });
    }
  }

  /**
   * Get all overdue B2B invoices with interest calculations
   * Requirement 2.9: Calculate interest on overdue amounts
   */
  async getOverdueInvoices(companyId: string): Promise<B2BInvoiceDetails[]> {
    try {
      const today = new Date().toISOString().split('T')[0];

      const { data: invoices, error } = await supabase
        .from('invoices')
        .select(`
          *,
          b2b_invoice_metadata (*)
        `)
        .eq('company_id', companyId)
        .eq('invoice_type', 'sales')
        .lt('due_date', today)
        .neq('status', 'paid')
        .neq('status', 'cancelled')
        .not('b2b_invoice_metadata', 'is', null);

      if (error) throw error;

      const overdueInvoices: B2BInvoiceDetails[] = [];

      for (const invoice of invoices || []) {
        const details = await this.getB2BInvoiceDetails(invoice.id);
        if (details) {
          overdueInvoices.push(details);
        }
      }

      return overdueInvoices;
    } catch (error) {
      console.error('Error getting overdue invoices:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to get overdue invoices', { error });
    }
  }

  /**
   * Calculate days overdue
   */
  private calculateDaysOverdue(dueDate: string): number {
    const today = new Date();
    const due = new Date(dueDate);
    const diffTime = today.getTime() - due.getTime();
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return Math.max(0, diffDays);
  }

  /**
   * Calculate due date
   */
  private calculateDueDate(invoiceDate: string, daysToAdd: number): string {
    const date = new Date(invoiceDate);
    date.setDate(date.getDate() + daysToAdd);
    return date.toISOString().split('T')[0];
  }
}

// Export singleton instance
export const b2bInvoiceWorkflowService = new B2BInvoiceWorkflowService();
