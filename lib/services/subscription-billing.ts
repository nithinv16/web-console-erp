// @ts-nocheck
/**
 * Subscription Billing Service
 * Handles automatic invoice generation for recurring subscriptions
 * Requirements: 18.1-18.10
 */

import { createClient } from '@/lib/supabase';
import { addDays, addMonths, addYears, differenceInDays, format } from 'date-fns';

export interface SubscriptionPlan {
  id: string;
  company_id: string;
  name: string;
  description?: string;
  billing_cycle: 'monthly' | 'quarterly' | 'annual';
  price: number;
  currency: string;
  trial_days: number;
  features: string[];
  is_active: boolean;
}

export interface CustomerSubscription {
  id: string;
  company_id: string;
  customer_id: string;
  plan_id: string;
  status: 'trial' | 'active' | 'suspended' | 'cancelled' | 'expired';
  start_date: string;
  end_date?: string;
  trial_end_date?: string;
  next_billing_date: string;
  billing_day?: number;
  auto_renew: boolean;
  payment_method_id?: string;
  metadata: Record<string, any>;
}

export interface SubscriptionInvoice {
  id: string;
  company_id: string;
  subscription_id: string;
  invoice_id?: string;
  billing_period_start: string;
  billing_period_end: string;
  amount: number;
  status: 'pending' | 'sent' | 'paid' | 'failed' | 'cancelled';
  due_date: string;
  paid_date?: string;
  payment_attempts: number;
  last_payment_attempt?: string;
  failure_reason?: string;
}

export interface SubscriptionChange {
  id: string;
  subscription_id: string;
  change_type: 'upgrade' | 'downgrade' | 'plan_change' | 'cancellation' | 'reactivation';
  old_plan_id?: string;
  new_plan_id?: string;
  old_price?: number;
  new_price?: number;
  prorated_amount?: number;
  effective_date: string;
  reason?: string;
}

export class SubscriptionBillingService {
  private supabase = createClient();

  /**
   * Generate invoices for all subscriptions due for billing today
   * This should be run daily via cron job
   */
  async generateDueInvoices(): Promise<{
    success: number;
    failed: number;
    errors: Array<{ subscription_id: string; error: string }>;
  }> {
    const today = format(new Date(), 'yyyy-MM-dd');
    
    // Get all subscriptions due for billing today
    const { data: subscriptions, error } = await this.supabase
      .from('customer_subscriptions')
      .select(`
        *,
        plan:subscription_plans(*),
        customer:customers(*)
      `)
      .eq('status', 'active')
      .lte('next_billing_date', today);

    if (error) {
      throw new Error(`Failed to fetch due subscriptions: ${error.message}`);
    }

    const results = {
      success: 0,
      failed: 0,
      errors: [] as Array<{ subscription_id: string; error: string }>
    };

    for (const subscription of subscriptions || []) {
      try {
        await this.generateInvoiceForSubscription(subscription);
        results.success++;
      } catch (error) {
        results.failed++;
        results.errors.push({
          subscription_id: subscription.id,
          error: error instanceof Error ? error.message : 'Unknown error'
        });
      }
    }

    return results;
  }

