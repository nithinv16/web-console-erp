// @ts-nocheck
/**
 * Invoice Service
 * 
 * Comprehensive invoice management including creation, PDF generation,
 * email sending, credit notes, and payment tracking.
 * 
 * Requirements: 5.7, 8.1, 8.2
 */

import { createClient } from '@supabase/supabase-js';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import type { Database } from '@/types/database';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

type DBInvoice = Database['public']['Tables']['invoices']['Row'];
type DBInvoiceItem = Database['public']['Tables']['invoice_items']['Row'];

export interface Invoice extends Omit<DBInvoice, 'items'> {
  items?: InvoiceItem[];
  customer_name?: string;
  supplier_name?: string;
}

export interface InvoiceItem extends DBInvoiceItem {
  product_name?: string;
}

export interface InvoiceItemInput {
  product_id?: string;
  description?: string;
  quantity: number;
  unit_price: number;
  tax_rate?: number;
  tax_amount?: number;
  total_amount?: number;
}

export interface InvoiceCreateRequest {
  company_id: string;
  invoice_type: 'sales' | 'purchase';
  customer_id?: string;
  supplier_id?: string;
  sales_order_id?: string;
  purchase_order_id?: string;
  invoice_date: string;
  due_date?: string;
  items: InvoiceItemInput[];
  notes?: string;
  payment_terms?: string;
  created_by: string;
}

export interface CreditNoteRequest {
  invoice_id: string;
  credit_date: string;
  reason: string;
  items: Array<{
    invoice_item_id: string;
    quantity: number;
    amount: number;
  }>;
  created_by: string;
}

export interface InvoiceFilters {
  invoice_type?: 'sales' | 'purchase';
  status?: string;
  customer_id?: string;
  supplier_id?: string;
  from_date?: string;
  to_date?: string;
  overdue?: boolean;
}

export interface InvoicePDFData {
  invoice: Invoice;
  company: {
    name: string;
    address?: string;
    phone?: string;
    email?: string;
    gst_number?: string;
    logo_url?: string;
  };
  party: {
    name: string;
    address?: string;
    phone?: string;
    email?: string;
    gst_number?: string;
  };
}

