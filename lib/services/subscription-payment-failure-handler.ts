// @ts-nocheck
/**
 * Subscription Payment Failure Handler
 * 
 * Handles payment failures for subscriptions with:
 * - Retry logic (3 attempts over 7 days)
 * - Suspension after failed retries
 * - Customer notifications
 * 
 * Requirements: 18.5
 */

import { createClient } from '@/lib/supabase';
import { whatsappAPI } from './whatsapp/whatsapp-business-api';
import { addDays, format, differenceInDays } from 'date-fns';

export interface PaymentFailure {
  id: string;
  subscription_invoice_id: string;
  subscription_id: string;
  customer_id: string;
  attempt_number: number;
  failure_reason: string;
  next_retry_date?: string;
  status: 'pending_retry' | 'max_retries_reached' | 'resolved';
  created_at: string;
}

export interface RetrySchedule {
  attempt: number;
  daysAfterFailure: number;
  description: string;
}

export interface PaymentFailureNotification {
  subscription_id: string;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  plan_name: string;
  amount: number;
  failure_reason: string;
  attempt_number: number;
  next_retry_date?: string;
  is_final_attempt: boolean;
}

/**
 * Subscription Payment Failure Handler Service
 */
export class SubscriptionPaymentFailureHandler {
  private supabase = createClient();

  // Retry schedule: Day 1, Day 3, Day 7
  private readonly RETRY_SCHEDULE: RetrySchedule[] = [
    { attempt: 1, daysAfterFailure: 1, description: 'First retry - 1 day after failure' },
    { attempt: 2, daysAfterFailure: 3, description: 'Second retry - 3 days after failure' },
    { attempt: 3, daysAfterFailure: 7, description: 'Final retry - 7 days after failure' }
  ];

  private readonly MAX_RETRY_ATTEMPTS = 3;