  /**
   * Generate invoice for a specific subscription
   */
  async generateInvoiceForSubscription(subscription: any): Promise<SubscriptionInvoice> {
    const plan = subscription.plan;
    const customer = subscription.customer;

    // Calculate billing period
    const billingPeriodStart = new Date(subscription.next_billing_date);
    const billingPeriodEnd = this.calculateBillingPeriodEnd(
      billingPeriodStart,
      plan.billing_cycle
    );

    // Calculate next billing date
    const nextBillingDate = this.calculateNextBillingDate(
      billingPeriodEnd,
      plan.billing_cycle,
      subscription.billing_day
    );

    // Create subscription invoice record
    const { data: subscriptionInvoice, error: invoiceError } = await this.supabase
      .from('subscription_invoices')
      .insert({
        company_id: subscription.company_id,
        subscription_id: subscription.id,
        billing_period_start: format(billingPeriodStart, 'yyyy-MM-dd'),
        billing_period_end: format(billingPeriodEnd, 'yyyy-MM-dd'),
        amount: plan.price,
        status: 'pending',
        due_date: format(billingPeriodStart, 'yyyy-MM-dd'),
        payment_attempts: 0
      })
      .select()
      .single();

    if (invoiceError) {
      throw new Error(`Failed to create subscription invoice: ${invoiceError.message}`);
    }

    // Create actual invoice in the main invoices table
    const { data: invoice, error: mainInvoiceError } = await this.supabase
      .from('invoices')
      .insert({
        company_id: subscription.company_id,
        customer_id: subscription.customer_id,
        invoice_number: await this.generateInvoiceNumber(subscription.company_id),
        invoice_date: format(new Date(), 'yyyy-MM-dd'),
        due_date: format(billingPeriodStart, 'yyyy-MM-dd'),
        type: 'B2B',
        status: 'draft',
        subtotal: plan.price,
        total_amount: plan.price,
        notes: `Subscription: ${plan.name} (${format(billingPeriodStart, 'MMM dd, yyyy')} - ${format(billingPeriodEnd, 'MMM dd, yyyy')})`,
        metadata: {
          subscription_id: subscription.id,
          subscription_invoice_id: subscriptionInvoice.id,
          billing_cycle: plan.billing_cycle
        }
      })
      .select()
      .single();

    if (mainInvoiceError) {
      throw new Error(`Failed to create main invoice: ${mainInvoiceError.message}`);
    }

    // Link subscription invoice to main invoice
    await this.supabase
      .from('subscription_invoices')
      .update({ invoice_id: invoice.id, status: 'sent' })
      .eq('id', subscriptionInvoice.id);

    // Update subscription next billing date
    await this.supabase
      .from('customer_subscriptions')
      .update({ next_billing_date: format(nextBillingDate, 'yyyy-MM-dd') })
      .eq('id', subscription.id);

    // Send invoice to customer
    await this.sendInvoiceToCustomer(invoice, customer);

    return subscriptionInvoice;
  }

  /**
   * Calculate billing period end date based on cycle
   */
  private calculateBillingPeriodEnd(startDate: Date, cycle: string): Date {
    switch (cycle) {
      case 'monthly':
        return addMonths(startDate, 1);
      case 'quarterly':
        return addMonths(startDate, 3);
      case 'annual':
        return addYears(startDate, 1);
      default:
        return addMonths(startDate, 1);
    }
  }

  /**
   * Calculate next billing date
   */
  private calculateNextBillingDate(
    currentDate: Date,
    cycle: string,
    billingDay?: number
  ): Date {
    let nextDate: Date;

    switch (cycle) {
      case 'monthly':
        nextDate = addMonths(currentDate, 1);
        break;
      case 'quarterly':
        nextDate = addMonths(currentDate, 3);
        break;
      case 'annual':
        nextDate = addYears(currentDate, 1);
        break;
      default:
        nextDate = addMonths(currentDate, 1);
    }

    // Adjust to specific billing day if provided
    if (billingDay && billingDay >= 1 && billingDay <= 31) {
      nextDate.setDate(Math.min(billingDay, this.getDaysInMonth(nextDate)));
    }

    return nextDate;
  }

  /**
   * Get number of days in a month
   */
  private getDaysInMonth(date: Date): number {
    return new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  }

  /**
   * Generate unique invoice number
   */
  private async generateInvoiceNumber(companyId: string): Promise<string> {
    const { data, error } = await this.supabase
      .from('invoices')
      .select('invoice_number')
      .eq('company_id', companyId)
      .order('created_at', { ascending: false })
      .limit(1);

    if (error || !data || data.length === 0) {
      return `SUB-${format(new Date(), 'yyyyMM')}-0001`;
    }

    const lastNumber = data[0].invoice_number;
    const match = lastNumber.match(/SUB-\d{6}-(\d{4})/);
    
    if (match) {
      const nextNum = parseInt(match[1]) + 1;
      return `SUB-${format(new Date(), 'yyyyMM')}-${nextNum.toString().padStart(4, '0')}`;
    }

    return `SUB-${format(new Date(), 'yyyyMM')}-0001`;
  }

  /**
   * Send invoice to customer via email/WhatsApp
   */
  private async sendInvoiceToCustomer(invoice: any, customer: any): Promise<void> {
    // TODO: Integrate with email service
    // TODO: Integrate with WhatsApp service
    console.log(`Sending invoice ${invoice.invoice_number} to customer ${customer.name}`);
  }