export class InvoiceService {
  /**
   * Get all invoices with filters
   * Requirement 8.1, 8.2: View invoices
   */
  async getInvoices(companyId: string, filters?: InvoiceFilters): Promise<Invoice[]> {
    try {
      let query = supabase
        .from('invoices')
        .select(`
          *,
          items:invoice_items(*)
        `)
        .eq('company_id', companyId)
        .order('invoice_date', { ascending: false });

      if (filters?.invoice_type) {
        query = query.eq('invoice_type', filters.invoice_type);
      }

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }

      if (filters?.customer_id) {
        query = query.eq('customer_id', filters.customer_id);
      }

      if (filters?.supplier_id) {
        query = query.eq('supplier_id', filters.supplier_id);
      }

      if (filters?.from_date) {
        query = query.gte('invoice_date', filters.from_date);
      }

      if (filters?.to_date) {
        query = query.lte('invoice_date', filters.to_date);
      }

      if (filters?.overdue) {
        const today = new Date().toISOString().split('T')[0];
        query = query.lt('due_date', today).neq('status', 'paid').neq('status', 'cancelled');
      }

      const { data, error } = await query;
      if (error) throw error;

      return data as Invoice[];
    } catch (error) {
      console.error('Error fetching invoices:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch invoices', { error });
    }
  }

  /**
   * Get invoice by ID
   */
  async getInvoiceById(id: string): Promise<Invoice | null> {
    try {
      const { data, error } = await supabase
        .from('invoices')
        .select(`
          *,
          items:invoice_items(*)
        `)
        .eq('id', id)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null;
        throw error;
      }

      return data as Invoice;
    } catch (error) {
      console.error('Error fetching invoice:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch invoice', { error });
    }
  }

  /**
   * Create invoice from sales order
   * Requirement 5.7: Generate invoices from sales orders
   */
  async createInvoiceFromSalesOrder(request: {
    company_id: string;
    sales_order_id: string;
    invoice_date: string;
    due_date?: string;
    notes?: string;
    created_by: string;
  }): Promise<Invoice> {
    try {
      // Get sales order details
      const { data: salesOrder, error: soError } = await supabase
        .from('sales_orders')
        .select(`
          *,
          items:sales_order_items(*),
          customer:customers(name, address, phone, email, gst_number)
        `)
        .eq('id', request.sales_order_id)
        .eq('company_id', request.company_id)
        .single();

      if (soError || !salesOrder) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Sales order not found', { error: soError });
      }

      // Generate invoice number
      const invoiceNumber = await this.generateInvoiceNumber(request.company_id, 'sales');

      // Create invoice
      const invoiceData = {
        company_id: request.company_id,
        invoice_number: invoiceNumber,
        invoice_type: 'sales',
        customer_id: salesOrder.customer_id,
        sales_order_id: request.sales_order_id,
        invoice_date: request.invoice_date,
        due_date: request.due_date || this.calculateDueDate(request.invoice_date, 30),
        subtotal: salesOrder.subtotal,
        tax_amount: salesOrder.tax_amount,
        discount_amount: salesOrder.discount_amount || 0,
        total_amount: salesOrder.total_amount,
        paid_amount: 0,
        balance_amount: salesOrder.total_amount,
        status: 'draft',
        notes: request.notes,
        created_by: request.created_by,
      };

      const { data: invoice, error: invoiceError } = await supabase
        .from('invoices')
        .insert(invoiceData)
        .select()
        .single();

      if (invoiceError) throw invoiceError;

      // Create invoice items from sales order items
      const itemsData = salesOrder.items.map((item: any) => ({
        invoice_id: invoice.id,
        product_id: item.product_id,
        description: item.description || '',
        quantity: item.quantity,
        unit_price: item.unit_price,
        tax_rate: item.tax_rate,
        tax_amount: item.tax_amount,
        total_amount: item.total_amount,
      }));

      const { data: items, error: itemsError } = await supabase
        .from('invoice_items')
        .insert(itemsData)
        .select();

      if (itemsError) throw itemsError;

      return { ...invoice, items: items || [] } as Invoice;
    } catch (error) {
      console.error('Error creating invoice from sales order:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to create invoice', { error });
    }
  }

  /**
   * Create manual invoice
   * Requirement 8.1, 8.2: Create invoices manually
   */
  async createInvoice(request: InvoiceCreateRequest): Promise<Invoice> {
    try {
      // Calculate totals
      const subtotal = request.items.reduce((sum, item) => {
        return sum + (item.unit_price * item.quantity);
      }, 0);

      const taxAmount = request.items.reduce((sum, item) => {
        return sum + (item.tax_amount || 0);
      }, 0);

      const totalAmount = subtotal + taxAmount;

      // Generate invoice number
      const invoiceNumber = await this.generateInvoiceNumber(
        request.company_id,
        request.invoice_type
      );

      // Create invoice
      const invoiceData = {
        company_id: request.company_id,
        invoice_number: invoiceNumber,
        invoice_type: request.invoice_type,
        customer_id: request.customer_id,
        supplier_id: request.supplier_id,
        sales_order_id: request.sales_order_id,
        purchase_order_id: request.purchase_order_id,
        invoice_date: request.invoice_date,
        due_date: request.due_date || this.calculateDueDate(request.invoice_date, 30),
        subtotal,
        tax_amount: taxAmount,
        total_amount: totalAmount,
        paid_amount: 0,
        balance_amount: totalAmount,
        status: 'draft',
        notes: request.notes,
        payment_terms: request.payment_terms,
        created_by: request.created_by,
      };

      const { data: invoice, error: invoiceError } = await supabase
        .from('invoices')
        .insert(invoiceData)
        .select()
        .single();

      if (invoiceError) throw invoiceError;

      // Create invoice items
      const itemsData = request.items.map(item => ({
        invoice_id: invoice.id,
        product_id: item.product_id,
        description: item.description || '',
        quantity: item.quantity,
        unit_price: item.unit_price,
        tax_rate: item.tax_rate || 0,
        tax_amount: item.tax_amount || 0,
        total_amount: item.total_amount || (item.unit_price * item.quantity),
      }));

      const { data: items, error: itemsError } = await supabase
        .from('invoice_items')
        .insert(itemsData)
        .select();

      if (itemsError) throw itemsError;

      return { ...invoice, items: items || [] } as Invoice;
    } catch (error) {
      console.error('Error creating invoice:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to create invoice', { error });
    }
  }

  /**
   * Update invoice
   */
  async updateInvoice(
    id: string,
    updates: Partial<Invoice>,
    userId: string
  ): Promise<Invoice> {
    try {
      // Check if invoice can be updated
      const existing = await this.getInvoiceById(id);
      if (!existing) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Invoice not found');
      }

      if (existing.status === 'paid' || existing.status === 'cancelled') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Cannot update paid or cancelled invoice'
        );
      }

      const { data, error } = await supabase
        .from('invoices')
        .update({
          ...updates,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return data as Invoice;
    } catch (error) {
      console.error('Error updating invoice:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to update invoice', { error });
    }
  }

  /**
   * Send invoice via email
   * Requirement 5.7: Email invoice to customer
   */
  async sendInvoice(id: string, userId: string): Promise<void> {
    try {
      const invoice = await this.getInvoiceById(id);
      if (!invoice) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Invoice not found');
      }

      // Update status to sent
      await supabase
        .from('invoices')
        .update({
          status: 'sent',
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);

      // TODO: Implement actual email sending
      // This would integrate with an email service like SendGrid, AWS SES, etc.
      // For now, we just update the status
      console.log(`Invoice ${invoice.invoice_number} marked as sent`);
    } catch (error) {
      console.error('Error sending invoice:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to send invoice', { error });
    }
  }

  /**
   * Generate invoice PDF
   * Requirement 5.7: Generate PDF with company branding
   */
  async generateInvoicePDF(id: string): Promise<InvoicePDFData> {
    try {
      const invoice = await this.getInvoiceById(id);
      if (!invoice) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Invoice not found');
      }

      // Get company details
      const { data: company, error: companyError } = await supabase
        .from('companies')
        .select('name, address, phone, email, gst_number, logo_url')
        .eq('id', invoice.company_id)
        .single();

      if (companyError) throw companyError;

      // Get party details (customer or supplier)
      let party: any = {};
      if (invoice.customer_id) {
        const { data: customer } = await supabase
          .from('customers')
          .select('name, address, phone, email, gst_number')
          .eq('id', invoice.customer_id)
          .single();
        party = customer || {};
      } else if (invoice.supplier_id) {
        const { data: supplier } = await supabase
          .from('suppliers')
          .select('name, address, phone, email, gst_number')
          .eq('id', invoice.supplier_id)
          .single();
        party = supplier || {};
      }

      return {
        invoice,
        company: company || { name: '', address: '', phone: '', email: '', gst_number: '' },
        party,
      };
    } catch (error) {
      console.error('Error generating invoice PDF data:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to generate PDF data', { error });
    }
  }

  /**
   * Create credit note
   * Requirement 5.7: Create credit notes for returns/adjustments
   */
  async createCreditNote(request: CreditNoteRequest): Promise<Invoice> {
    try {
      const originalInvoice = await this.getInvoiceById(request.invoice_id);
      if (!originalInvoice) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Original invoice not found');
      }

      // Calculate credit note totals
      const creditAmount = request.items.reduce((sum, item) => sum + item.amount, 0);

      // Generate credit note number
      const creditNoteNumber = await this.generateCreditNoteNumber(
        originalInvoice.company_id,
        originalInvoice.invoice_type
      );

      // Create credit note as a negative invoice
      const creditNoteData = {
        company_id: originalInvoice.company_id,
        invoice_number: creditNoteNumber,
        invoice_type: originalInvoice.invoice_type,
        customer_id: originalInvoice.customer_id,
        supplier_id: originalInvoice.supplier_id,
        invoice_date: request.credit_date,
        due_date: request.credit_date,
        subtotal: -creditAmount,
        tax_amount: 0,
        discount_amount: 0,
        total_amount: -creditAmount,
        paid_amount: 0,
        balance_amount: -creditAmount,
        status: 'draft',
        notes: `Credit Note for Invoice ${originalInvoice.invoice_number}. Reason: ${request.reason}`,
        created_by: request.created_by,
      };

      const { data: creditNote, error: creditError } = await supabase
        .from('invoices')
        .insert(creditNoteData)
        .select()
        .single();

      if (creditError) throw creditError;

      // Create credit note items
      const creditItems = request.items.map(item => ({
        invoice_id: creditNote.id,
        description: `Credit for ${item.quantity} units`,
        quantity: -item.quantity,
        unit_price: item.amount / item.quantity,
        discount_percentage: 0,
        discount_amount: 0,
        tax_rate: 0,
        tax_amount: 0,
        total_amount: -item.amount,
      }));

      const { data: items, error: itemsError } = await supabase
        .from('invoice_items')
        .insert(creditItems)
        .select();

      if (itemsError) throw itemsError;

      // Update original invoice balance
      const newBalance = originalInvoice.balance_amount - creditAmount;
      await supabase
        .from('invoices')
        .update({
          balance_amount: newBalance,
          updated_at: new Date().toISOString(),
        })
        .eq('id', request.invoice_id);

      return { ...creditNote, items: items || [] } as Invoice;
    } catch (error) {
      console.error('Error creating credit note:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to create credit note', { error });
    }
  }

  /**
   * Record payment against invoice
   * Requirement 8.1, 8.2: Track invoice payments
   */
  async recordPayment(
    invoiceId: string,
    amount: number,
    paymentDate: string,
    paymentMethod: string,
    referenceNumber?: string,
    userId?: string
  ): Promise<void> {
    try {
      const invoice = await this.getInvoiceById(invoiceId);
      if (!invoice) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Invoice not found');
      }

      if (amount > invoice.balance_amount) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Payment amount exceeds invoice balance'
        );
      }

      const newPaidAmount = invoice.paid_amount + amount;
      const newBalance = (invoice.total_amount || 0) - newPaidAmount;
      const newStatus = newBalance <= 0.01 ? 'paid' : 'partial';

      // Update invoice
      await supabase
        .from('invoices')
        .update({
          paid_amount: newPaidAmount,
          balance_amount: newBalance,
          status: newStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('id', invoiceId);

      // Create payment record
      await supabase
        .from('payments')
        .insert({
          company_id: invoice.company_id,
          invoice_id: invoiceId,
          customer_id: invoice.customer_id,
          supplier_id: invoice.supplier_id,
          payment_date: paymentDate,
          amount,
          payment_method: paymentMethod,
          reference_number: referenceNumber,
          created_by: userId,
        });
    } catch (error) {
      console.error('Error recording payment:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to record payment', { error });
    }
  }

  /**
   * Cancel invoice
   */
  async cancelInvoice(id: string, reason: string, userId: string): Promise<void> {
    try {
      const invoice = await this.getInvoiceById(id);
      if (!invoice) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Invoice not found');
      }

      if (invoice.paid_amount > 0) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Cannot cancel invoice with payments. Create a credit note instead.'
        );
      }

      await supabase
        .from('invoices')
        .update({
          status: 'cancelled',
          notes: `${invoice.notes || ''}\nCancelled: ${reason}`,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);
    } catch (error) {
      console.error('Error cancelling invoice:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to cancel invoice', { error });
    }
  }

  /**
   * Get invoice statistics
   */
  async getInvoiceStats(companyId: string, invoiceType: 'sales' | 'purchase'): Promise<{
    total_invoices: number;
    total_amount: number;
    paid_amount: number;
    outstanding_amount: number;
    overdue_amount: number;
  }> {
    try {
      const { data: invoices, error } = await supabase
        .from('invoices')
        .select('total_amount, paid_amount, balance_amount, due_date, status')
        .eq('company_id', companyId)
        .eq('invoice_type', invoiceType)
        .neq('status', 'cancelled');

      if (error) throw error;

      const today = new Date().toISOString().split('T')[0];
      const stats = {
        total_invoices: invoices?.length || 0,
        total_amount: 0,
        paid_amount: 0,
        outstanding_amount: 0,
        overdue_amount: 0,
      };

      invoices?.forEach((inv: any) => {
        const totalAmount = inv.total_amount || 0;
        const paidAmount = inv.paid_amount || 0;
        const balanceAmount = inv.balance_amount || 0;
        
        stats.total_amount += totalAmount;
        stats.paid_amount += paidAmount;
        stats.outstanding_amount += balanceAmount;

        if (inv.due_date && inv.due_date < today && inv.status !== 'paid') {
          stats.overdue_amount += balanceAmount;
        }
      });

      return stats;
    } catch (error) {
      console.error('Error getting invoice stats:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to get invoice stats', { error });
    }
  }

  /**
   * Generate invoice number
   */
  private async generateInvoiceNumber(
    companyId: string,
    invoiceType: 'sales' | 'purchase'
  ): Promise<string> {
    try {
      const prefix = invoiceType === 'sales' ? 'INV' : 'PINV';
      const { count, error } = await supabase
        .from('invoices')
        .select('*', { count: 'exact', head: true })
        .eq('company_id', companyId)
        .eq('invoice_type', invoiceType);

      if (error) throw error;

      const nextNumber = (count || 0) + 1;
      const year = new Date().getFullYear();
      return `${prefix}${year}${String(nextNumber).padStart(6, '0')}`;
    } catch (error) {
      console.error('Error generating invoice number:', error);
      return `INV${Date.now()}`;
    }
  }

  /**
   * Generate credit note number
   */
  private async generateCreditNoteNumber(
    companyId: string,
    invoiceType: string
  ): Promise<string> {
    try {
      const prefix = invoiceType === 'sales' ? 'CN' : 'PCN';
      const { count, error } = await supabase
        .from('invoices')
        .select('*', { count: 'exact', head: true })
        .eq('company_id', companyId)
        .like('invoice_number', `${prefix}%`);

      if (error) throw error;

      const nextNumber = (count || 0) + 1;
      const year = new Date().getFullYear();
      return `${prefix}${year}${String(nextNumber).padStart(6, '0')}`;
    } catch (error) {
      console.error('Error generating credit note number:', error);
      return `CN${Date.now()}`;
    }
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
export const invoiceService = new InvoiceService();