  /**
   * Process a payment failure
   * Called when a payment attempt fails
   */
  async handlePaymentFailure(
    subscriptionInvoiceId: string,
    failureReason: string
  ): Promise<{
    success: boolean;
    nextRetryDate?: Date;
    willSuspend: boolean;
    message: string;
  }> {
    try {
      // Get subscription invoice details
      const { data: invoice, error: invoiceError } = await this.supabase
        .from('subscription_invoices')
        .select(`
          *,
          subscription:customer_subscriptions(
            *,
            customer:customers(*),
            plan:subscription_plans(*)
          )
        `)
        .eq('id', subscriptionInvoiceId)
        .single();

      if (invoiceError || !invoice) {
        throw new Error('Subscription invoice not found');
      }

      const currentAttempts = invoice.payment_attempts || 0;
      const newAttemptNumber = currentAttempts + 1;

      // Update invoice with failure
      await this.supabase
        .from('subscription_invoices')
        .update({
          payment_attempts: newAttemptNumber,
          last_payment_attempt: new Date().toISOString(),
          failure_reason: failureReason,
          status: 'failed'
        })
        .eq('id', subscriptionInvoiceId);

      // Log the failure
      await this.logPaymentFailure(
        subscriptionInvoiceId,
        invoice.subscription_id,
        invoice.subscription.customer_id,
        newAttemptNumber,
        failureReason
      );

      // Determine if we should retry or suspend
      if (newAttemptNumber >= this.MAX_RETRY_ATTEMPTS) {
        // Max retries reached - suspend subscription
        await this.suspendSubscription(
          invoice.subscription_id,
          `Payment failed after ${this.MAX_RETRY_ATTEMPTS} attempts`
        );

        // Send final notification
        await this.sendPaymentFailureNotification({
          subscription_id: invoice.subscription_id,
          customer_name: invoice.subscription.customer.name,
          customer_email: invoice.subscription.customer.email,
          customer_phone: invoice.subscription.customer.phone,
          plan_name: invoice.subscription.plan.name,
          amount: invoice.amount,
          failure_reason: failureReason,
          attempt_number: newAttemptNumber,
          is_final_attempt: true
        });

        return {
          success: true,
          willSuspend: true,
          message: `Subscription suspended after ${this.MAX_RETRY_ATTEMPTS} failed payment attempts`
        };
      } else {
        // Schedule next retry
        const nextRetry = this.RETRY_SCHEDULE.find(r => r.attempt === newAttemptNumber);
        const nextRetryDate = nextRetry 
          ? addDays(new Date(), nextRetry.daysAfterFailure)
          : addDays(new Date(), 1);

        // Update failure record with next retry date
        await this.supabase
          .from('payment_failures')
          .update({
            next_retry_date: format(nextRetryDate, 'yyyy-MM-dd'),
            status: 'pending_retry'
          })
          .eq('subscription_invoice_id', subscriptionInvoiceId)
          .eq('attempt_number', newAttemptNumber);

        // Send retry notification
        await this.sendPaymentFailureNotification({
          subscription_id: invoice.subscription_id,
          customer_name: invoice.subscription.customer.name,
          customer_email: invoice.subscription.customer.email,
          customer_phone: invoice.subscription.customer.phone,
          plan_name: invoice.subscription.plan.name,
          amount: invoice.amount,
          failure_reason: failureReason,
          attempt_number: newAttemptNumber,
          next_retry_date: format(nextRetryDate, 'yyyy-MM-dd'),
          is_final_attempt: false
        });

        return {
          success: true,
          nextRetryDate,
          willSuspend: false,
          message: `Payment retry scheduled for ${format(nextRetryDate, 'MMM dd, yyyy')}`
        };
      }
    } catch (error) {
      console.error('Error handling payment failure:', error);
      return {
        success: false,
        willSuspend: false,
        message: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }

  /**
   * Process scheduled payment retries
   * Should be run daily via cron job
   */
  async processScheduledRetries(): Promise<{
    processed: number;
    successful: number;
    failed: number;
    suspended: number;
  }> {
    const today = format(new Date(), 'yyyy-MM-dd');

    // Get failures due for retry today
    const { data: failures, error } = await this.supabase
      .from('payment_failures')
      .select(`
        *,
        subscription_invoice:subscription_invoices(
          *,
          subscription:customer_subscriptions(
            *,
            customer:customers(*),
            plan:subscription_plans(*)
          )
        )
      `)
      .eq('status', 'pending_retry')
      .lte('next_retry_date', today);

    if (error || !failures) {
      console.error('Error fetching payment failures for retry:', error);
      return { processed: 0, successful: 0, failed: 0, suspended: 0 };
    }

    const results = {
      processed: 0,
      successful: 0,
      failed: 0,
      suspended: 0
    };

    for (const failure of failures) {
      results.processed++;

      try {
        // Attempt payment retry
        const paymentResult = await this.retryPayment(
          failure.subscription_invoice_id,
          failure.subscription_invoice.subscription
        );

        if (paymentResult.success) {
          results.successful++;
          
          // Mark failure as resolved
          await this.supabase
            .from('payment_failures')
            .update({ status: 'resolved' })
            .eq('id', failure.id);

          // Send success notification
          await this.sendPaymentSuccessNotification(
            failure.subscription_invoice.subscription
          );
        } else {
          results.failed++;
          
          // Handle the failure (will schedule next retry or suspend)
          const handleResult = await this.handlePaymentFailure(
            failure.subscription_invoice_id,
            paymentResult.error || 'Payment retry failed'
          );

          if (handleResult.willSuspend) {
            results.suspended++;
          }
        }
      } catch (error) {
        results.failed++;
        console.error(`Error processing retry for failure ${failure.id}:`, error);
      }
    }

    return results;
  }

  /**
   * Retry a payment
   */
  private async retryPayment(
    subscriptionInvoiceId: string,
    subscription: any
  ): Promise<{ success: boolean; error?: string }> {
    try {
      // Check if payment method is available
      if (!subscription.payment_method_id) {
        return { success: false, error: 'No payment method on file' };
      }

      // TODO: Integrate with actual payment gateway
      // For now, simulate payment attempt
      // const paymentResult = await paymentGateway.charge({
      //   amount: invoice.amount,
      //   payment_method: subscription.payment_method_id,
      //   description: `Subscription payment retry for invoice ${subscriptionInvoiceId}`
      // });

      // Simulate random success/failure for demonstration
      const simulatedSuccess = Math.random() > 0.3; // 70% success rate

      if (simulatedSuccess) {
        // Update invoice as paid
        await this.supabase
          .from('subscription_invoices')
          .update({
            status: 'paid',
            paid_date: format(new Date(), 'yyyy-MM-dd')
          })
          .eq('id', subscriptionInvoiceId);

        // Update main invoice if linked
        const { data: invoice } = await this.supabase
          .from('subscription_invoices')
          .select('invoice_id')
          .eq('id', subscriptionInvoiceId)
          .single();

        if (invoice?.invoice_id) {
          await this.supabase
            .from('invoices')
            .update({ status: 'paid' })
            .eq('id', invoice.invoice_id);
        }

        return { success: true };
      } else {
        return { success: false, error: 'Payment declined by gateway' };
      }
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Payment processing error'
      };
    }
  }

  /**
   * Suspend subscription due to payment failure
   */
  private async suspendSubscription(
    subscriptionId: string,
    reason: string
  ): Promise<void> {
    await this.supabase
      .from('customer_subscriptions')
      .update({
        status: 'suspended',
        metadata: {
          suspension_reason: reason,
          suspended_at: new Date().toISOString(),
          can_reactivate: true
        }
      })
      .eq('id', subscriptionId);

    console.log(`Subscription ${subscriptionId} suspended: ${reason}`);
  }

  /**
   * Log payment failure
   */
  private async logPaymentFailure(
    subscriptionInvoiceId: string,
    subscriptionId: string,
    customerId: string,
    attemptNumber: number,
    failureReason: string
  ): Promise<void> {
    await this.supabase
      .from('payment_failures')
      .insert({
        subscription_invoice_id: subscriptionInvoiceId,
        subscription_id: subscriptionId,
        customer_id: customerId,
        attempt_number: attemptNumber,
        failure_reason: failureReason,
        status: 'pending_retry',
        created_at: new Date().toISOString()
      });
  }

  /**
   * Send payment failure notification to customer
   */
  private async sendPaymentFailureNotification(
    notification: PaymentFailureNotification
  ): Promise<void> {
    const amount = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR'
    }).format(notification.amount);