  /**
   * Attempt automatic payment for subscription
   */
  async attemptAutomaticPayment(subscriptionInvoiceId: string): Promise<{
    success: boolean;
    error?: string;
  }> {
    const { data: subscriptionInvoice, error } = await this.supabase
      .from('subscription_invoices')
      .select(`
        *,
        subscription:customer_subscriptions(*)
      `)
      .eq('id', subscriptionInvoiceId)
      .single();

    if (error || !subscriptionInvoice) {
      return { success: false, error: 'Subscription invoice not found' };
    }

    const subscription = subscriptionInvoice.subscription;

    // Check if payment method is available
    if (!subscription.payment_method_id) {
      return { success: false, error: 'No payment method on file' };
    }

    try {
      // TODO: Integrate with payment gateway
      // const paymentResult = await paymentGateway.charge({
      //   amount: subscriptionInvoice.amount,
      //   payment_method: subscription.payment_method_id,
      //   description: `Subscription payment for invoice ${subscriptionInvoice.id}`
      // });

      // Update invoice status
      await this.supabase
        .from('subscription_invoices')
        .update({
          status: 'paid',
          paid_date: format(new Date(), 'yyyy-MM-dd'),
          payment_attempts: subscriptionInvoice.payment_attempts + 1,
          last_payment_attempt: new Date().toISOString()
        })
        .eq('id', subscriptionInvoiceId);

      // Update main invoice
      if (subscriptionInvoice.invoice_id) {
        await this.supabase
          .from('invoices')
          .update({ status: 'paid' })
          .eq('id', subscriptionInvoice.invoice_id);
      }

      return { success: true };
    } catch (error) {
      // Update payment attempt
      await this.supabase
        .from('subscription_invoices')
        .update({
          payment_attempts: subscriptionInvoice.payment_attempts + 1,
          last_payment_attempt: new Date().toISOString(),
          failure_reason: error instanceof Error ? error.message : 'Unknown error'
        })
        .eq('id', subscriptionInvoiceId);

      // Import payment failure handler
      const { subscriptionPaymentFailureHandler } = await import('./subscription-payment-failure-handler');
      
      // Handle payment failure with retry logic
      await subscriptionPaymentFailureHandler.handlePaymentFailure(
        subscriptionInvoiceId,
        error instanceof Error ? error.message : 'Payment failed'
      );

      return {
        success: false,
        error: error instanceof Error ? error.message : 'Payment failed'
      };
    }
  }

  /**
   * Retry failed payments (run daily)
   * @deprecated Use subscriptionPaymentFailureHandler.processScheduledRetries() instead
   */
  async retryFailedPayments(): Promise<{
    success: number;
    failed: number;
  }> {
    // Import payment failure handler
    const { subscriptionPaymentFailureHandler } = await import('./subscription-payment-failure-handler');
    
    // Use the new payment failure handler
    const results = await subscriptionPaymentFailureHandler.processScheduledRetries();
    
    return {
      success: results.successful,
      failed: results.failed
    };
  }

  /**
   * Suspend subscription
   */
  async suspendSubscription(subscriptionId: string, reason: string): Promise<void> {
    await this.supabase
      .from('customer_subscriptions')
      .update({
        status: 'suspended',
        metadata: { suspension_reason: reason, suspended_at: new Date().toISOString() }
      })
      .eq('id', subscriptionId);

    // TODO: Send notification to customer
  }

  /**
   * Calculate prorated amount for plan changes
   */
  calculateProratedAmount(
    oldPrice: number,
    newPrice: number,
    daysRemaining: number,
    totalDays: number
  ): number {
    return ((newPrice - oldPrice) * daysRemaining) / totalDays;
  }

