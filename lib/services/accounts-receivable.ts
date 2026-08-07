// @ts-nocheck
/**
 * Accounts Receivable Service
 * 
 * Handles customer invoices, payments, aging reports, and payment reminders.
 * Integrates with sales orders and journal entries.
 * 
 * Requirements: 8.1, 20.3
 */

import { createClient } from '@supabase/supabase-js';
import { ApiError, ErrorCode } from '@/lib/utils/errors';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export interface CustomerInvoice {
  id: string;
  company_id: string;
  invoice_number: string;
  customer_id: string;
  customer_name?: string;
  sales_order_id?: string;
  invoice_date: string;
  due_date: string;
  subtotal: number;
  tax_amount: number;
  discount_amount: number;
  total_amount: number;
  paid_amount: number;
  balance_amount: number;
  status: 'draft' | 'sent' | 'partial' | 'paid' | 'overdue' | 'cancelled';
  payment_terms?: string;
  notes?: string;
  created_by: string;
  created_at: string;
  updated_at: string;
  items?: CustomerInvoiceItem[];
}

export interface CustomerInvoiceItem {
  id: string;
  invoice_id: string;
  product_id?: string;
  description: string;
  quantity: number;
  unit_price: number;
  discount_percentage: number;
  discount_amount: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
}

export interface Payment {
  id: string;
  company_id: string;
  payment_number: string;
  payment_type: 'payment' | 'receipt';
  party_type: 'supplier' | 'customer';
  party_id: string;
  payment_date: string;
  amount: number;
  payment_method: string;
  reference_number?: string;
  bank_account_id?: string;
  notes?: string;
  created_by: string;
  created_at: string;
  allocations?: PaymentAllocation[];
}

export interface PaymentAllocation {
  id: string;
  payment_id: string;
  invoice_id: string;
  invoice_type: 'supplier_invoice' | 'customer_invoice';
  allocated_amount: number;
}

export interface AgingReport {
  customer_id: string;
  customer_name: string;
  current: number;
  days_30: number;
  days_60: number;
  days_90: number;
  days_90_plus: number;
  total: number;
}

