// @ts-nocheck
/**
 * Subscription Payment Reminders Service
 * 
 * Sends automated payment reminders for subscription billing:
 * - 7 days before billing date
 * - On billing date
 * 
 * Requirements: 18.3
 */

import { createClient } from '@/lib/supabase';
import { whatsappAPI } from './whatsapp/whatsapp-business-api';
import { sendEmail } from './email-sender';
import { addDays, format, differenceInDays } from 'date-fns';

export type SubscriptionReminderType = 'seven_days_before' | 'on_billing_date';

interface ReminderConfig {
  enabled: boolean;
  sevenDaysBefore: boolean;
  onBillingDate: boolean;
  sendTime: string; // HH:MM format
  includePaymentLink: boolean;
}

interface SubscriptionForReminder {
  id: string;
  customer_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  plan_name: string;
  plan_price: number;
  billing_cycle: string;
  next_billing_date: string;
  status: string;
  auto_renew: boolean;
  payment_method_id?: string;
}

interface ProcessRemindersResult {
  success: boolean;
  processed: number;
  sent: number;
  failed: number;
  errors: Array<{ subscription_id?: string; error: string }>;
  message?: string;
}

interface ReminderStats {
  total: number;
  sent: number;
  failed: number;
  byType: {
    seven_days_before: number;
    on_billing_date: number;
  };
}

/**
 * Subscription Payment Reminders Service
 */
export class SubscriptionPaymentRemindersService {
  private supabase = createClient();

  /**
   * Process all pending subscription payment reminders
   * Should be called by a cron job daily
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
        return { ...results, message: 'Subscription reminders are disabled' };
      }

      // Get subscriptions needing reminders
      const subscriptions = await this.getSubscriptionsForReminders();

      for (const subscription of subscriptions) {
        results.processed++;

        try {
          // Determine which reminders to send
          const remindersToSend = this.determineRemindersToSend(subscription, config);

          for (const reminderType of remindersToSend) {
            const sent = await this.sendReminder(subscription, reminderType, config);
            if (sent) {
              results.sent++;
              await this.logReminder(subscription.id, reminderType, 'sent');
            } else {
              results.failed++;
              await this.logReminder(subscription.id, reminderType, 'failed');
            }
          }
        } catch (error) {
          results.failed++;
          results.errors.push({
            subscription_id: subscription.id,
            error: error instanceof Error ? error.message : 'Unknown error',
          });
        }
      }

      return results;
    } catch (error) {
      console.error('Error processing subscription payment reminders:', error);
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
   * Send a single subscription payment reminder
   */
  async sendReminder(
    subscription: SubscriptionForReminder,
    reminderType: SubscriptionReminderType,
    config: ReminderConfig
  ): Promise<boolean> {
    try {
      // Check if reminder already sent
      const alreadySent = await this.isReminderSent(subscription.id, reminderType);
      if (alreadySent) {
        console.log(`Reminder already sent for subscription ${subscription.id}, type: ${reminderType}`);
        return false;
      }

      // Check if customer has WhatsApp enabled
      if (!subscription.customer_phone) {
        console.log(`No phone number for customer ${subscription.customer_name}`);
        return false;
      }

      // Format amount
      const amount = new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
      }).format(subscription.plan_price);

