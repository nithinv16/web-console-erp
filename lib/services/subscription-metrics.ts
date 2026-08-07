// @ts-nocheck
/**
 * Subscription Metrics Service
 * Tracks MRR, churn rate, customer lifetime value, and other subscription KPIs
 * Requirements: 18.6
 */

import { createClient } from '@/lib/supabase';
import { addDays, addMonths, differenceInDays, format, startOfMonth, endOfMonth, subMonths } from 'date-fns';

export interface SubscriptionMetrics {
  metric_date: string;
  mrr: number; // Monthly Recurring Revenue
  arr: number; // Annual Recurring Revenue
  active_subscriptions: number;
  new_subscriptions: number;
  cancelled_subscriptions: number;
  churn_rate: number;
  avg_customer_lifetime_value: number;
  growth_rate?: number;
  retention_rate?: number;
}

export interface CustomerLifetimeValue {
  customer_id: string;
  customer_name: string;
  total_revenue: number;
  subscription_months: number;
  avg_monthly_revenue: number;
  lifetime_value: number;
  churn_probability: number;
}

export interface ChurnAnalysis {
  period: string;
  total_customers_start: number;
  new_customers: number;
  churned_customers: number;
  total_customers_end: number;
  churn_rate: number;
  retention_rate: number;
  revenue_churn: number;
}

export interface MRRBreakdown {
  date: string;
  new_mrr: number;
  expansion_mrr: number;
  contraction_mrr: number;
  churned_mrr: number;
  net_new_mrr: number;
  total_mrr: number;
}

export class SubscriptionMetricsService {
  private supabase = createClient();

  /**
   * Calculate and store daily subscription metrics
   */
  async calculateDailyMetrics(companyId: string, date: Date = new Date()): Promise<SubscriptionMetrics> {
    const dateStr = format(date, 'yyyy-MM-dd');
    const startOfDay = format(date, 'yyyy-MM-dd 00:00:00');
    const endOfDay = format(date, 'yyyy-MM-dd 23:59:59');

    // Get active subscriptions at end of day
    const { data: activeSubscriptions } = await this.supabase
      .from('customer_subscriptions')
      .select(`
        *,
        plan:subscription_plans(*)
      `)
      .eq('company_id', companyId)
      .eq('status', 'active')
      .lte('start_date', dateStr);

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
      .gte('updated_at', startOfDay)
      .lte('updated_at', endOfDay);

    // Calculate churn rate
    const totalActive = activeSubscriptions?.length || 0;
    const churnRate = totalActive > 0 ? ((cancelledSubscriptions || 0) / totalActive) * 100 : 0;

    // Calculate average customer lifetime value
    const avgCLV = await this.calculateAverageLifetimeValue(companyId, date);

    // Get previous day metrics for growth rate
    const previousDate = format(addDays(date, -1), 'yyyy-MM-dd');
    const { data: previousMetrics } = await this.supabase
      .from('subscription_metrics')
      .select('mrr')
      .eq('company_id', companyId)
      .eq('metric_date', previousDate)
      .single();

    const growthRate = previousMetrics?.mrr 
      ? ((mrr - previousMetrics.mrr) / previousMetrics.mrr) * 100 
      : 0;

    const metrics: SubscriptionMetrics = {
      metric_date: dateStr,
      mrr,
      arr,
      active_subscriptions: totalActive,
      new_subscriptions: newSubscriptions || 0,
      cancelled_subscriptions: cancelledSubscriptions || 0,
      churn_rate: churnRate,
      avg_customer_lifetime_value: avgCLV,
      growth_rate: growthRate,
      retention_rate: 100 - churnRate
    };

    // Save metrics
    await this.supabase
      .from('subscription_metrics')
      .upsert({
        company_id: companyId,
        ...metrics
      }, {
        onConflict: 'company_id,metric_date'
      });

    return metrics;
  }

  /**
   * Get subscription metrics for a date range
   */
  async getMetrics(
    companyId: string,
    startDate: Date,
    endDate: Date
  ): Promise<SubscriptionMetrics[]> {
    const { data, error } = await this.supabase
      .from('subscription_metrics')
      .select('*')
      .eq('company_id', companyId)
      .gte('metric_date', format(startDate, 'yyyy-MM-dd'))
      .lte('metric_date', format(endDate, 'yyyy-MM-dd'))
      .order('metric_date', { ascending: true });

    if (error) {
      throw new Error(`Failed to fetch metrics: ${error.message}`);
    }

    return data || [];
  }

