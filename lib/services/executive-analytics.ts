// @ts-nocheck
/**
 * Executive Analytics Service
 * 
 * Provides high-level KPIs and analytics for executive dashboard including:
 * - Revenue and profit trends
 * - Cash flow visualization
 * - Comparative period analysis
 * - Drill-down capabilities
 * 
 * Requirements: 11.1, 11.5
 */

import { SupabaseClient } from '@supabase/supabase-js'
import { BaseService } from './base'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { Database } from '@/types/database'

type SalesOrderRow = Database['public']['Tables']['sales_orders']['Row']

export interface ExecutiveKPIs {
  revenue: {
    current: number
    previous: number
    change_percentage: number
  }
  profit: {
    current: number
    previous: number
    change_percentage: number
  }
  cash_flow: {
    current: number
    previous: number
    change_percentage: number
  }
  orders: {
    current: number
    previous: number
    change_percentage: number
  }
  customers: {
    active: number
    new: number
    change_percentage: number
  }
  inventory_value: {
    current: number
    previous: number
    change_percentage: number
  }
}

export interface RevenueTrend {
  period: string
  revenue: number
  cost: number
  profit: number
  profit_margin: number
}

export interface CashFlowData {
  period: string
  operating: number
  investing: number
  financing: number
  net_cash_flow: number
}

export interface TopPerformer {
  id: string
  name: string
  type: 'product' | 'customer' | 'category'
  revenue: number
  profit: number
  growth: number
}

export interface DepartmentPerformance {
  department: string
  revenue: number
  expenses: number
  profit: number
  profit_margin: number
}

/**
 * Service for executive-level analytics and reporting
 */
