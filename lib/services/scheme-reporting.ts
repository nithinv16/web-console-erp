// @ts-nocheck
/**
 * Scheme Performance Reporting Service
 * 
 * Generates reports for scheme performance analysis:
 * - Scheme-wise sales reports
 * - Customer-wise scheme usage
 * - Profitability impact analysis
 * 
 * Requirements: 1.10
 */

import { createClient } from '@/lib/supabase';

const supabase = createClient();

// =====================================================
// TYPES
// =====================================================

export interface SchemePerformanceReport {
  scheme_id: string;
  scheme_code: string;
  scheme_name: string;
  scheme_type: string;
  start_date: string;
  end_date: string;
  is_active: boolean;
  
  // Financial metrics
  total_discount_given: number;
  total_revenue: number;
  total_margin_impact: number;
  average_discount_per_transaction: number;
  
  // Volume metrics
  total_transactions: number;
  total_quantity_sold: number;
  unique_customers: number;
  
  // Budget metrics
  budget_limit?: number;
  budget_used: number;
  budget_utilization_percentage: number;
  budget_remaining?: number;
  
  // ROI metrics
  roi_percentage: number; // (Revenue - Discount) / Discount * 100
  incremental_revenue?: number;
  
  // Time period
  period_start: string;
  period_end: string;
}

export interface CustomerSchemeUsageReport {
  customer_id: string;
  customer_name: string;
  customer_type?: string;
  
  // Scheme usage
  schemes_used: Array<{
    scheme_id: string;
    scheme_code: string;
    scheme_name: string;
    usage_count: number;
    total_discount: number;
    total_revenue: number;
    last_used: string;
  }>;
  
  // Aggregated metrics
  total_schemes_used: number;
  total_discount_received: number;
  total_revenue_generated: number;
  average_discount_per_transaction: number;
  
  // Time period
  period_start: string;
  period_end: string;
}

export interface ProfitabilityImpactReport {
  scheme_id: string;
  scheme_code: string;
  scheme_name: string;
  
  // Revenue analysis
  gross_revenue: number;
  discount_amount: number;
  net_revenue: number;
  
  // Margin analysis
  estimated_cost: number;
  gross_margin: number;
  gross_margin_percentage: number;
  margin_impact: number;
  margin_impact_percentage: number;
  
  // Profitability
  is_profitable: boolean;
  profitability_score: number; // 0-100 scale
  
  // Recommendations
  recommendations: string[];
  
  // Time period
  period_start: string;
  period_end: string;
}

export interface SchemeComparisonReport {
  schemes: Array<{
    scheme_id: string;
    scheme_code: string;
    scheme_name: string;
    total_discount: number;
    total_revenue: number;
    total_transactions: number;
    roi_percentage: number;
    rank: number;
  }>;
  period_start: string;
  period_end: string;
}

export interface SchemeUtilizationTrend {
  scheme_id: string;
  scheme_code: string;
  scheme_name: string;
  trends: Array<{
    date: string;
    transactions: number;
    discount_amount: number;
    revenue: number;
  }>;
  period_start: string;
  period_end: string;
}

// =====================================================
// SCHEME REPORTING SERVICE
// =====================================================