  /**
   * Calculate customer lifetime value for all customers
   */
  async calculateCustomerLifetimeValues(
    companyId: string,
    date: Date = new Date()
  ): Promise<CustomerLifetimeValue[]> {
    const { data: subscriptions } = await this.supabase
      .from('customer_subscriptions')
      .select(`
        customer_id,
        start_date,
        end_date,
        status,
        customer:customers(name),
        plan:subscription_plans(price, billing_cycle)
      `)
      .eq('company_id', companyId);

    if (!subscriptions) {
      return [];
    }

    const customerMap = new Map<string, {
      customer_id: string;
      customer_name: string;
      total_revenue: number;
      subscription_months: number;
      is_active: boolean;
    }>();

    for (const sub of subscriptions) {
      const customerId = sub.customer_id;
      const existing = customerMap.get(customerId) || {
        customer_id: customerId,
        customer_name: sub.customer?.name || 'Unknown',
        total_revenue: 0,
        subscription_months: 0,
        is_active: false
      };

      // Calculate subscription duration in months
      const startDate = new Date(sub.start_date);
      const endDate = sub.end_date ? new Date(sub.end_date) : date;
      const months = Math.max(1, Math.ceil(differenceInDays(endDate, startDate) / 30));

      // Calculate total revenue
      const plan = sub.plan;
      let monthlyRevenue = 0;
      if (plan.billing_cycle === 'monthly') {
        monthlyRevenue = plan.price;
      } else if (plan.billing_cycle === 'quarterly') {
        monthlyRevenue = plan.price / 3;
      } else if (plan.billing_cycle === 'annual') {
        monthlyRevenue = plan.price / 12;
      }

      existing.total_revenue += monthlyRevenue * months;
      existing.subscription_months += months;
      existing.is_active = existing.is_active || sub.status === 'active';

      customerMap.set(customerId, existing);
    }

    // Calculate CLV and churn probability
    const results: CustomerLifetimeValue[] = [];
    for (const [_, customer] of customerMap) {
      const avgMonthlyRevenue = customer.total_revenue / customer.subscription_months;
      
      // Simple churn probability model (can be enhanced with ML)
      const churnProbability = customer.is_active ? 0.1 : 1.0;
      
      // CLV = Average Monthly Revenue * Average Customer Lifespan / Churn Rate
      const avgLifespanMonths = customer.is_active ? 24 : customer.subscription_months;
      const lifetimeValue = avgMonthlyRevenue * avgLifespanMonths;

      results.push({
        customer_id: customer.customer_id,
        customer_name: customer.customer_name,
        total_revenue: customer.total_revenue,
        subscription_months: customer.subscription_months,
        avg_monthly_revenue: avgMonthlyRevenue,
        lifetime_value: lifetimeValue,
        churn_probability: churnProbability
      });
    }

    return results.sort((a, b) => b.lifetime_value - a.lifetime_value);
  }

  /**
   * Calculate average customer lifetime value
   */
  private async calculateAverageLifetimeValue(
    companyId: string,
    date: Date
  ): Promise<number> {
    const clvs = await this.calculateCustomerLifetimeValues(companyId, date);
    if (clvs.length === 0) return 0;
    
    const totalCLV = clvs.reduce((sum, clv) => sum + clv.lifetime_value, 0);
    return totalCLV / clvs.length;
  }

