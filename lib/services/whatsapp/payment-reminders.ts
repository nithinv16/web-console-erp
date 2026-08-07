// @ts-nocheck
/**
 * Automated Payment Reminders Service
 * 
 * This service automatically sends payment reminders via WhatsApp:
 * - 3 days before due date
 * - 1 day before due date
 * - On due date
 * 
 * Runs as a scheduled job (cron) to check for upcoming due invoices
 */

import { createClient } from '@/lib/supabase';
import { whatsappAPI } from './whatsapp-business-api';
import { paymentReminderTemplate } from './message-templates';

// Reminder types
export type ReminderType = 'three_days_before' | 'one_day_before' | 'on_due_date';

// Reminder configuration
interface ReminderConfig {
  enabled: boolean;
  threeDaysBefore: boolean;
  oneDayBefore: boolean;
  onDueDate: boolean;
  sendTime: string; // HH:MM format (e.g., "09:00")
}

// Invoice with reminder info
interface InvoiceForReminder {
  id: string;
  invoice_number: string;
  customer_id: string;
  customer_name: string;
  customer_phone: string;
  total_amount: number;
  due_date: string;
  payment_status: string;
  outstanding_amount: number;
}

/**
 * Payment Reminders Service
 */
export class PaymentRemindersService {
  private supabase = createClient();

  /**
   * Process all pending payment reminders
   * This should be called by a cron job daily
   */
  async processReminders(): Promise<ProcessRemindersResult> {
    try {
      const results: ProcessRemindersResult = {
        success: true,
        processed: 0,
        sent: 0,
        failed: 0,
        errors: [],
      };

      // Get reminder configuration
      const config = await this.getReminderConfig();
      if (!config.enabled) {
        return { ...results, message: 'Reminders are disabled' };
      }

      // Get invoices needing reminders
      const invoices = await this.getInvoicesForReminders();

      for (const invoice of invoices) {
        results.processed++;

        try {
          // Determine which reminders to send
          const remindersToSend = this.determineRemindersToSend(invoice, config);

          for (const reminderType of remindersToSend) {
            const sent = await this.sendReminder(invoice, reminderType);
            if (sent) {
              results.sent++;
              await this.logReminder(invoice.id, reminderType, 'sent');
            } else {
              results.failed++;
              await this.logReminder(invoice.id, reminderType, 'failed');
            }
          }
        } catch (error) {
          results.failed++;
          results.errors.push({
            invoiceId: invoice.id,
            error: error instanceof Error ? error.message : 'Unknown error',
          });
        }
      }

      return results;
    } catch (error) {
      console.error('Error processing payment reminders:', error);
      return {
        success: false,
        processed: 0,
        sent: 0,
        failed: 0,
        errors: [{ error: error instanceof Error ? error.message : 'Unknown error' }],
      };
    }
  }

  /**
   * Send a single payment reminder
   */
  async sendReminder(
    invoice: InvoiceForReminder,
    reminderType: ReminderType
  ): Promise<boolean> {
    try {
      // Check if reminder already sent
      const alreadySent = await this.isReminderSent(invoice.id, reminderType);
      if (alreadySent) {
        console.log(`Reminder already sent for invoice ${invoice.invoice_number}, type: ${reminderType}`);
        return false;
      }

      // Check if customer has WhatsApp enabled
      if (!invoice.customer_phone) {
        console.log(`No phone number for customer ${invoice.customer_name}`);
        return false;
      }

      // Format amount
      const amount = new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
      }).format(invoice.outstanding_amount);