export class SchemeReportingService {
  /**
   * Generate comprehensive scheme performance report
   */
  static async getSchemePerformanceReport(
    companyId: string,
    schemeId: string,
    periodStart: string,
    periodEnd: string
  ): Promise<SchemePerformanceReport> {
    // Get scheme details
    const { data: scheme, error: schemeError } = await supabase
      .from('schemes')
      .select('*')
      .eq('id', schemeId)
      .eq('company_id', companyId)
      .single();

    if (schemeError) throw schemeError;
    if (!scheme) throw new Error('Scheme not found');

    // Get utilization data for the period
    const { data: utilizations, error: utilizationError } = await supabase
      .from('scheme_utilization')
      .select('*')
      .eq('scheme_id', schemeId)
      .eq('company_id', companyId)
      .gte('applied_at', periodStart)
      .lte('applied_at', periodEnd);

    if (utilizationError) throw utilizationError;

    // Calculate metrics
    const totalDiscount = utilizations?.reduce((sum: number, u: any) => sum + (u.discount_amount || 0), 0) || 0;
    const totalRevenue = utilizations?.reduce((sum: number, u: any) => sum + (u.revenue_impact || 0), 0) || 0;
    const totalMarginImpact = utilizations?.reduce((sum: number, u: any) => sum + (u.margin_impact || 0), 0) || 0;
    const totalQuantity = utilizations?.reduce((sum: number, u: any) => sum + (u.quantity_sold || 0), 0) || 0;
    const totalTransactions = utilizations?.length || 0;
    const uniqueCustomers = new Set(utilizations?.map((u: any) => u.customer_id)).size;

    const avgDiscountPerTransaction = totalTransactions > 0 ? totalDiscount / totalTransactions : 0;
    const schemeData = scheme as any;
    const budgetUtilization = schemeData.budget_limit ? (schemeData.budget_used / schemeData.budget_limit) * 100 : 0;
    const budgetRemaining = schemeData.budget_limit ? schemeData.budget_limit - schemeData.budget_used : undefined;
    
    // Calculate ROI: (Net Revenue / Discount) * 100
    const roi = totalDiscount > 0 ? ((totalRevenue - totalDiscount) / totalDiscount) * 100 : 0;

    return {
      scheme_id: schemeData.id,
      scheme_code: schemeData.code,
      scheme_name: schemeData.name,
      scheme_type: schemeData.scheme_type,
      start_date: schemeData.start_date,
      end_date: schemeData.end_date,
      is_active: schemeData.is_active,
      
      total_discount_given: totalDiscount,
      total_revenue: totalRevenue,
      total_margin_impact: totalMarginImpact,
      average_discount_per_transaction: avgDiscountPerTransaction,
      
      total_transactions: totalTransactions,
      total_quantity_sold: totalQuantity,
      unique_customers: uniqueCustomers,
      
      budget_limit: schemeData.budget_limit,
      budget_used: schemeData.budget_used,
      budget_utilization_percentage: budgetUtilization,
      budget_remaining: budgetRemaining,
      
      roi_percentage: roi,
      incremental_revenue: totalRevenue - totalDiscount,
      
      period_start: periodStart,
      period_end: periodEnd,
    };
  }

  /**
   * Generate customer-wise scheme usage report
   */
  static async getCustomerSchemeUsageReport(
    companyId: string,
    customerId: string,
    periodStart: string,
    periodEnd: string
  ): Promise<CustomerSchemeUsageReport> {
    // Get customer details
    const { data: customer, error: customerError } = await supabase
      .from('customers')
      .select('id, name, customer_type')
      .eq('id', customerId)
      .eq('company_id', companyId)
      .single();

    if (customerError) throw customerError;
    if (!customer) throw new Error('Customer not found');
    
    const customerData = customer as any;

    // Get scheme utilization for this customer
    const { data: utilizations, error: utilizationError } = await supabase
      .from('scheme_utilization')
      .select(`
        *,
        schemes:scheme_id (
          id,
          code,
          name
        )
      `)
      .eq('customer_id', customerId)
      .eq('company_id', companyId)
      .gte('applied_at', periodStart)
      .lte('applied_at', periodEnd)
      .order('applied_at', { ascending: false });

    if (utilizationError) throw utilizationError;

    // Group by scheme
    const schemeMap = new Map<string, {
      scheme_id: string;
      scheme_code: string;
      scheme_name: string;
      usage_count: number;
      total_discount: number;
      total_revenue: number;
      last_used: string;
    }>();

    utilizations?.forEach((u: any) => {
      const scheme = u.schemes as any;
      const schemeId = u.scheme_id;
      
      if (!schemeMap.has(schemeId)) {
        schemeMap.set(schemeId, {
          scheme_id: schemeId,
          scheme_code: scheme?.code || '',
          scheme_name: scheme?.name || '',
          usage_count: 0,
          total_discount: 0,
          total_revenue: 0,
          last_used: u.applied_at,
        });
      }
      
      const entry = schemeMap.get(schemeId)!;
      entry.usage_count++;
      entry.total_discount += u.discount_amount || 0;
      entry.total_revenue += u.revenue_impact || 0;
      
      // Update last used if this is more recent
      if (u.applied_at > entry.last_used) {
        entry.last_used = u.applied_at;
      }
    });

    const schemesUsed = Array.from(schemeMap.values());
    const totalDiscount = schemesUsed.reduce((sum: number, s: any) => sum + s.total_discount, 0);
    const totalRevenue = schemesUsed.reduce((sum: number, s: any) => sum + s.total_revenue, 0);
    const totalTransactions = schemesUsed.reduce((sum: number, s: any) => sum + s.usage_count, 0);
    const avgDiscount = totalTransactions > 0 ? totalDiscount / totalTransactions : 0;

    return {
      customer_id: customerData.id,
      customer_name: customerData.name,
      customer_type: customerData.customer_type,
      
      schemes_used: schemesUsed,
      
      total_schemes_used: schemesUsed.length,
      total_discount_received: totalDiscount,
      total_revenue_generated: totalRevenue,
      average_discount_per_transaction: avgDiscount,
      
      period_start: periodStart,
      period_end: periodEnd,
    };
  }

