// @ts-nocheck
/**
 * Customer Credit (Udhar) Tracking Service
 * Customer-wise credit ledger with payment reminders
 * 
 * Requirements: 8.5
 */

import { createClient } from '@/lib/supabase';

export interface CustomerCredit {
  customerId: string;
  customerName: string;
  customerPhone?: string;
  totalCredit: number;
  totalPaid: number;
  balance: number;
  lastCreditDate?: Date;
  lastPaymentDate?: Date;
  creditLimit?: number;
}

export interface CreditTransaction {
  id: string;
  customerId: string;
  type: 'CREDIT_SALE' | 'PAYMENT';
  amount: number;
  balance: number;
  invoiceId?: string;
  paymentId?: string;
  description: string;
  date: Date;
  dueDate?: Date;
  createdBy: string;
}

export interface PaymentReminder {
  customerId: string;
  customerName: string;
  customerPhone?: string;
  balance: number;
  overdueAmount: number;
  oldestDueDate?: Date;
  daysPastDue: number;
}

export class CustomerCreditUdharService {
  private supabase = createClient();

  /**
   * Record credit sale (udhar)
   */
  async recordCreditSale(
    customerId: string,
    invoiceId: string,
    amount: number,
    dueDate?: Date
  ): Promise<CreditTransaction> {
    try {
      const user = await this.supabase.auth.getUser();
      if (!user.data.user) {
        throw new Error('User not authenticated');
      }

      // Get current balance
      const currentBalance = await this.getCustomerBalance(customerId);
      const newBalance = currentBalance + amount;

      // Record transaction
      const { data: transaction, error } = await this.supabase
        .from('customer_credit_transactions')
        .insert({
          customer_id: customerId,
          type: 'CREDIT_SALE',
          amount,
          balance: newBalance,
          invoice_id: invoiceId,
          description: `Credit sale - Invoice ${invoiceId}`,
          date: new Date().toISOString(),
          due_date: dueDate?.toISOString(),
          created_by: user.data.user.id
        })
        .select()
        .single();

      if (error || !transaction) {
        throw new Error('Failed to record credit sale');
      }

      return this.mapToTransaction(transaction);
    } catch (error) {
      console.error('Error recording credit sale:', error);
      throw error;
    }
  }

  /**
   * Record payment
   */
  async recordPayment(
    customerId: string,
    amount: number,
    paymentId?: string,
    notes?: string
  ): Promise<CreditTransaction> {
    try {
      const user = await this.supabase.auth.getUser();
      if (!user.data.user) {
        throw new Error('User not authenticated');
      }

      // Get current balance
      const currentBalance = await this.getCustomerBalance(customerId);
      const newBalance = currentBalance - amount;

      // Record transaction
      const { data: transaction, error } = await this.supabase
        .from('customer_credit_transactions')
        .insert({
          customer_id: customerId,
          type: 'PAYMENT',
          amount,
          balance: newBalance,
          payment_id: paymentId,
          description: notes || `Payment received - ₹${amount}`,
          date: new Date().toISOString(),
          created_by: user.data.user.id
        })
        .select()
        .single();

      if (error || !transaction) {
        throw new Error('Failed to record payment');
      }

      return this.mapToTransaction(transaction);
    } catch (error) {
      console.error('Error recording payment:', error);
      throw error;
    }
  }

  /**
   * Get customer balance
   */
  async getCustomerBalance(customerId: string): Promise<number> {
    try {
      const { data: transactions, error } = await this.supabase
        .from('customer_credit_transactions')
        .select('type, amount')
        .eq('customer_id', customerId);

      if (error) {
        throw error;
      }

      if (!transactions || transactions.length === 0) {
        return 0;
      }

      // Calculate balance
      let balance = 0;
      transactions.forEach(trans => {
        if (trans.type === 'CREDIT_SALE') {
          balance += trans.amount;
        } else if (trans.type === 'PAYMENT') {
          balance -= trans.amount;
        }
      });

      return balance;
    } catch (error) {
      console.error('Error getting customer balance:', error);
      return 0;
    }
  }

  /**
   * Get customer credit summary
   */
  async getCustomerCreditSummary(customerId: string): Promise<CustomerCredit> {
    try {
      // Get customer details
      const { data: customer, error: customerError } = await this.supabase
        .from('customers')
        .select('id, name, phone, credit_limit')
        .eq('id', customerId)
        .single();

      if (customerError || !customer) {
        throw new Error('Customer not found');
      }

      // Get transactions
      const { data: transactions, error: transError } = await this.supabase
        .from('customer_credit_transactions')
        .select('type, amount, date')
        .eq('customer_id', customerId)
        .order('date', { ascending: false });

      if (transError) {
        throw error;
      }

      // Calculate summary
      let totalCredit = 0;
      let totalPaid = 0;
      let lastCreditDate: Date | undefined;
      let lastPaymentDate: Date | undefined;

      (transactions || []).forEach(trans => {
        if (trans.type === 'CREDIT_SALE') {
          totalCredit += trans.amount;
          if (!lastCreditDate) {
            lastCreditDate = new Date(trans.date);
          }
        } else if (trans.type === 'PAYMENT') {
          totalPaid += trans.amount;
          if (!lastPaymentDate) {
            lastPaymentDate = new Date(trans.date);
          }
        }
      });

      return {
        customerId: customer.id,
        customerName: customer.name,
        customerPhone: customer.phone,
        totalCredit,
        totalPaid,
        balance: totalCredit - totalPaid,
        lastCreditDate,
        lastPaymentDate,
        creditLimit: customer.credit_limit
      };
    } catch (error) {
      console.error('Error getting customer credit summary:', error);
      throw error;
    }
  }