      // Format billing date
      const billingDate = new Date(subscription.next_billing_date).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });

      // Format billing cycle
      const cycle = this.formatBillingCycle(subscription.billing_cycle);

      // Generate payment link if needed
      let paymentLink = '';
      if (config.includePaymentLink && !subscription.payment_method_id) {
        paymentLink = await this.generatePaymentLink(subscription.id);
      }

      // Create reminder message based on type
      const message = this.createReminderMessage(
        subscription,
        reminderType,
        amount,
        billingDate,
        cycle,
        paymentLink
      );

      // Send via WhatsApp
      const result = await whatsappAPI.sendMessage(
        subscription.customer_phone,
        message
      );

      if (result.success) {
        console.log(`Subscription payment reminder sent for ${subscription.id}`);
        
        // Also send email if available
        if (subscription.customer_email) {
          try {
            await this.sendEmailReminder(subscription, reminderType, amount, billingDate, cycle, paymentLink);
          } catch (emailError) {
            console.warn(
              `Subscription reminder email not sent for ${subscription.id}:`,
              emailError instanceof Error ? emailError.message : emailError
            );
          }
        }
        
        return true;
      } else {
        console.error(`Failed to send reminder: ${result.error}`);
        return false;
      }
    } catch (error) {
      console.error('Error sending subscription payment reminder:', error);
      return false;
    }
  }

  /**
   * Create reminder message based on type
   */
  private createReminderMessage(
    subscription: SubscriptionForReminder,
    reminderType: SubscriptionReminderType,
    amount: string,
    billingDate: string,
    cycle: string,
    paymentLink: string
  ): string {
    const hasPaymentMethod = !!subscription.payment_method_id;
    
    if (reminderType === 'seven_days_before') {
      if (hasPaymentMethod) {
        return `Hi ${subscription.customer_name},\n\n` +
          `Your ${subscription.plan_name} subscription (${cycle}) will renew on ${billingDate}.\n\n` +
          `Amount: ${amount}\n\n` +
          `Your saved payment method will be charged automatically. ` +
          `If you wish to update your payment method or cancel, please do so before the billing date.\n\n` +
          `Thank you for your continued subscription!`;
      } else {
        return `Hi ${subscription.customer_name},\n\n` +
          `Your ${subscription.plan_name} subscription (${cycle}) will renew on ${billingDate}.\n\n` +
          `Amount: ${amount}\n\n` +
          `Please ensure payment is ready. ${paymentLink ? `Pay now: ${paymentLink}\n\n` : ''}` +
          `Thank you for your continued subscription!`;
      }
    } else { // on_billing_date
      if (hasPaymentMethod) {
        return `Hi ${subscription.customer_name},\n\n` +
          `Your ${subscription.plan_name} subscription has been renewed today.\n\n` +
          `Amount charged: ${amount}\n\n` +
          `Your saved payment method has been charged. You will receive a payment confirmation shortly.\n\n` +
          `Thank you for your subscription!`;
      } else {
        return `Hi ${subscription.customer_name},\n\n` +
          `Your ${subscription.plan_name} subscription is due for renewal today.\n\n` +
          `Amount: ${amount}\n\n` +
          `Please make payment to continue your subscription. ${paymentLink ? `Pay now: ${paymentLink}\n\n` : ''}` +
          `Thank you!`;
      }
    }
  }

  /**
   * Send email reminder
   */
  private async sendEmailReminder(
    subscription: SubscriptionForReminder,
    reminderType: SubscriptionReminderType,
    amount: string,
    billingDate: string,
    cycle: string,
    paymentLink: string
  ): Promise<void> {
    // Throws NotConfiguredError when no email provider is configured.
    const message = this.createReminderMessage(
      subscription,
      reminderType,
      amount,
      billingDate,
      cycle,
      paymentLink
    );
    await sendEmail({
      to: subscription.customer_email,
      subject: `Subscription payment reminder (${cycle})`,
      text: message,
    });
  }

  /**
   * Format billing cycle for display
   */
  private formatBillingCycle(cycle: string): string {
    const cycles: Record<string, string> = {
      monthly: 'Monthly',
      quarterly: 'Quarterly',
      annual: 'Annual',
    };
    return cycles[cycle] || cycle;
  }

  /**
   * Get subscriptions that need reminders
   */
  private async getSubscriptionsForReminders(): Promise<SubscriptionForReminder[]> {
    try {
      const today = new Date();
      const sevenDaysFromNow = addDays(today, 7);

      // Get active subscriptions with billing dates in the next 7 days
      const { data, error } = await this.supabase
        .from('customer_subscriptions')
        .select(`
          id,
          customer_id,
          plan_id,
          status,
          next_billing_date,
          auto_renew,
          payment_method_id,
          customers (
            id,
            name,
            email,
            phone,
            whatsapp_enabled
          ),
          subscription_plans (
            id,
            name,
            price,
            billing_cycle
          )
        `)
        .eq('status', 'active')
        .eq('auto_renew', true)
        .gte('next_billing_date', format(today, 'yyyy-MM-dd'))
        .lte('next_billing_date', format(sevenDaysFromNow, 'yyyy-MM-dd'))
        .eq('customers.whatsapp_enabled', true);

      if (error) throw error;

      // Transform data
      return (data || []).map((sub: any) => ({
        id: sub.id,
        customer_id: sub.customer_id,
        customer_name: sub.customers?.name || 'Customer',
        customer_email: sub.customers?.email || '',
        customer_phone: sub.customers?.phone || '',
        plan_name: sub.subscription_plans?.name || 'Subscription',
        plan_price: sub.subscription_plans?.price || 0,
        billing_cycle: sub.subscription_plans?.billing_cycle || 'monthly',
        next_billing_date: sub.next_billing_date,
        status: sub.status,
        auto_renew: sub.auto_renew,
        payment_method_id: sub.payment_method_id,
      }));
    } catch (error) {
      console.error('Error fetching subscriptions for reminders:', error);
      return [];
    }
  }

  /**
   * Determine which reminders to send for a subscription
   */
  private determineRemindersToSend(
    subscription: SubscriptionForReminder,
    config: ReminderConfig
  ): SubscriptionReminderType[] {
    const reminders: SubscriptionReminderType[] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    
    const billingDate = new Date(subscription.next_billing_date);
    billingDate.setHours(0, 0, 0, 0);
    
    const daysUntilBilling = differenceInDays(billingDate, today);

    // 7 days before
    if (daysUntilBilling === 7 && config.sevenDaysBefore) {
      reminders.push('seven_days_before');
    }

    // On billing date
    if (daysUntilBilling === 0 && config.onBillingDate) {
      reminders.push('on_billing_date');
    }

    return reminders;
  }

  /**
   * Check if reminder was already sent
   */
  private async isReminderSent(
    subscriptionId: string,
    reminderType: SubscriptionReminderType
  ): Promise<boolean> {
    try {
      const { data, error } = await this.supabase
        .from('subscription_payment_reminders')
        .select('id')
        .eq('subscription_id', subscriptionId)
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
    subscriptionId: string,
    reminderType: SubscriptionReminderType,
    status: 'sent' | 'failed'
  ): Promise<void> {
    try {
      await this.supabase.from('subscription_payment_reminders').insert({
        subscription_id: subscriptionId,
        reminder_type: reminderType,
        status,
        sent_at: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Error logging subscription reminder:', error);
    }
  }

  /**
   * Get reminder configuration
   */
  private async getReminderConfig(): Promise<ReminderConfig> {
    try {
      const { data, error } = await this.supabase
        .from('subscription_config')
        .select('payment_reminders_config')
        .single();

      if (error || !data) {
        // Return default config
        return {
          enabled: true,
          sevenDaysBefore: true,
          onBillingDate: true,
          sendTime: '09:00',
          includePaymentLink: true,
        };
      }

      return data.payment_reminders_config as ReminderConfig;
    } catch (error) {
      // Return default config on error
      return {
        enabled: true,
        sevenDaysBefore: true,
        onBillingDate: true,
        sendTime: '09:00',
        includePaymentLink: true,
      };
    }
  }

  /**
   * Generate payment link for subscription
   */
  private async generatePaymentLink(subscriptionId: string): Promise<string> {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://yourdomain.com';
    return `${baseUrl}/subscriptions/${subscriptionId}/pay`;
  }

  /**
   * Update reminder configuration
   */
  async updateReminderConfig(config: Partial<ReminderConfig>): Promise<boolean> {
    try {
      const { error } = await this.supabase
        .from('subscription_config')
        .upsert({
          id: 1, // Assuming single config row
          payment_reminders_config: config,
          updated_at: new Date().toISOString(),
        });

      return !error;
    } catch (error) {
      console.error('Error updating subscription reminder config:', error);
      return false;
    }
  }

  /**
   * Get reminder statistics
   */
  async getReminderStats(startDate: string, endDate: string): Promise<ReminderStats> {
    try {
      const { data, error } = await this.supabase
        .from('subscription_payment_reminders')
        .select('reminder_type, status')
        .gte('sent_at', startDate)
        .lte('sent_at', endDate);

      if (error) throw error;

      const stats: ReminderStats = {
        total: data?.length || 0,
        sent: data?.filter(r => r.status === 'sent').length || 0,
        failed: data?.filter(r => r.status === 'failed').length || 0,
        byType: {
          seven_days_before: data?.filter(r => r.reminder_type === 'seven_days_before').length || 0,
          on_billing_date: data?.filter(r => r.reminder_type === 'on_billing_date').length || 0,
        },
      };

      return stats;
    } catch (error) {
      console.error('Error getting subscription reminder stats:', error);
      return {
        total: 0,
        sent: 0,
        failed: 0,
        byType: {
          seven_days_before: 0,
          on_billing_date: 0,
        },
      };
    }
  }
}

// Export singleton instance
export const subscriptionPaymentRemindersService = new SubscriptionPaymentRemindersService();