export class AccountsReceivableService {
  /**
   * Get all customer invoices
   */
  async getInvoices(companyId: string, filters?: {
    status?: string;
    customer_id?: string;
    from_date?: string;
    to_date?: string;
    overdue?: boolean;
  }): Promise<CustomerInvoice[]> {
    try {
      let query = supabase
        .from('customer_invoices')
        .select('*, items:customer_invoice_items(*)')
        .eq('company_id', companyId)
        .order('invoice_date', { ascending: false });

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }

      if (filters?.customer_id) {
        query = query.eq('customer_id', filters.customer_id);
      }

      if (filters?.from_date) {
        query = query.gte('invoice_date', filters.from_date);
      }

      if (filters?.to_date) {
        query = query.lte('invoice_date', filters.to_date);
      }

      if (filters?.overdue) {
        const today = new Date().toISOString().split('T')[0];
        query = query.lt('due_date', today).neq('status', 'paid');
      }

      const { data, error } = await query;
      if (error) throw error;

      return data as CustomerInvoice[];
    } catch (error) {
      console.error('Error fetching customer invoices:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch invoices', { error });
    }
  }

  /**
   * Get invoice by ID
   */
  async getInvoiceById(id: string): Promise<CustomerInvoice | null> {
    try {
      const { data, error } = await supabase
        .from('customer_invoices')
        .select('*, items:customer_invoice_items(*)')
        .eq('id', id)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null;
        throw error;
      }

      return data as CustomerInvoice;
    } catch (error) {
      console.error('Error fetching invoice:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch invoice', { error });
    }
  }

  /**
   * Create customer invoice from sales order
   * Requirement 8.1: Generate customer invoices from sales orders
   */
  async createInvoiceFromSalesOrder(request: {
    company_id: string;
    sales_order_id: string;
    invoice_date: string;
    due_date: string;
    payment_terms?: string;
    notes?: string;
    created_by: string;
  }): Promise<CustomerInvoice> {
    try {
      // Get sales order details
      const { data: salesOrder, error: soError } = await supabase
        .from('sales_orders')
        .select('*, items:sales_order_items(*), customer:customers(name)')
        .eq('id', request.sales_order_id)
        .eq('company_id', request.company_id)
        .single();

      if (soError) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Sales order not found', { error: soError });
      }

      // Generate invoice number
      const invoiceNumber = await this.generateInvoiceNumber(request.company_id);

      // Create invoice
      const invoiceData = {
        company_id: request.company_id,
        invoice_number: invoiceNumber,
        customer_id: salesOrder.customer_id,
        customer_name: salesOrder.customer?.name,
        sales_order_id: request.sales_order_id,
        invoice_date: request.invoice_date,
        due_date: request.due_date,
        subtotal: salesOrder.subtotal,
        tax_amount: salesOrder.tax_amount,
        discount_amount: salesOrder.discount_amount || 0,
        total_amount: salesOrder.total_amount,
        paid_amount: 0,
        balance_amount: salesOrder.total_amount,
        status: 'draft',
        payment_terms: request.payment_terms,
        notes: request.notes,
        created_by: request.created_by,
      };

      const { data: invoice, error: invoiceError } = await supabase
        .from('customer_invoices')
        .insert(invoiceData)
        .select()
        .single();

      if (invoiceError) throw invoiceError;

      // Create invoice items from sales order items
      const itemsData = salesOrder.items.map((item: any) => ({
        invoice_id: invoice.id,
        product_id: item.product_id,
        description: item.description,
        quantity: item.quantity,
        unit_price: item.unit_price,
        discount_percentage: item.discount_percentage || 0,
        discount_amount: item.discount_amount || 0,
        tax_rate: item.tax_rate,
        tax_amount: item.tax_amount,
        total_amount: item.total_amount,
      }));

      const { data: items, error: itemsError } = await supabase
        .from('customer_invoice_items')
        .insert(itemsData)
        .select();

      if (itemsError) throw itemsError;

      return { ...invoice, items: items || [] } as CustomerInvoice;
    } catch (error) {
      console.error('Error creating invoice from sales order:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to create invoice', { error });
    }
  }

  /**
   * Create manual customer invoice
   * Requirement 8.1: Record customer invoices
   */
  async createInvoice(request: {
    company_id: string;
    invoice_number?: string;
    customer_id: string;
    invoice_date: string;
    due_date: string;
    items: Omit<CustomerInvoiceItem, 'id' | 'invoice_id'>[];
    payment_terms?: string;
    notes?: string;
    created_by: string;
  }): Promise<CustomerInvoice> {
    try {
      // Calculate totals
      const subtotal = request.items.reduce((sum, item) => {
        const itemSubtotal = item.unit_price * item.quantity;
        return sum + itemSubtotal;
      }, 0);

      const discountAmount = request.items.reduce((sum, item) => sum + (item.discount_amount || 0), 0);
      const taxAmount = request.items.reduce((sum, item) => sum + item.tax_amount, 0);
      const totalAmount = subtotal - discountAmount + taxAmount;

      // Generate invoice number if not provided
      const invoiceNumber = request.invoice_number || await this.generateInvoiceNumber(request.company_id);

      // Get customer name
      const { data: customer } = await supabase
        .from('customers')
        .select('name')
        .eq('id', request.customer_id)
        .single();

      // Create invoice
      const invoiceData = {
        company_id: request.company_id,
        invoice_number: invoiceNumber,
        customer_id: request.customer_id,
        customer_name: customer?.name,
        invoice_date: request.invoice_date,
        due_date: request.due_date,
        subtotal,
        tax_amount: taxAmount,
        discount_amount: discountAmount,
        total_amount: totalAmount,
        paid_amount: 0,
        balance_amount: totalAmount,
        status: 'draft',
        payment_terms: request.payment_terms,
        notes: request.notes,
        created_by: request.created_by,
      };

      const { data: invoice, error: invoiceError } = await supabase
        .from('customer_invoices')
        .insert(invoiceData)
        .select()
        .single();

      if (invoiceError) throw invoiceError;

      // Create invoice items
      const itemsData = request.items.map(item => ({
        ...item,
        invoice_id: invoice.id,
      }));

      const { data: items, error: itemsError } = await supabase
        .from('customer_invoice_items')
        .insert(itemsData)
        .select();

      if (itemsError) throw itemsError;

      return { ...invoice, items: items || [] } as CustomerInvoice;
    } catch (error) {
      console.error('Error creating invoice:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to create invoice', { error });
    }
  }

  /**
   * Send invoice to customer
   */
  async sendInvoice(id: string, userId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('customer_invoices')
        .update({
          status: 'sent',
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);

      if (error) throw error;

      // TODO: Implement email sending
    } catch (error) {
      console.error('Error sending invoice:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to send invoice', { error });
    }
  }

  /**
   * Record payment against invoice
   * Requirement 8.1: Process customer payments
   */
  async recordPayment(request: {
    company_id: string;
    customer_id: string;
    payment_date: string;
    amount: number;
    payment_method: string;
    reference_number?: string;
    bank_account_id?: string;
    invoice_allocations: Array<{ invoice_id: string; amount: number }>;
    notes?: string;
    created_by: string;
  }): Promise<Payment> {
    try {
      // Generate payment number
      const paymentNumber = await this.generatePaymentNumber(request.company_id);

      // Create payment
      const paymentData = {
        company_id: request.company_id,
        payment_number: paymentNumber,
        payment_type: 'receipt',
        party_type: 'customer',
        party_id: request.customer_id,
        payment_date: request.payment_date,
        amount: request.amount,
        payment_method: request.payment_method,
        reference_number: request.reference_number,
        bank_account_id: request.bank_account_id,
        notes: request.notes,
        created_by: request.created_by,
      };

      const { data: payment, error: paymentError } = await supabase
        .from('payments')
        .insert(paymentData)
        .select()
        .single();

      if (paymentError) throw paymentError;

      // Create payment allocations
      const allocationsData = request.invoice_allocations.map(alloc => ({
        payment_id: payment.id,
        invoice_id: alloc.invoice_id,
        invoice_type: 'customer_invoice',
        allocated_amount: alloc.amount,
      }));

      const { data: allocations, error: allocError } = await supabase
        .from('payment_allocations')
        .insert(allocationsData)
        .select();

      if (allocError) throw allocError;

      // Update invoice paid amounts and status
      for (const alloc of request.invoice_allocations) {
        await this.updateInvoicePayment(alloc.invoice_id, alloc.amount);
      }

      // Create journal entry for payment
      await this.createPaymentJournalEntry(payment, request.customer_id);

      // Update sales order payment status if applicable
      for (const alloc of request.invoice_allocations) {
        await this.updateSalesOrderPaymentStatus(alloc.invoice_id);
      }

      return { ...payment, allocations: allocations || [] } as Payment;
    } catch (error) {
      console.error('Error recording payment:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to record payment', { error });
    }
  }

  /**
   * Get aging report
   * Requirement 20.3: Generate aging reports
   */
  async getAgingReport(companyId: string): Promise<AgingReport[]> {
    try {
      const { data: invoices, error } = await supabase
        .from('customer_invoices')
        .select('customer_id, customer_name, balance_amount, due_date')
        .eq('company_id', companyId)
        .neq('status', 'paid')
        .neq('status', 'cancelled');

      if (error) throw error;

      // Group by customer and calculate aging buckets
      const agingMap = new Map<string, AgingReport>();
      const today = new Date();

      invoices?.forEach((invoice: any) => {
        const dueDate = new Date(invoice.due_date);
        const daysOverdue = Math.floor((today.getTime() - dueDate.getTime()) / (1000 * 60 * 60 * 24));
        const balance = invoice.balance_amount || 0;

        if (!agingMap.has(invoice.customer_id)) {
          agingMap.set(invoice.customer_id, {
            customer_id: invoice.customer_id,
            customer_name: invoice.customer_name || 'Unknown',
            current: 0,
            days_30: 0,
            days_60: 0,
            days_90: 0,
            days_90_plus: 0,
            total: 0,
          });
        }

        const aging = agingMap.get(invoice.customer_id)!;

        if (daysOverdue <= 0) {
          aging.current += balance;
        } else if (daysOverdue <= 30) {
          aging.days_30 += balance;
        } else if (daysOverdue <= 60) {
          aging.days_60 += balance;
        } else if (daysOverdue <= 90) {
          aging.days_90 += balance;
        } else {
          aging.days_90_plus += balance;
        }

        aging.total += balance;
      });

      return Array.from(agingMap.values());
    } catch (error) {
      console.error('Error generating aging report:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to generate aging report', { error });
    }
  }

  /**
   * Send payment reminders
   * Requirement 20.3: Automated payment reminders
   */
  async sendPaymentReminders(companyId: string): Promise<number> {
    try {
      const today = new Date();
      const reminderDate = new Date(today);
      reminderDate.setDate(reminderDate.getDate() + 3); // 3 days before due

      const { data: invoices, error } = await supabase
        .from('customer_invoices')
        .select('*')
        .eq('company_id', companyId)
        .in('status', ['sent', 'partial'])
        .lte('due_date', reminderDate.toISOString().split('T')[0])
        .gt('balance_amount', 0);

      if (error) throw error;

      // TODO: Implement email sending
      // For now, just return count
      return invoices?.length || 0;
    } catch (error) {
      console.error('Error sending payment reminders:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to send reminders', { error });
    }
  }

  /**
   * Mark overdue invoices
   */
  async markOverdueInvoices(companyId: string): Promise<number> {
    try {
      const today = new Date().toISOString().split('T')[0];

      const { data, error } = await supabase
        .from('customer_invoices')
        .update({ status: 'overdue' })
        .eq('company_id', companyId)
        .in('status', ['sent', 'partial'])
        .lt('due_date', today)
        .gt('balance_amount', 0)
        .select();

      if (error) throw error;

      return data?.length || 0;
    } catch (error) {
      console.error('Error marking overdue invoices:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to mark overdue invoices', { error });
    }
  }

  /**
   * Get customer outstanding balance
   */
  async getCustomerOutstanding(companyId: string, customerId: string): Promise<number> {
    try {
      const { data: invoices, error } = await supabase
        .from('customer_invoices')
        .select('balance_amount')
        .eq('company_id', companyId)
        .eq('customer_id', customerId)
        .neq('status', 'paid')
        .neq('status', 'cancelled');

      if (error) throw error;

      return invoices?.reduce((sum, inv) => sum + (inv.balance_amount || 0), 0) || 0;
    } catch (error) {
      console.error('Error getting customer outstanding:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to get customer outstanding', { error });
    }
  }

  /**
   * Update invoice payment
   */
  private async updateInvoicePayment(invoiceId: string, amount: number): Promise<void> {
    try {
      const invoice = await this.getInvoiceById(invoiceId);
      if (!invoice) throw new Error('Invoice not found');

      const newPaidAmount = invoice.paid_amount + amount;
      const newBalance = invoice.total_amount - newPaidAmount;
      const newStatus = newBalance <= 0.01 ? 'paid' : 'partial';

      const { error } = await supabase
        .from('customer_invoices')
        .update({
          paid_amount: newPaidAmount,
          balance_amount: newBalance,
          status: newStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('id', invoiceId);

      if (error) throw error;
    } catch (error) {
      console.error('Error updating invoice payment:', error);
      throw error;
    }
  }

  /**
   * Update sales order payment status
   */
  private async updateSalesOrderPaymentStatus(invoiceId: string): Promise<void> {
    try {
      const invoice = await this.getInvoiceById(invoiceId);
      if (!invoice || !invoice.sales_order_id) return;

      // Get all invoices for this sales order
      const { data: invoices, error } = await supabase
        .from('customer_invoices')
        .select('total_amount, paid_amount')
        .eq('sales_order_id', invoice.sales_order_id);

      if (error) throw error;

      const totalAmount = invoices?.reduce((sum, inv) => sum + inv.total_amount, 0) || 0;
      const paidAmount = invoices?.reduce((sum, inv) => sum + inv.paid_amount, 0) || 0;

      let paymentStatus: 'pending' | 'partial' | 'paid' = 'pending';
      if (paidAmount >= totalAmount - 0.01) {
        paymentStatus = 'paid';
      } else if (paidAmount > 0) {
        paymentStatus = 'partial';
      }

      await supabase
        .from('sales_orders')
        .update({ payment_status: paymentStatus })
        .eq('id', invoice.sales_order_id);
    } catch (error) {
      console.error('Error updating sales order payment status:', error);
      // Don't throw - this is a secondary operation
    }
  }

  /**
   * Create journal entry for payment
   */
  private async createPaymentJournalEntry(payment: any, customerId: string): Promise<void> {
    try {
      // TODO: Get actual account IDs from chart of accounts
      // For now, this is a placeholder
      const journalEntry = {
        company_id: payment.company_id,
        entry_date: payment.payment_date,
        reference_type: 'payment',
        reference_id: payment.id,
        description: `Payment from customer - ${payment.payment_number}`,
        lines: [
          {
            account_id: 'bank-account-id', // Placeholder
            description: 'Bank Account',
            debit_amount: payment.amount,
            credit_amount: 0,
            line_number: 1,
          },
          {
            account_id: 'accounts-receivable-account-id', // Placeholder
            description: 'Accounts Receivable',
            debit_amount: 0,
            credit_amount: payment.amount,
            line_number: 2,
          },
        ],
        created_by: payment.created_by,
      };

      // await journalService.createJournalEntry(journalEntry);
      // await journalService.postJournalEntry(journalEntry.id, payment.created_by);
    } catch (error) {
      console.error('Error creating payment journal entry:', error);
      // Don't throw - payment should succeed even if journal entry fails
    }
  }

  /**
   * Generate invoice number
   */
  private async generateInvoiceNumber(companyId: string): Promise<string> {
    try {
      const { count, error } = await supabase
        .from('customer_invoices')
        .select('*', { count: 'exact', head: true })
        .eq('company_id', companyId);

      if (error) throw error;

      const nextNumber = (count || 0) + 1;
      const year = new Date().getFullYear();
      return `INV${year}${String(nextNumber).padStart(6, '0')}`;
    } catch (error) {
      console.error('Error generating invoice number:', error);
      return `INV${Date.now()}`;
    }
  }

  /**
   * Generate payment number
   */
  private async generatePaymentNumber(companyId: string): Promise<string> {
    try {
      const { count, error } = await supabase
        .from('payments')
        .select('*', { count: 'exact', head: true })
        .eq('company_id', companyId)
        .eq('payment_type', 'receipt');

      if (error) throw error;

      const nextNumber = (count || 0) + 1;
      const year = new Date().getFullYear();
      return `REC${year}${String(nextNumber).padStart(6, '0')}`;
    } catch (error) {
      console.error('Error generating payment number:', error);
      return `REC${Date.now()}`;
    }
  }
}

// Export singleton instance
export const accountsReceivableService = new AccountsReceivableService();