  /**
   * Generate profitability impact analysis
   */
  static async getProfitabilityImpactReport(
    companyId: string,
    schemeId: string,
    periodStart: string,
    periodEnd: string,
    estimatedCostPercentage: number = 70 // Default: 70% of revenue is cost
  ): Promise<ProfitabilityImpactReport> {
    // Get scheme details
    const { data: scheme, error: schemeError } = await supabase
      .from('schemes')
      .select('*')
      .eq('id', schemeId)
      .eq('company_id', companyId)
      .single();

    if (schemeError) throw schemeError;
    if (!scheme) throw new Error('Scheme not found');

    // Get utilization data
    const { data: utilizations, error: utilizationError } = await supabase
      .from('scheme_utilization')
      .select('*')
      .eq('scheme_id', schemeId)
      .eq('company_id', companyId)
      .gte('applied_at', periodStart)
      .lte('applied_at', periodEnd);

    if (utilizationError) throw utilizationError;

    // Calculate financial metrics
    const grossRevenue = utilizations?.reduce((sum: number, u: any) => sum + (u.revenue_impact || 0), 0) || 0;
    const discountAmount = utilizations?.reduce((sum: number, u: any) => sum + (u.discount_amount || 0), 0) || 0;
    const netRevenue = grossRevenue - discountAmount;
    
    // Estimate costs (this should ideally come from actual product costs)
    const estimatedCost = grossRevenue * (estimatedCostPercentage / 100);
    const grossMargin = netRevenue - estimatedCost;
    const grossMarginPercentage = netRevenue > 0 ? (grossMargin / netRevenue) * 100 : 0;
    
    // Calculate margin impact (how much margin was reduced due to discount)
    const marginWithoutDiscount = grossRevenue - estimatedCost;
    const marginImpact = marginWithoutDiscount - grossMargin;
    const marginImpactPercentage = marginWithoutDiscount > 0 
      ? (marginImpact / marginWithoutDiscount) * 100 
      : 0;
    
    // Determine profitability
    const isProfitable = grossMargin > 0;
    const profitabilityScore = Math.max(0, Math.min(100, grossMarginPercentage));
    
    // Generate recommendations
    const recommendations: string[] = [];
    
    if (!isProfitable) {
      recommendations.push('⚠️ Scheme is not profitable. Consider reducing discount or increasing minimum purchase value.');
    }
    
    if (grossMarginPercentage < 10) {
      recommendations.push('⚠️ Low margin percentage. Review discount structure to improve profitability.');
    }
    
    if (marginImpactPercentage > 50) {
      recommendations.push('⚠️ Scheme significantly impacts margins. Consider alternative scheme structures.');
    }
    
    const schemeData3 = scheme as any;
    if (schemeData3.budget_limit && schemeData3.budget_used > schemeData3.budget_limit * 0.9) {
      recommendations.push('⚠️ Budget nearly exhausted. Consider extending budget or ending scheme early.');
    }
    
    if (isProfitable && grossMarginPercentage > 20) {
      recommendations.push('✅ Scheme is performing well with healthy margins.');
    }
    
    const roi = discountAmount > 0 ? ((netRevenue - discountAmount) / discountAmount) * 100 : 0;
    if (roi > 100) {
      recommendations.push('✅ Excellent ROI. Consider extending scheme duration or increasing budget.');
    }

    return {
      scheme_id: schemeData3.id,
      scheme_code: schemeData3.code,
      scheme_name: schemeData3.name,
      
      gross_revenue: grossRevenue,
      discount_amount: discountAmount,
      net_revenue: netRevenue,
      
      estimated_cost: estimatedCost,
      gross_margin: grossMargin,
      gross_margin_percentage: grossMarginPercentage,
      margin_impact: marginImpact,
      margin_impact_percentage: marginImpactPercentage,
      
      is_profitable: isProfitable,
      profitability_score: profitabilityScore,
      
      recommendations,
      
      period_start: periodStart,
      period_end: periodEnd,
    };
  }