export class ExecutiveAnalyticsService extends BaseService<SalesOrderRow> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'sales_orders')
  }

  /**
   * Get executive KPIs with period comparison
   * Requirement 11.1: Display key performance indicators (KPIs) relevant to user role
   */
  async getExecutiveKPIs(
    companyId: string,
    currentStart: string,
    currentEnd: string,
    previousStart: string,
    previousEnd: string
  ): Promise<ExecutiveKPIs> {
    try {
      // Get revenue for both periods
      const currentRevenue = await this.getRevenue(companyId, currentStart, currentEnd)
      const previousRevenue = await this.getRevenue(companyId, previousStart, previousEnd)

      // Get profit for both periods
      const currentProfit = await this.getProfit(companyId, currentStart, currentEnd)
      const previousProfit = await this.getProfit(companyId, previousStart, previousEnd)

      // Get cash flow for both periods
      const currentCashFlow = await this.getCashFlow(companyId, currentStart, currentEnd)
      const previousCashFlow = await this.getCashFlow(companyId, previousStart, previousEnd)

      // Get order counts
      const currentOrders = await this.getOrderCount(companyId, currentStart, currentEnd)
      const previousOrders = await this.getOrderCount(companyId, previousStart, previousEnd)

      // Get customer metrics
      const currentCustomers = await this.getActiveCustomers(companyId, currentEnd)
      const newCustomers = await this.getNewCustomers(companyId, currentStart, currentEnd)
      const previousCustomers = await this.getActiveCustomers(companyId, previousEnd)

      // Get inventory value
      const currentInventory = await this.getInventoryValue(companyId)
      const previousInventory = await this.getInventoryValue(companyId) // Simplified

      return {
        revenue: {
          current: currentRevenue,
          previous: previousRevenue,
          change_percentage: this.calculateChangePercentage(currentRevenue, previousRevenue),
        },
        profit: {
          current: currentProfit,
          previous: previousProfit,
          change_percentage: this.calculateChangePercentage(currentProfit, previousProfit),
        },
        cash_flow: {
          current: currentCashFlow,
          previous: previousCashFlow,
          change_percentage: this.calculateChangePercentage(currentCashFlow, previousCashFlow),
        },
        orders: {
          current: currentOrders,
          previous: previousOrders,
          change_percentage: this.calculateChangePercentage(currentOrders, previousOrders),
        },
        customers: {
          active: currentCustomers,
          new: newCustomers,
          change_percentage: this.calculateChangePercentage(currentCustomers, previousCustomers),
        },
        inventory_value: {
          current: currentInventory,
          previous: previousInventory,
          change_percentage: this.calculateChangePercentage(currentInventory, previousInventory),
        },
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching executive KPIs',
        { originalError: error }
      )
    }
  }

  /**
   * Get revenue and profit trends over time
   * Requirement 11.5: Add revenue and profit trends
   */
  async getRevenueTrends(
    companyId: string,
    startDate: string,
    endDate: string,
    granularity: 'day' | 'week' | 'month' = 'month'
  ): Promise<RevenueTrend[]> {
    try {
      // Get sales orders
      const { data: orders, error: ordersError } = await this.supabase
        .from('sales_orders')
        .select('order_date, total_amount, status')
        .eq('company_id', companyId)
        .gte('order_date', startDate)
        .lte('order_date', endDate)
        .in('status', ['confirmed', 'shipped', 'delivered'])

      if (ordersError) throw ordersError

      // Get purchase orders (costs)
      const { data: purchases, error: purchasesError } = await this.supabase
        .from('purchase_orders')
        .select('order_date, total_amount, status')
        .eq('company_id', companyId)
        .gte('order_date', startDate)
        .lte('order_date', endDate)
        .in('status', ['received', 'partial'])

      if (purchasesError) throw purchasesError

      // Group by period
      const trendMap = new Map<string, { revenue: number; cost: number }>()

      for (const order of orders || []) {
        const period = this.getPeriodKey(order.order_date, granularity)
        const current = trendMap.get(period) || { revenue: 0, cost: 0 }
        current.revenue += order.total_amount || 0
        trendMap.set(period, current)
      }

      for (const purchase of purchases || []) {
        const period = this.getPeriodKey(purchase.order_date, granularity)
        const current = trendMap.get(period) || { revenue: 0, cost: 0 }
        current.cost += purchase.total_amount || 0
        trendMap.set(period, current)
      }

      // Convert to array and calculate profit
      const trends: RevenueTrend[] = []
      for (const [period, data] of Array.from(trendMap.entries()).sort()) {
        const profit = data.revenue - data.cost
        const profitMargin = data.revenue > 0 ? (profit / data.revenue) * 100 : 0

        trends.push({
          period,
          revenue: Math.round(data.revenue),
          cost: Math.round(data.cost),
          profit: Math.round(profit),
          profit_margin: Math.round(profitMargin * 10) / 10,
        })
      }

      return trends
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching revenue trends',
        { originalError: error }
      )
    }
  }

  /**
   * Get cash flow visualization data
   * Requirement 11.5: Create cash flow visualization
   */
  async getCashFlowTrends(
    companyId: string,
    startDate: string,
    endDate: string,
    granularity: 'month' | 'quarter' = 'month'
  ): Promise<CashFlowData[]> {
    try {
      // Get cash accounts
      const { data: cashAccounts } = await this.supabase
        .from('chart_of_accounts')
        .select('id')
        .eq('company_id', companyId)
        .eq('account_type', 'asset')
        .ilike('account_name', '%cash%')

      if (!cashAccounts || cashAccounts.length === 0) {
        return []
      }

      const cashAccountIds = cashAccounts.map(acc => acc.id)

      // Get journal entries
      const { data: entries } = await this.supabase
        .from('journal_entry_lines')
        .select(`
          debit_amount,
          credit_amount,
          journal_entry:journal_entries!inner(entry_date, reference_type)
        `)
        .in('account_id', cashAccountIds)
        .gte('journal_entry.entry_date', startDate)
        .lte('journal_entry.entry_date', endDate)
        .eq('journal_entry.status', 'posted')

      // Group by period and category
      const cashFlowMap = new Map<string, {
        operating: number
        investing: number
        financing: number
      }>()

      for (const entry of entries || []) {
        const period = this.getPeriodKey((entry.journal_entry as any).entry_date, granularity)
        const current = cashFlowMap.get(period) || { operating: 0, investing: 0, financing: 0 }
        
        const amount = (entry.debit_amount || 0) - (entry.credit_amount || 0)
        const refType = (entry.journal_entry as any).reference_type

        // Categorize cash flow
        if (['sales_order', 'purchase_order', 'payment', 'receipt'].includes(refType)) {
          current.operating += amount
        } else if (['asset_purchase', 'asset_sale'].includes(refType)) {
          current.investing += amount
        } else if (['loan', 'equity'].includes(refType)) {
          current.financing += amount
        }

        cashFlowMap.set(period, current)
      }

      // Convert to array
      const cashFlows: CashFlowData[] = []
      for (const [period, data] of Array.from(cashFlowMap.entries()).sort()) {
        cashFlows.push({
          period,
          operating: Math.round(data.operating),
          investing: Math.round(data.investing),
          financing: Math.round(data.financing),
          net_cash_flow: Math.round(data.operating + data.investing + data.financing),
        })
      }

      return cashFlows
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching cash flow trends',
        { originalError: error }
      )
    }
  }

  /**
   * Get top performing products, customers, and categories
   * Requirement 11.5: Add drill-down capabilities
   */
  async getTopPerformers(
    companyId: string,
    startDate: string,
    endDate: string,
    type: 'product' | 'customer' | 'category',
    limit: number = 10
  ): Promise<TopPerformer[]> {
    try {
      if (type === 'product') {
        return await this.getTopProducts(companyId, startDate, endDate, limit)
      } else if (type === 'customer') {
        return await this.getTopCustomers(companyId, startDate, endDate, limit)
      } else {
        return await this.getTopCategories(companyId, startDate, endDate, limit)
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching top performers',
        { originalError: error }
      )
    }
  }

  /**
   * Get department performance metrics
   * Requirement 11.5: Implement comparative period analysis
   */
  async getDepartmentPerformance(
    companyId: string,
    startDate: string,
    endDate: string
  ): Promise<DepartmentPerformance[]> {
    try {
      // Get departments
      const { data: departments } = await this.supabase
        .from('departments')
        .select('id, name')
        .eq('company_id', companyId)

      if (!departments) return []

      const performance: DepartmentPerformance[] = []

      for (const dept of departments) {
        // Get revenue (sales by department sales reps)
        const { data: sales } = await this.supabase
          .from('sales_orders')
          .select(`
            total_amount,
            customers!inner(sales_rep_id),
            profiles!inner(department_id)
          `)
          .eq('company_id', companyId)
          .eq('profiles.department_id', dept.id)
          .gte('order_date', startDate)
          .lte('order_date', endDate)
          .in('status', ['confirmed', 'shipped', 'delivered'])

        const revenue = (sales || []).reduce((sum, s) => sum + (s.total_amount || 0), 0)

        // Get expenses (simplified - would need expense tracking)
        const expenses = revenue * 0.7 // Placeholder

        const profit = revenue - expenses
        const profitMargin = revenue > 0 ? (profit / revenue) * 100 : 0

        performance.push({
          department: dept.name,
          revenue: Math.round(revenue),
          expenses: Math.round(expenses),
          profit: Math.round(profit),
          profit_margin: Math.round(profitMargin * 10) / 10,
        })
      }

      return performance.sort((a, b) => b.revenue - a.revenue)
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching department performance',
        { originalError: error }
      )
    }
  }

  // Private helper methods

  private async getRevenue(companyId: string, startDate: string, endDate: string): Promise<number> {
    const { data } = await this.supabase
      .from('sales_orders')
      .select('total_amount')
      .eq('company_id', companyId)
      .gte('order_date', startDate)
      .lte('order_date', endDate)
      .in('status', ['confirmed', 'shipped', 'delivered'])

    return (data || []).reduce((sum, order) => sum + (order.total_amount || 0), 0)
  }

  private async getProfit(companyId: string, startDate: string, endDate: string): Promise<number> {
    const revenue = await this.getRevenue(companyId, startDate, endDate)
    
    const { data: purchases } = await this.supabase
      .from('purchase_orders')
      .select('total_amount')
      .eq('company_id', companyId)
      .gte('order_date', startDate)
      .lte('order_date', endDate)
      .in('status', ['received', 'partial'])

    const costs = (purchases || []).reduce((sum, po) => sum + (po.total_amount || 0), 0)
    
    return revenue - costs
  }

  private async getCashFlow(companyId: string, startDate: string, endDate: string): Promise<number> {
    // Simplified cash flow calculation
    const { data: payments } = await this.supabase
      .from('payments')
      .select('amount, payment_type')
      .eq('company_id', companyId)
      .gte('payment_date', startDate)
      .lte('payment_date', endDate)

    return (payments || []).reduce((sum, p) => {
      return sum + (p.payment_type === 'receipt' ? p.amount : -p.amount)
    }, 0)
  }

  private async getOrderCount(companyId: string, startDate: string, endDate: string): Promise<number> {
    const { count } = await this.supabase
      .from('sales_orders')
      .select('*', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .gte('order_date', startDate)
      .lte('order_date', endDate)

    return count || 0
  }

  private async getActiveCustomers(companyId: string, asOfDate: string): Promise<number> {
    const { count } = await this.supabase
      .from('customers')
      .select('*', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .eq('status', 'active')
      .lte('created_at', asOfDate)

    return count || 0
  }

  private async getNewCustomers(companyId: string, startDate: string, endDate: string): Promise<number> {
    const { count } = await this.supabase
      .from('customers')
      .select('*', { count: 'exact', head: true })
      .eq('company_id', companyId)
      .gte('created_at', startDate)
      .lte('created_at', endDate)

    return count || 0
  }

  private async getInventoryValue(companyId: string): Promise<number> {
    const { data } = await this.supabase
      .from('current_inventory')
      .select('quantity, average_cost')
      .eq('company_id', companyId)

    return (data || []).reduce((sum, inv) => sum + (inv.quantity * inv.average_cost), 0)
  }

  private async getTopProducts(
    companyId: string,
    startDate: string,
    endDate: string,
    limit: number
  ): Promise<TopPerformer[]> {
    const { data } = await this.supabase
      .from('sales_order_items')
      .select(`
        product_id,
        quantity,
        total_amount,
        sales_order:sales_orders!inner(company_id, order_date, status),
        product:erp_products(name)
      `)
      .eq('sales_order.company_id', companyId)
      .gte('sales_order.order_date', startDate)
      .lte('sales_order.order_date', endDate)
      .in('sales_order.status', ['confirmed', 'shipped', 'delivered'])

    const productMap = new Map<string, { name: string; revenue: number; quantity: number }>()

    for (const item of data || []) {
      const current = productMap.get(item.product_id) || {
        name: (item.product as any)?.name || 'Unknown',
        revenue: 0,
        quantity: 0,
      }
      current.revenue += item.total_amount || 0
      current.quantity += item.quantity
      productMap.set(item.product_id, current)
    }

    return Array.from(productMap.entries())
      .map(([id, data]) => ({
        id,
        name: data.name,
        type: 'product' as const,
        revenue: Math.round(data.revenue),
        profit: Math.round(data.revenue * 0.3), // Simplified
        growth: 0, // Would need historical comparison
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, limit)
  }

  private async getTopCustomers(
    companyId: string,
    startDate: string,
    endDate: string,
    limit: number
  ): Promise<TopPerformer[]> {
    const { data } = await this.supabase
      .from('sales_orders')
      .select(`
        customer_id,
        total_amount,
        customers(name)
      `)
      .eq('company_id', companyId)
      .gte('order_date', startDate)
      .lte('order_date', endDate)
      .in('status', ['confirmed', 'shipped', 'delivered'])

    const customerMap = new Map<string, { name: string; revenue: number }>()

    for (const order of data || []) {
      const current = customerMap.get(order.customer_id) || {
        name: (order.customers as any)?.name || 'Unknown',
        revenue: 0,
      }
      current.revenue += order.total_amount || 0
      customerMap.set(order.customer_id, current)
    }

    return Array.from(customerMap.entries())
      .map(([id, data]) => ({
        id,
        name: data.name,
        type: 'customer' as const,
        revenue: Math.round(data.revenue),
        profit: Math.round(data.revenue * 0.3), // Simplified
        growth: 0,
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, limit)
  }

  private async getTopCategories(
    companyId: string,
    startDate: string,
    endDate: string,
    limit: number
  ): Promise<TopPerformer[]> {
    const { data } = await this.supabase
      .from('sales_order_items')
      .select(`
        product_id,
        total_amount,
        sales_order:sales_orders!inner(company_id, order_date, status),
        product:erp_products!inner(category_id, product_categories(name))
      `)
      .eq('sales_order.company_id', companyId)
      .gte('sales_order.order_date', startDate)
      .lte('sales_order.order_date', endDate)
      .in('sales_order.status', ['confirmed', 'shipped', 'delivered'])

    const categoryMap = new Map<string, { name: string; revenue: number }>()

    for (const item of data || []) {
      const categoryId = (item.product as any)?.category_id
      if (!categoryId) continue

      const current = categoryMap.get(categoryId) || {
        name: (item.product as any)?.product_categories?.name || 'Unknown',
        revenue: 0,
      }
      current.revenue += item.total_amount || 0
      categoryMap.set(categoryId, current)
    }

    return Array.from(categoryMap.entries())
      .map(([id, data]) => ({
        id,
        name: data.name,
        type: 'category' as const,
        revenue: Math.round(data.revenue),
        profit: Math.round(data.revenue * 0.3), // Simplified
        growth: 0,
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, limit)
  }

  private calculateChangePercentage(current: number, previous: number): number {
    if (previous === 0) return current > 0 ? 100 : 0
    return Math.round(((current - previous) / previous) * 1000) / 10
  }

  private getPeriodKey(date: string, granularity: 'day' | 'week' | 'month' | 'quarter'): string {
    const d = new Date(date)
    
    if (granularity === 'day') {
      return date.split('T')[0]
    } else if (granularity === 'week') {
      const weekStart = new Date(d)
      weekStart.setDate(d.getDate() - d.getDay())
      return weekStart.toISOString().split('T')[0]
    } else if (granularity === 'month') {
      return date.substring(0, 7) // YYYY-MM
    } else {
      const quarter = Math.floor(d.getMonth() / 3) + 1
      return `${d.getFullYear()}-Q${quarter}`
    }
  }
}