  /**
   * Upgrade/downgrade subscription
   */
  async changeSubscriptionPlan(
    subscriptionId: string,
    newPlanId: string,
    effectiveDate: Date = new Date()
  ): Promise<SubscriptionChange> {
    const { data: subscription, error: subError } = await this.supabase
      .from('customer_subscriptions')
      .select(`
        *,
        plan:subscription_plans(*)
      `)
      .eq('id', subscriptionId)
      .single();

    if (subError || !subscription) {
      throw new Error('Subscription not found');
    }

    const { data: newPlan, error: planError } = await this.supabase
      .from('subscription_plans')
      .select('*')
      .eq('id', newPlanId)
      .single();

    if (planError || !newPlan) {
      throw new Error('New plan not found');
    }

    const oldPlan = subscription.plan;
    const changeType = newPlan.price > oldPlan.price ? 'upgrade' : 'downgrade';

    // Calculate prorated amount
    const nextBillingDate = new Date(subscription.next_billing_date);
    const daysRemaining = differenceInDays(nextBillingDate, effectiveDate);
    const totalDays = differenceInDays(
      nextBillingDate,
      this.calculateBillingPeriodEnd(new Date(subscription.next_billing_date), oldPlan.billing_cycle)
    );

    const proratedAmount = this.calculateProratedAmount(
      oldPlan.price,
      newPlan.price,
      daysRemaining,
      Math.abs(totalDays)
    );

    // Record the change
    const { data: change, error: changeError } = await this.supabase
      .from('subscription_changes')
      .insert({
        subscription_id: subscriptionId,
        change_type: changeType,
        old_plan_id: oldPlan.id,
        new_plan_id: newPlan.id,
        old_price: oldPlan.price,
        new_price: newPlan.price,
        prorated_amount: proratedAmount,
        effective_date: format(effectiveDate, 'yyyy-MM-dd')
      })
      .select()
      .single();

    if (changeError) {
      throw new Error(`Failed to record subscription change: ${changeError.message}`);
    }

    // Update subscription
    await this.supabase
      .from('customer_subscriptions')
      .update({ plan_id: newPlanId })
      .eq('id', subscriptionId);

    // Generate prorated invoice if amount is positive
    if (proratedAmount > 0) {
      await this.generateProratedInvoice(subscription, newPlan, proratedAmount);
    }

    return change;
  }

  /**
   * Generate prorated invoice for plan changes
   */
  private async generateProratedInvoice(
    subscription: any,
    newPlan: any,
    proratedAmount: number
  ): Promise<void> {
    await this.supabase
      .from('invoices')
      .insert({
        company_id: subscription.company_id,
        customer_id: subscription.customer_id,
        invoice_number: await this.generateInvoiceNumber(subscription.company_id),
        invoice_date: format(new Date(), 'yyyy-MM-dd'),
        due_date: format(new Date(), 'yyyy-MM-dd'),
        type: 'B2B',
        status: 'draft',
        subtotal: proratedAmount,
        total_amount: proratedAmount,
        notes: `Prorated charge for plan upgrade to ${newPlan.name}`,
        metadata: {
          subscription_id: subscription.id,
          prorated: true
        }
      });
  }

  /**
   * Calculate subscription metrics (MRR, churn, etc.)
   */
  async calculateMetrics(companyId: string, date: Date = new Date()): Promise<void> {
    const dateStr = format(date, 'yyyy-MM-dd');

    // Get active subscriptions
    const { data: activeSubscriptions } = await this.supabase
      .from('customer_subscriptions')
      .select(`
        *,
        plan:subscription_plans(*)
      `)
      .eq('company_id', companyId)
      .eq('status', 'active');

    // Calculate MRR
    let mrr = 0;
    if (activeSubscriptions) {
      for (const sub of activeSubscriptions) {
        const plan = sub.plan;
        // Normalize to monthly
        if (plan.billing_cycle === 'monthly') {
          mrr += plan.price;
        } else if (plan.billing_cycle === 'quarterly') {
          mrr += plan.price / 3;
        } else if (plan.billing_cycle === 'annual') {
          mrr += plan.price / 12;
        }
      }
    }

    const arr = mrr * 12;

    // Get new subscriptions today
    const { count: newSubscriptions } = await this.supabase
      .from('customer_subscriptions')
      .select('*', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .gte('start_date', dateStr)
      .lt('start_date', format(addDays(date, 1), 'yyyy-MM-dd'));

    // Get cancelled subscriptions today
    const { count: cancelledSubscriptions } = await this.supabase
      .from('customer_subscriptions')
      .select('*', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .eq('status', 'cancelled')
      .gte('updated_at', dateStr)
      .lt('updated_at', format(addDays(date, 1), 'yyyy-MM-dd'));

    // Calculate churn rate
    const totalActive = activeSubscriptions?.length || 0;
    const churnRate = totalActive > 0 ? ((cancelledSubscriptions || 0) / totalActive) * 100 : 0;

    // Save metrics
    await this.supabase
      .from('subscription_metrics')
      .upsert({
        company_id: companyId,
        metric_date: dateStr,
        mrr,
        arr,
        active_subscriptions: totalActive,
        new_subscriptions: newSubscriptions || 0,
        cancelled_subscriptions: cancelledSubscriptions || 0,
        churn_rate: churnRate
      });
  }
}

export const subscriptionBillingService = new SubscriptionBillingService();