  /**
   * Compare performance of multiple schemes
   */
  static async getSchemeComparisonReport(
    companyId: string,
    schemeIds: string[],
    periodStart: string,
    periodEnd: string
  ): Promise<SchemeComparisonReport> {
    const schemeReports = await Promise.all(
      schemeIds.map(schemeId =>
        this.getSchemePerformanceReport(companyId, schemeId, periodStart, periodEnd)
      )
    );

    // Sort by ROI
    const sortedSchemes = schemeReports
      .map((report, index) => ({
        scheme_id: report.scheme_id,
        scheme_code: report.scheme_code,
        scheme_name: report.scheme_name,
        total_discount: report.total_discount_given,
        total_revenue: report.total_revenue,
        total_transactions: report.total_transactions,
        roi_percentage: report.roi_percentage,
        rank: 0, // Will be set after sorting
      }))
      .sort((a, b) => b.roi_percentage - a.roi_percentage)
      .map((scheme, index) => ({
        ...scheme,
        rank: index + 1,
      }));

    return {
      schemes: sortedSchemes,
      period_start: periodStart,
      period_end: periodEnd,
    };
  }

  /**
   * Get scheme utilization trends over time
   */
  static async getSchemeUtilizationTrend(
    companyId: string,
    schemeId: string,
    periodStart: string,
    periodEnd: string,
    groupBy: 'day' | 'week' | 'month' = 'day'
  ): Promise<SchemeUtilizationTrend> {
    // Get scheme details
    const { data: scheme, error: schemeError } = await supabase
      .from('schemes')
      .select('id, code, name')
      .eq('id', schemeId)
      .eq('company_id', companyId)
      .single();

    if (schemeError) throw schemeError;
    if (!scheme) throw new Error('Scheme not found');

    // Get utilization data
    const { data: utilizations, error: utilizationError } = await supabase
      .from('scheme_utilization')
      .select('applied_at, discount_amount, revenue_impact')
      .eq('scheme_id', schemeId)
      .eq('company_id', companyId)
      .gte('applied_at', periodStart)
      .lte('applied_at', periodEnd)
      .order('applied_at');

    if (utilizationError) throw utilizationError;

    // Group data by time period
    const trendMap = new Map<string, {
      transactions: number;
      discount_amount: number;
      revenue: number;
    }>();

    utilizations?.forEach((u: any) => {
      const date = new Date(u.applied_at);
      let key: string;
      
      switch (groupBy) {
        case 'week':
          // Get start of week (Monday)
          const weekStart = new Date(date);
          weekStart.setDate(date.getDate() - date.getDay() + 1);
          key = weekStart.toISOString().split('T')[0];
          break;
        case 'month':
          key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-01`;
          break;
        default: // day
          key = date.toISOString().split('T')[0];
      }
      
      if (!trendMap.has(key)) {
        trendMap.set(key, {
          transactions: 0,
          discount_amount: 0,
          revenue: 0,
        });
      }
      
      const entry = trendMap.get(key)!;
      entry.transactions++;
      entry.discount_amount += u.discount_amount || 0;
      entry.revenue += u.revenue_impact || 0;
    });

    // Convert to array and sort by date
    const trends = Array.from(trendMap.entries())
      .map(([date, data]) => ({
        date,
        ...data,
      }))
      .sort((a, b) => a.date.localeCompare(b.date));

    const schemeData4 = scheme as any;
    return {
      scheme_id: schemeData4.id,
      scheme_code: schemeData4.code,
      scheme_name: schemeData4.name,
      trends,
      period_start: periodStart,
      period_end: periodEnd,
    };
  }

  /**
   * Get all schemes performance summary for a company
   */
  static async getAllSchemesPerformanceSummary(
    companyId: string,
    periodStart: string,
    periodEnd: string
  ): Promise<SchemePerformanceReport[]> {
    // Get all schemes for the company
    const { data: schemes, error: schemesError } = await supabase
      .from('schemes')
      .select('id')
      .eq('company_id', companyId);

    if (schemesError) throw schemesError;
    if (!schemes || schemes.length === 0) return [];

    // Get performance reports for all schemes
    const reports = await Promise.all(
      schemes.map((scheme: any) =>
        this.getSchemePerformanceReport(companyId, scheme.id, periodStart, periodEnd)
      )
    );

    // Sort by total revenue (descending)
    return reports.sort((a, b) => b.total_revenue - a.total_revenue);
  }

  /**
   * Get top performing schemes
   */
  static async getTopPerformingSchemes(
    companyId: string,
    periodStart: string,
    periodEnd: string,
    limit: number = 10,
    sortBy: 'revenue' | 'roi' | 'transactions' = 'revenue'
  ): Promise<SchemePerformanceReport[]> {
    const allReports = await this.getAllSchemesPerformanceSummary(
      companyId,
      periodStart,
      periodEnd
    );

    // Sort based on criteria
    const sorted = allReports.sort((a: any, b: any) => {
      switch (sortBy) {
        case 'roi':
          return b.roi_percentage - a.roi_percentage;
        case 'transactions':
          return b.total_transactions - a.total_transactions;
        default: // revenue
          return b.total_revenue - a.total_revenue;
      }
    });

    return sorted.slice(0, limit);
  }

  /**
   * Get schemes requiring attention (low performance, budget issues, etc.)
   */
  static async getSchemesRequiringAttention(
    companyId: string,
    periodStart: string,
    periodEnd: string
  ): Promise<Array<SchemePerformanceReport & { attention_reasons: string[] }>> {
    const allReports = await this.getAllSchemesPerformanceSummary(
      companyId,
      periodStart,
      periodEnd
    );

    const schemesWithIssues = allReports
      .map(report => {
        const reasons: string[] = [];
        
        // Check for negative ROI
        if (report.roi_percentage < 0) {
          reasons.push('Negative ROI - scheme is losing money');
        }
        
        // Check for low usage
        if (report.total_transactions < 5) {
          reasons.push('Low usage - consider promoting or discontinuing');
        }
        
        // Check budget utilization
        if (report.budget_limit && report.budget_utilization_percentage > 90) {
          reasons.push('Budget nearly exhausted - consider increasing or ending scheme');
        }
        
        // Check if scheme is expiring soon (within 7 days)
        const daysUntilExpiry = Math.ceil(
          (new Date(report.end_date).getTime() - new Date().getTime()) / (1000 * 60 * 60 * 24)
        );
        if (report.is_active && daysUntilExpiry <= 7 && daysUntilExpiry > 0) {
          reasons.push(`Expiring in ${daysUntilExpiry} days`);
        }
        
        // Check for low average discount (might indicate scheme not attractive)
        if (report.average_discount_per_transaction < 10) {
          reasons.push('Low average discount - scheme may not be attractive to customers');
        }
        
        return {
          ...report,
          attention_reasons: reasons,
        };
      })
      .filter(report => report.attention_reasons.length > 0);

    return schemesWithIssues;
  }
}

export default SchemeReportingService