  /**
   * Analyze churn for a specific period
   */
  async analyzeChurn(
    companyId: string,
    startDate: Date,
    endDate: Date
  ): Promise<ChurnAnalysis> {
    const startDateStr = format(startDate, 'yyyy-MM-dd');
    const endDateStr = format(endDate, 'yyyy-MM-dd');

    // Get customers at start of period
    const { count: customersStart } = await this.supabase
      .from('customer_subscriptions')
      .select('customer_id', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .eq('status', 'active')
      .lte('start_date', startDateStr);

    // Get new customers during period
    const { count: newCustomers } = await this.supabase
      .from('customer_subscriptions')
      .select('customer_id', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .gte('start_date', startDateStr)
      .lte('start_date', endDateStr);

    // Get churned customers during period
    const { data: churnedSubs } = await this.supabase
      .from('customer_subscriptions')
      .select('customer_id, plan:subscription_plans(price, billing_cycle)')
      .eq('company_id', companyId)
      .eq('status', 'cancelled')
      .gte('updated_at', startDateStr)
      .lte('updated_at', endDateStr);

    const churnedCustomers = churnedSubs?.length || 0;

    // Calculate revenue churn
    let revenueChurn = 0;
    if (churnedSubs) {
      for (const sub of churnedSubs) {
        const plan = sub.plan;
        if (plan.billing_cycle === 'monthly') {
          revenueChurn += plan.price;
        } else if (plan.billing_cycle === 'quarterly') {
          revenueChurn += plan.price / 3;
        } else if (plan.billing_cycle === 'annual') {
          revenueChurn += plan.price / 12;
        }
      }
    }

    const totalCustomersEnd = (customersStart || 0) + (newCustomers || 0) - churnedCustomers;
    const churnRate = customersStart ? (churnedCustomers / (customersStart || 1)) * 100 : 0;
    const retentionRate = 100 - churnRate;

    return {
      period: `${format(startDate, 'MMM dd, yyyy')} - ${format(endDate, 'MMM dd, yyyy')}`,
      total_customers_start: customersStart || 0,
      new_customers: newCustomers || 0,
      churned_customers: churnedCustomers,
      total_customers_end: totalCustomersEnd,
      churn_rate: churnRate,
      retention_rate: retentionRate,
      revenue_churn: revenueChurn
    };
  }

  /**
   * Calculate MRR breakdown (new, expansion, contraction, churned)
   */
  async calculateMRRBreakdown(
    companyId: string,
    month: Date
  ): Promise<MRRBreakdown> {
    const monthStart = startOfMonth(month);
    const monthEnd = endOfMonth(month);
    const previousMonth = subMonths(month, 1);
    const previousMonthStart = startOfMonth(previousMonth);
    const previousMonthEnd = endOfMonth(previousMonth);

    // Get previous month MRR
    const { data: previousMetrics } = await this.supabase
      .from('subscription_metrics')
      .select('mrr')
      .eq('company_id', companyId)
      .eq('metric_date', format(previousMonthEnd, 'yyyy-MM-dd'))
      .single();

    const previousMRR = previousMetrics?.mrr || 0;

    // Get new subscriptions this month
    const { data: newSubs } = await this.supabase
      .from('customer_subscriptions')
      .select('plan:subscription_plans(price, billing_cycle)')
      .eq('company_id', companyId)
      .gte('start_date', format(monthStart, 'yyyy-MM-dd'))
      .lte('start_date', format(monthEnd, 'yyyy-MM-dd'));

    let newMRR = 0;
    if (newSubs) {
      for (const sub of newSubs) {
        const plan = sub.plan;
        if (plan.billing_cycle === 'monthly') {
          newMRR += plan.price;
        } else if (plan.billing_cycle === 'quarterly') {
          newMRR += plan.price / 3;
        } else if (plan.billing_cycle === 'annual') {
          newMRR += plan.price / 12;
        }
      }
    }

    // Get upgrades (expansion MRR)
    const { data: upgrades } = await this.supabase
      .from('subscription_changes')
      .select('old_price, new_price')
      .eq('change_type', 'upgrade')
      .gte('effective_date', format(monthStart, 'yyyy-MM-dd'))
      .lte('effective_date', format(monthEnd, 'yyyy-MM-dd'));

    let expansionMRR = 0;
    if (upgrades) {
      for (const upgrade of upgrades) {
        expansionMRR += (upgrade.new_price - upgrade.old_price);
      }
    }

    // Get downgrades (contraction MRR)
    const { data: downgrades } = await this.supabase
      .from('subscription_changes')
      .select('old_price, new_price')
      .eq('change_type', 'downgrade')
      .gte('effective_date', format(monthStart, 'yyyy-MM-dd'))
      .lte('effective_date', format(monthEnd, 'yyyy-MM-dd'));

    let contractionMRR = 0;
    if (downgrades) {
      for (const downgrade of downgrades) {
        contractionMRR += (downgrade.old_price - downgrade.new_price);
      }
    }

    // Get churned subscriptions
    const { data: churnedSubs } = await this.supabase
      .from('customer_subscriptions')
      .select('plan:subscription_plans(price, billing_cycle)')
      .eq('company_id', companyId)
      .eq('status', 'cancelled')
      .gte('updated_at', format(monthStart, 'yyyy-MM-dd'))
      .lte('updated_at', format(monthEnd, 'yyyy-MM-dd'));

    let churnedMRR = 0;
    if (churnedSubs) {
      for (const sub of churnedSubs) {
        const plan = sub.plan;
        if (plan.billing_cycle === 'monthly') {
          churnedMRR += plan.price;
        } else if (plan.billing_cycle === 'quarterly') {
          churnedMRR += plan.price / 3;
        } else if (plan.billing_cycle === 'annual') {
          churnedMRR += plan.price / 12;
        }
      }
    }

    const netNewMRR = newMRR + expansionMRR - contractionMRR - churnedMRR;
    const totalMRR = previousMRR + netNewMRR;

    return {
      date: format(month, 'MMM yyyy'),
      new_mrr: newMRR,
      expansion_mrr: expansionMRR,
      contraction_mrr: contractionMRR,
      churned_mrr: churnedMRR,
      net_new_mrr: netNewMRR,
      total_mrr: totalMRR
    };
  }

  /**
   * Get MRR trend over time
   */
  async getMRRTrend(
    companyId: string,
    months: number = 12
  ): Promise<{ date: string; mrr: number; arr: number }[]> {
    const endDate = new Date();
    const startDate = subMonths(endDate, months);

    const { data, error } = await this.supabase
      .from('subscription_metrics')
      .select('metric_date, mrr, arr')
      .eq('company_id', companyId)
      .gte('metric_date', format(startDate, 'yyyy-MM-dd'))
      .lte('metric_date', format(endDate, 'yyyy-MM-dd'))
      .order('metric_date', { ascending: true });

    if (error) {
      throw new Error(`Failed to fetch MRR trend: ${error.message}`);
    }

    return (data || []).map(d => ({
      date: d.metric_date,
      mrr: d.mrr,
      arr: d.arr
    }));
  }

  /**
   * Get subscription cohort analysis
   */
  async getCohortAnalysis(
    companyId: string,
    cohortMonth: Date
  ): Promise<{
    cohort_month: string;
    initial_customers: number;
    retention_by_month: { month: number; retained: number; retention_rate: number }[];
  }> {
    const cohortStart = startOfMonth(cohortMonth);
    const cohortEnd = endOfMonth(cohortMonth);

    // Get customers who started in this cohort
    const { data: cohortCustomers } = await this.supabase
      .from('customer_subscriptions')
      .select('customer_id, start_date')
      .eq('company_id', companyId)
      .gte('start_date', format(cohortStart, 'yyyy-MM-dd'))
      .lte('start_date', format(cohortEnd, 'yyyy-MM-dd'));

    const initialCustomers = cohortCustomers?.length || 0;
    const customerIds = cohortCustomers?.map(c => c.customer_id) || [];

    // Track retention for next 12 months
    const retentionByMonth: { month: number; retained: number; retention_rate: number }[] = [];
    
    for (let month = 1; month <= 12; month++) {
      const checkDate = addMonths(cohortStart, month);
      const checkDateStr = format(checkDate, 'yyyy-MM-dd');

      // Count how many are still active
      const { count: retained } = await this.supabase
        .from('customer_subscriptions')
        .select('customer_id', { count: 'exact', head: true })
        .eq('company_id', companyId)
        .in('customer_id', customerIds)
        .eq('status', 'active')
        .lte('start_date', checkDateStr);

      const retentionRate = initialCustomers > 0 ? ((retained || 0) / initialCustomers) * 100 : 0;

      retentionByMonth.push({
        month,
        retained: retained || 0,
        retention_rate: retentionRate
      });
    }

    return {
      cohort_month: format(cohortMonth, 'MMM yyyy'),
      initial_customers: initialCustomers,
      retention_by_month: retentionByMonth
    };
  }
}

export const subscriptionMetricsService = new SubscriptionMetricsService();