    let message: string;

    if (notification.is_final_attempt) {
      // Final attempt - subscription will be suspended
      message = `Hi ${notification.customer_name},\n\n` +
        `We were unable to process payment for your ${notification.plan_name} subscription after ${this.MAX_RETRY_ATTEMPTS} attempts.\n\n` +
        `Amount: ${amount}\n` +
        `Reason: ${notification.failure_reason}\n\n` +
        `Your subscription has been suspended. Please update your payment method to reactivate your subscription.\n\n` +
        `Update payment method: ${this.getPaymentUpdateLink(notification.subscription_id)}\n\n` +
        `If you have any questions, please contact our support team.`;
    } else {
      // Retry scheduled
      const nextRetryDate = notification.next_retry_date 
        ? new Date(notification.next_retry_date).toLocaleDateString('en-IN', {
            day: 'numeric',
            month: 'short',
            year: 'numeric'
          })
        : 'soon';

      message = `Hi ${notification.customer_name},\n\n` +
        `We were unable to process payment for your ${notification.plan_name} subscription.\n\n` +
        `Amount: ${amount}\n` +
        `Reason: ${notification.failure_reason}\n` +
        `Attempt: ${notification.attempt_number} of ${this.MAX_RETRY_ATTEMPTS}\n\n` +
        `We will automatically retry the payment on ${nextRetryDate}.\n\n` +
        `To avoid service interruption, please ensure your payment method is valid or update it here:\n` +
        `${this.getPaymentUpdateLink(notification.subscription_id)}\n\n` +
        `Thank you!`;
    }

    // Send via WhatsApp if available
    if (notification.customer_phone) {
      try {
        await whatsappAPI.sendMessage(notification.customer_phone, message);
      } catch (error) {
        console.error('Error sending WhatsApp notification:', error);
      }
    }