      // Format due date
      const dueDate = new Date(invoice.due_date).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });

      // Generate payment link
      const paymentLink = await this.generatePaymentLink(invoice.id);

      // Create reminder message template
      const template = paymentReminderTemplate(
        invoice.customer_name,
        amount,
        dueDate,
        paymentLink
      );

      // Send via WhatsApp
      const result = await whatsappAPI.sendTemplateMessage(
        invoice.customer_phone,
        template
      );

      if (result.success) {
        console.log(`Payment reminder sent for invoice ${invoice.invoice_number}`);
        return true;
      } else {
        console.error(`Failed to send reminder: ${result.error}`);
        return false;
      }
    } catch (error) {
      console.error('Error sending payment reminder:', error);
      return false;
    }
  }

  /**
   * Get invoices that need reminders
   */
  private async getInvoicesForReminders(): Promise<InvoiceForReminder[]> {
    try {
      const today = new Date();
      const threeDaysFromNow = new Date(today);
      threeDaysFromNow.setDate(today.getDate() + 3);

      // Get unpaid/partially paid invoices with due dates in the next 3 days
      const { data, error } = await this.supabase
        .from('invoices')
        .select(`
          id,
          invoice_number,
          customer_id,
          total_amount,
          due_date,
          payment_status,
          outstanding_amount,
          customers (
            id,
            name,
            phone,
            whatsapp_enabled
          )
        `)
        .in('payment_status', ['unpaid', 'partially_paid'])
        .gte('due_date', today.toISOString().split('T')[0])
        .lte('due_date', threeDaysFromNow.toISOString().split('T')[0])
        .eq('customers.whatsapp_enabled', true);

      if (error) throw error;

      // Transform data
      return (data || []).map((invoice: any) => ({
        id: invoice.id,
        invoice_number: invoice.invoice_number,
        customer_id: invoice.customer_id,
        customer_name: invoice.customers?.name || 'Customer',
        customer_phone: invoice.customers?.phone || '',
        total_amount: invoice.total_amount,
        due_date: invoice.due_date,
        payment_status: invoice.payment_status,
        outstanding_amount: invoice.outstanding_amount || invoice.total_amount,
      }));
    } catch (error) {
      console.error('Error fetching invoices for reminders:', error);
      return [];
    }
  }

  /**
   * Determine which reminders to send for an invoice
   */
  private determineRemindersToSend(
    invoice: InvoiceForReminder,
    config: ReminderConfig
  ): ReminderType[] {
    const reminders: ReminderType[] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const dueDate = new Date(invoice.due_date);
    dueDate.setHours(0, 0, 0, 0);
    
    const daysUntilDue = Math.ceil((dueDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    // 3 days before
    if (daysUntilDue === 3 && config.threeDaysBefore) {
      reminders.push('three_days_before');
    }

    // 1 day before
    if (daysUntilDue === 1 && config.oneDayBefore) {
      reminders.push('one_day_before');
    }

    // On due date
    if (daysUntilDue === 0 && config.onDueDate) {
      reminders.push('on_due_date');
    }

    return reminders;
  }

  /**
   * Check if reminder was already sent
   */
  private async isReminderSent(
    invoiceId: string,
    reminderType: ReminderType
  ): Promise<boolean> {
    try {
      const { data, error } = await this.supabase
        .from('payment_reminders')
        .select('id')
        .eq('invoice_id', invoiceId)
        .eq('reminder_type', reminderType)
        .eq('status', 'sent')
        .single();

      return !!data;
    } catch (error) {
      return false;
    }
  }

  /**
   * Log reminder sent
   */
  private async logReminder(
    invoiceId: string,
    reminderType: ReminderType,
    status: 'sent' | 'failed'
  ): Promise<void> {
    try {
      await this.supabase.from('payment_reminders').insert({
        invoice_id: invoiceId,
        reminder_type: reminderType,
        status,
        sent_at: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Error logging reminder:', error);
    }
  }

  /**
   * Get reminder configuration
   */
  private async getReminderConfig(): Promise<ReminderConfig> {
    try {
      const { data, error } = await this.supabase
        .from('whatsapp_config')
        .select('payment_reminders_config')
        .single();

      if (error || !data) {
        // Return default config
        return {
          enabled: true,
          threeDaysBefore: true,
          oneDayBefore: true,
          onDueDate: true,
          sendTime: '09:00',
        };
      }

      return data.payment_reminders_config as ReminderConfig;
    } catch (error) {
      // Return default config on error
      return {
        enabled: true,
        threeDaysBefore: true,
        oneDayBefore: true,
        onDueDate: true,
        sendTime: '09:00',
      };
    }
  }

  /**
   * Generate payment link for invoice
   */
  private async generatePaymentLink(invoiceId: string): Promise<string> {
    // This should generate a secure payment link
    // For now, return a placeholder
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://yourdomain.com';
    return `${baseUrl}/invoices/${invoiceId}/pay`;
  }

  /**
   * Update reminder configuration
   */
  async updateReminderConfig(config: Partial<ReminderConfig>): Promise<boolean> {
    try {
      const { error } = await this.supabase
        .from('whatsapp_config')
        .update({
          payment_reminders_config: config,
          updated_at: new Date().toISOString(),
        })
        .eq('id', 1); // Assuming single config row

      return !error;
    } catch (error) {
      console.error('Error updating reminder config:', error);
      return false;
    }
  }

  /**
   * Get reminder statistics
   */
  async getReminderStats(startDate: string, endDate: string): Promise<ReminderStats> {
    try {
      const { data, error } = await this.supabase
        .from('payment_reminders')
        .select('reminder_type, status')
        .gte('sent_at', startDate)
        .lte('sent_at', endDate);

      if (error) throw error;

      const stats: ReminderStats = {
        total: data?.length || 0,
        sent: data?.filter(r => r.status === 'sent').length || 0,
        failed: data?.filter(r => r.status === 'failed').length || 0,
        byType: {
          three_days_before: data?.filter(r => r.reminder_type === 'three_days_before').length || 0,
          one_day_before: data?.filter(r => r.reminder_type === 'one_day_before').length || 0,
          on_due_date: data?.filter(r => r.reminder_type === 'on_due_date').length || 0,
        },
      };

      return stats;
    } catch (error) {
      console.error('Error getting reminder stats:', error);
      return {
        total: 0,
        sent: 0,
        failed: 0,
        byType: {
          three_days_before: 0,
          one_day_before: 0,
          on_due_date: 0,
        },
      };
    }
  }
}

// Result types
export interface ProcessRemindersResult {
  success: boolean;
  processed: number;
  sent: number;
  failed: number;
  errors: Array<{ invoiceId?: string; error: string }>;
  message?: string;
}

export interface ReminderStats {
  total: number;
  sent: number;
  failed: number;
  byType: {
    three_days_before: number;
    one_day_before: number;
    on_due_date: number;
  };
}

// Export singleton instance
export const paymentRemindersService = new PaymentRemindersService();