  /**
   * Get customer transaction history
   */
  async getCustomerTransactions(customerId: string, limit: number = 50): Promise<CreditTransaction[]> {
    try {
      const { data: transactions, error } = await this.supabase
        .from('customer_credit_transactions')
        .select('*')
        .eq('customer_id', customerId)
        .order('date', { ascending: false })
        .limit(limit);

      if (error) {
        throw error;
      }

      return (transactions || []).map(t => this.mapToTransaction(t));
    } catch (error) {
      console.error('Error getting customer transactions:', error);
      return [];
    }
  }

  /**
   * Get all customers with credit balance
   */
  async getCustomersWithCredit(): Promise<CustomerCredit[]> {
    try {
      // Get all customers
      const { data: customers, error: customerError } = await this.supabase
        .from('customers')
        .select('id, name, phone, credit_limit');

      if (customerError || !customers) {
        return [];
      }

      // Get credit summaries for each customer
      const summaries: CustomerCredit[] = [];
      for (const customer of customers) {
        const summary = await this.getCustomerCreditSummary(customer.id);
        if (summary.balance > 0) {
          summaries.push(summary);
        }
      }

      // Sort by balance descending
      return summaries.sort((a, b) => b.balance - a.balance);
    } catch (error) {
      console.error('Error getting customers with credit:', error);
      return [];
    }
  }

  /**
   * Get payment reminders
   */
  async getPaymentReminders(): Promise<PaymentReminder[]> {
    try {
      const today = new Date();
      const reminders: PaymentReminder[] = [];

      // Get customers with credit
      const customersWithCredit = await this.getCustomersWithCredit();

      for (const customer of customersWithCredit) {
        // Get overdue transactions
        const { data: overdueTransactions, error } = await this.supabase
          .from('customer_credit_transactions')
          .select('amount, due_date')
          .eq('customer_id', customer.customerId)
          .eq('type', 'CREDIT_SALE')
          .lt('due_date', today.toISOString())
          .order('due_date', { ascending: true });

        if (error) {
          continue;
        }

        let overdueAmount = 0;
        let oldestDueDate: Date | undefined;
        let daysPastDue = 0;

        if (overdueTransactions && overdueTransactions.length > 0) {
          overdueTransactions.forEach(trans => {
            overdueAmount += trans.amount;
          });

          oldestDueDate = new Date(overdueTransactions[0].due_date);
          daysPastDue = Math.floor((today.getTime() - oldestDueDate.getTime()) / (1000 * 60 * 60 * 24));
        }

        if (customer.balance > 0) {
          reminders.push({
            customerId: customer.customerId,
            customerName: customer.customerName,
            customerPhone: customer.customerPhone,
            balance: customer.balance,
            overdueAmount,
            oldestDueDate,
            daysPastDue
          });
        }
      }

      // Sort by days past due descending
      return reminders.sort((a, b) => b.daysPastDue - a.daysPastDue);
    } catch (error) {
      console.error('Error getting payment reminders:', error);
      return [];
    }
  }

  /**
   * Send payment reminder (placeholder for SMS/WhatsApp integration)
   */
  async sendPaymentReminder(customerId: string): Promise<boolean> {
    try {
      const summary = await this.getCustomerCreditSummary(customerId);

      // TODO: Integrate with SMS/WhatsApp service
      console.log(`Payment reminder for ${summary.customerName}: Balance ₹${summary.balance}`);

      // Log reminder sent
      const user = await this.supabase.auth.getUser();
      await this.supabase
        .from('customer_credit_reminders')
        .insert({
          customer_id: customerId,
          balance: summary.balance,
          sent_at: new Date().toISOString(),
          sent_by: user.data.user?.id
        });

      return true;
    } catch (error) {
      console.error('Error sending payment reminder:', error);
      return false;
    }
  }

  /**
   * Map database record to CreditTransaction
   */
  private mapToTransaction(record: any): CreditTransaction {
    return {
      id: record.id,
      customerId: record.customer_id,
      type: record.type,
      amount: record.amount,
      balance: record.balance,
      invoiceId: record.invoice_id,
      paymentId: record.payment_id,
      description: record.description,
      date: new Date(record.date),
      dueDate: record.due_date ? new Date(record.due_date) : undefined,
      createdBy: record.created_by
    };
  }
}

export const customerCreditUdharService = new CustomerCreditUdharService();