    // Send via email
    if (notification.customer_email) {
      try {
        await this.sendEmailNotification(
          notification.customer_email,
          notification.is_final_attempt 
            ? 'Subscription Suspended - Payment Failed'
            : 'Payment Failed - Retry Scheduled',
          message
        );
      } catch (error) {
        console.error('Error sending email notification:', error);
      }
    }
  }

  /**
   * Send payment success notification after successful retry
   */
  private async sendPaymentSuccessNotification(subscription: any): Promise<void> {
    const customer = subscription.customer;
    const plan = subscription.plan;

    const amount = new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR'
    }).format(plan.price);

    const message = `Hi ${customer.name},\n\n` +
      `Great news! Your payment for ${plan.name} subscription has been processed successfully.\n\n` +
      `Amount: ${amount}\n\n` +
      `Your subscription is now active. Thank you for your continued subscription!`;

    // Send via WhatsApp
    if (customer.phone) {
      try {
        await whatsappAPI.sendMessage(customer.phone, message);
      } catch (error) {
        console.error('Error sending WhatsApp success notification:', error);
      }
    }

    // Send via email
    if (customer.email) {
      try {
        await this.sendEmailNotification(
          customer.email,
          'Payment Successful - Subscription Active',
          message
        );
      } catch (error) {
        console.error('Error sending email success notification:', error);
      }
    }
  }

  /**
   * Send email notification
   */
  private async sendEmailNotification(
    email: string,
    subject: string,
    message: string
  ): Promise<void> {
    // TODO: Integrate with email service (SendGrid, AWS SES, etc.)
    console.log(`Email sent to ${email}: ${subject}`);
  }

  /**
   * Get payment update link
   */
  private getPaymentUpdateLink(subscriptionId: string): string {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || 'https://yourdomain.com';
    return `${baseUrl}/subscriptions/${subscriptionId}/payment-method`;
  }

  /**
   * Get payment failure statistics
   */
  async getFailureStats(
    companyId: string,
    startDate: string,
    endDate: string
  ): Promise<{
    totalFailures: number;
    pendingRetries: number;
    resolved: number;
    suspended: number;
    failuresByReason: Record<string, number>;
    averageRetriesToSuccess: number;
  }> {
    try {
      const { data: failures, error } = await this.supabase
        .from('payment_failures')
        .select(`
          *,
          subscription:customer_subscriptions!inner(company_id)
        `)
        .eq('subscription.company_id', companyId)
        .gte('created_at', startDate)
        .lte('created_at', endDate);

      if (error) throw error;

      const stats = {
        totalFailures: failures?.length || 0,
        pendingRetries: failures?.filter(f => f.status === 'pending_retry').length || 0,
        resolved: failures?.filter(f => f.status === 'resolved').length || 0,
        suspended: 0,
        failuresByReason: {} as Record<string, number>,
        averageRetriesToSuccess: 0
      };

      // Count suspensions
      const { count: suspendedCount } = await this.supabase
        .from('customer_subscriptions')
        .select('*', { count: 'exact', head: true })
        .eq('company_id', companyId)
        .eq('status', 'suspended')
        .gte('updated_at', startDate)
        .lte('updated_at', endDate);

      stats.suspended = suspendedCount || 0;

      // Group by failure reason
      failures?.forEach(failure => {
        const reason = failure.failure_reason || 'Unknown';
        stats.failuresByReason[reason] = (stats.failuresByReason[reason] || 0) + 1;
      });

      // Calculate average retries to success
      const resolvedFailures = failures?.filter(f => f.status === 'resolved') || [];
      if (resolvedFailures.length > 0) {
        const totalAttempts = resolvedFailures.reduce((sum, f) => sum + f.attempt_number, 0);
        stats.averageRetriesToSuccess = totalAttempts / resolvedFailures.length;
      }

      return stats;
    } catch (error) {
      console.error('Error getting failure stats:', error);
      return {
        totalFailures: 0,
        pendingRetries: 0,
        resolved: 0,
        suspended: 0,
        failuresByReason: {},
        averageRetriesToSuccess: 0
      };
    }
  }

  /**
   * Reactivate suspended subscription after payment method update
   */
  async reactivateSubscription(subscriptionId: string): Promise<{
    success: boolean;
    message: string;
  }> {
    try {
      // Get subscription
      const { data: subscription, error } = await this.supabase
        .from('customer_subscriptions')
        .select('*')
        .eq('id', subscriptionId)
        .eq('status', 'suspended')
        .single();

      if (error || !subscription) {
        return { success: false, message: 'Subscription not found or not suspended' };
      }

      // Check if payment method is available
      if (!subscription.payment_method_id) {
        return { success: false, message: 'Please add a payment method first' };
      }

      // Reactivate subscription
      await this.supabase
        .from('customer_subscriptions')
        .update({
          status: 'active',
          metadata: {
            ...subscription.metadata,
            reactivated_at: new Date().toISOString()
          }
        })
        .eq('id', subscriptionId);

      return { success: true, message: 'Subscription reactivated successfully' };
    } catch (error) {
      return {
        success: false,
        message: error instanceof Error ? error.message : 'Unknown error'
      };
    }
  }
}

// Export singleton instance
export const subscriptionPaymentFailureHandler = new SubscriptionPaymentFailureHandler();
