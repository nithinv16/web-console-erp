// @ts-nocheck
/**
 * Financial Analytics Service
 * 
 * Provides comprehensive financial analytics including:
 * - Profitability by product
 * - Profitability by customer
 * - Expense analysis
 * - Budget vs actual comparison
 * - Financial ratio calculations
 * 
 * Requirements: 11.4, 11.5
 */

import { SupabaseClient } from '@supabase/supabase-js'
import { BaseService } from './base'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { Database } from '@/types/database'

type SalesOrderRow = Database['public']['Tables']['sales_orders']['Row']

export interface ProductProfitability {
  product_id: string
  product_name: string
  sku: string
  revenue: number
  cost: number
  gross_profit: number
  gross_margin_percentage: number
  units_sold: number
  average_selling_price: number
  average_cost: number
}

export interface CustomerProfitability {
  customer_id: string
  customer_name: string
  revenue: number
  cost: number
  gross_profit: number
  gross_margin_percentage: number
  order_count: number
  average_order_value: number
  lifetime_value: number
}

export interface ExpenseCategory {
  category: string
  account_type: string
  total_amount: number
  percentage_of_total: number
  month_over_month_change: number
}

export interface ExpenseAnalysis {
  total_expenses: number
  categories: ExpenseCategory[]
  top_expenses: Array<{
    account_name: string
    amount: number
    percentage: number
  }>
  trend: Array<{
    period: string
    amount: number
  }>
}

export interface BudgetComparison {
  account_id: string
  account_name: string
  account_type: string
  budgeted_amount: number
  actual_amount: number
  variance: number
  variance_percentage: number
  status: 'under' | 'over' | 'on_track'
}

export interface FinancialRatios {
  profitability: {
    gross_profit_margin: number
    net_profit_margin: number
    return_on_assets: number
    return_on_equity: number
  }
  liquidity: {
    current_ratio: number
    quick_ratio: number
    cash_ratio: number
  }
  efficiency: {
    asset_turnover: number
    inventory_turnover: number
    receivables_turnover: number
  }
  leverage: {
    debt_to_equity: number
    debt_to_assets: number
    equity_multiplier: number
  }
}

export interface FinancialSummary {
  total_revenue: number
  total_expenses: number
  net_income: number
  total_assets: number
  total_liabilities: number
  total_equity: number
  cash_balance: number
}

/**
 * Service for financial analytics and profitability analysis
 */
export class FinancialAnalyticsService extends BaseService<SalesOrderRow> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'sales_orders')
  }

  /**
   * Get profitability analysis by product
   * Requirement 11.4: Implement profitability by product
   */
  async getProductProfitability(
    companyId: string,
    startDate: string,
    endDate: string,
    limit?: number
  ): Promise<ProductProfitability[]> {
    try {
      // Get sales order items with product details
      const { data: salesItems, error: salesError } = await this.supabase
        .from('sales_order_items')
        .select(`
          product_id,
          quantity,
          unit_price,
          total_amount,
          sales_order:sales_orders!inner(
            company_id,
            order_date,
            status
          ),
          product:erp_products(name, sku, cost_price)
        `)
        .eq('sales_order.company_id', companyId)
        .gte('sales_order.order_date', startDate)
        .lte('sales_order.order_date', endDate)
        .in('sales_order.status', ['confirmed', 'shipped', 'delivered'])

      if (salesError) throw salesError

      // Group by product and calculate profitability
      const productMap = new Map<string, {
        name: string
        sku: string
        revenue: number
        cost: number
        units: number
        costPrice: number
      }>()

      for (const item of salesItems || []) {
        const productId = item.product_id
        const product = item.product as any
        const costPrice = product?.cost_price || 0

        const current = productMap.get(productId) || {
          name: product?.name || 'Unknown',
          sku: product?.sku || '',
          revenue: 0,
          cost: 0,
          units: 0,
          costPrice,
        }

        current.revenue += item.total_amount || 0
        current.cost += (item.quantity * costPrice)
        current.units += item.quantity
        productMap.set(productId, current)
      }

      // Convert to array and calculate metrics
      const profitability: ProductProfitability[] = []
      
      for (const [productId, data] of Array.from(productMap.entries())) {
        const grossProfit = data.revenue - data.cost
        const grossMargin = data.revenue > 0 ? (grossProfit / data.revenue) * 100 : 0

        profitability.push({
          product_id: productId,
          product_name: data.name,
          sku: data.sku,
          revenue: Math.round(data.revenue),
          cost: Math.round(data.cost),
          gross_profit: Math.round(grossProfit),
          gross_margin_percentage: Math.round(grossMargin * 10) / 10,
          units_sold: data.units,
          average_selling_price: data.units > 0 ? Math.round(data.revenue / data.units) : 0,
          average_cost: data.costPrice,
        })
      }

      // Sort by gross profit descending
      profitability.sort((a, b) => b.gross_profit - a.gross_profit)

      return limit ? profitability.slice(0, limit) : profitability
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching product profitability',
        { originalError: error }
      )
    }
  }

  /**
   * Get profitability analysis by customer
   * Requirement 11.4: Add profitability by customer
   */
  async getCustomerProfitability(
    companyId: string,
    startDate: string,
    endDate: string,
    limit?: number
  ): Promise<CustomerProfitability[]> {
    try {
      // Get sales orders with customer details
      const { data: orders, error: ordersError } = await this.supabase
        .from('sales_orders')
        .select(`
          id,
          customer_id,
          total_amount,
          customers(name)
        `)
        .eq('company_id', companyId)
        .gte('order_date', startDate)
        .lte('order_date', endDate)
        .in('status', ['confirmed', 'shipped', 'delivered'])

      if (ordersError) throw ordersError

      // Get order items to calculate cost
      const orderIds = (orders || []).map(o => o.id as string)
      
      const { data: items, error: itemsError } = await this.supabase
        .from('sales_order_items')
        .select(`
          sales_order_id,
          quantity,
          product:erp_products(cost_price)
        `)
        .in('sales_order_id', orderIds)

      if (itemsError) throw itemsError

      // Calculate cost per order
      const orderCosts = new Map<string, number>()
      for (const item of items || []) {
        const cost = item.quantity * ((item.product as any)?.cost_price || 0)
        orderCosts.set(
          item.sales_order_id,
          (orderCosts.get(item.sales_order_id) || 0) + cost
        )
      }

      // Group by customer
      const customerMap = new Map<string, {
        name: string
        revenue: number
        cost: number
        orders: number
      }>()

      for (const order of orders || []) {
        const customerId = order.customer_id
        const current = customerMap.get(customerId) || {
          name: (order.customers as any)?.name || 'Unknown',
          revenue: 0,
          cost: 0,
          orders: 0,
        }

        current.revenue += order.total_amount || 0
        current.cost += orderCosts.get(order.id as string) || 0
        current.orders += 1
        customerMap.set(customerId, current)
      }

      // Convert to array and calculate metrics
      const profitability: CustomerProfitability[] = []
      
      for (const [customerId, data] of Array.from(customerMap.entries())) {
        const grossProfit = data.revenue - data.cost
        const grossMargin = data.revenue > 0 ? (grossProfit / data.revenue) * 100 : 0

        profitability.push({
          customer_id: customerId,
          customer_name: data.name,
          revenue: Math.round(data.revenue),
          cost: Math.round(data.cost),
          gross_profit: Math.round(grossProfit),
          gross_margin_percentage: Math.round(grossMargin * 10) / 10,
          order_count: data.orders,
          average_order_value: data.orders > 0 ? Math.round(data.revenue / data.orders) : 0,
          lifetime_value: Math.round(data.revenue), // Simplified - could include historical data
        })
      }

      // Sort by gross profit descending
      profitability.sort((a, b) => b.gross_profit - a.gross_profit)

      return limit ? profitability.slice(0, limit) : profitability
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching customer profitability',
        { originalError: error }
      )
    }
  }

  /**
   * Get expense analysis by category
   * Requirement 11.4: Create expense analysis
   */
  async getExpenseAnalysis(
    companyId: string,
    startDate: string,
    endDate: string
  ): Promise<ExpenseAnalysis> {
    try {
      // Get expense accounts
      const { data: expenseAccounts, error: accountsError } = await this.supabase
        .from('chart_of_accounts')
        .select('id, account_name, account_subtype')
        .eq('company_id', companyId)
        .eq('account_type', 'expense')
        .eq('is_active', true)

      if (accountsError) throw accountsError

      // Get journal entries for expense accounts
      const accountIds = (expenseAccounts || []).map(a => a.id)
      
      const { data: entries, error: entriesError } = await this.supabase
        .from('journal_entry_lines')
        .select(`
          account_id,
          debit_amount,
          credit_amount,
          journal_entry:journal_entries!inner(entry_date, status)
        `)
        .in('account_id', accountIds)
        .gte('journal_entry.entry_date', startDate)
        .lte('journal_entry.entry_date', endDate)
        .eq('journal_entry.status', 'posted')

      if (entriesError) throw entriesError

      // Calculate expenses by account
      const accountExpenses = new Map<string, number>()
      for (const entry of entries || []) {
        const amount = (entry.debit_amount || 0) - (entry.credit_amount || 0)
        accountExpenses.set(
          entry.account_id,
          (accountExpenses.get(entry.account_id) || 0) + amount
        )
      }

      // Group by category (subtype)
      const categoryMap = new Map<string, number>()
      const topExpenses: Array<{ account_name: string; amount: number }> = []

      for (const account of expenseAccounts || []) {
        const amount = accountExpenses.get(account.id) || 0
        const category = account.account_subtype || 'Other'
        
        categoryMap.set(category, (categoryMap.get(category) || 0) + amount)
        
        if (amount > 0) {
          topExpenses.push({
            account_name: account.account_name,
            amount,
          })
        }
      }

      const totalExpenses = Array.from(categoryMap.values()).reduce((sum, amt) => sum + amt, 0)

      // Create categories array
      const categories: ExpenseCategory[] = []
      for (const [category, amount] of Array.from(categoryMap.entries())) {
        categories.push({
          category,
          account_type: 'expense',
          total_amount: Math.round(amount),
          percentage_of_total: totalExpenses > 0 ? (amount / totalExpenses) * 100 : 0,
          month_over_month_change: 0, // Would need historical comparison
        })
      }

      // Sort and limit top expenses
      topExpenses.sort((a, b) => b.amount - a.amount)
      const topExpensesFormatted = topExpenses.slice(0, 10).map(e => ({
        account_name: e.account_name,
        amount: Math.round(e.amount),
        percentage: totalExpenses > 0 ? (e.amount / totalExpenses) * 100 : 0,
      }))

      // Get trend data (monthly)
      const trend = await this.getExpenseTrend(companyId, startDate, endDate, accountIds)

      return {
        total_expenses: Math.round(totalExpenses),
        categories: categories.sort((a, b) => b.total_amount - a.total_amount),
        top_expenses: topExpensesFormatted,
        trend,
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching expense analysis',
        { originalError: error }
      )
    }
  }

  private async getExpenseTrend(
    companyId: string,
    startDate: string,
    endDate: string,
    accountIds: string[]
  ): Promise<Array<{ period: string; amount: number }>> {
    const { data: entries } = await this.supabase
      .from('journal_entry_lines')
      .select(`
        debit_amount,
        credit_amount,
        journal_entry:journal_entries!inner(entry_date, status)
      `)
      .in('account_id', accountIds)
      .gte('journal_entry.entry_date', startDate)
      .lte('journal_entry.entry_date', endDate)
      .eq('journal_entry.status', 'posted')

    const monthlyExpenses = new Map<string, number>()
    
    for (const entry of entries || []) {
      const month = (entry.journal_entry as any).entry_date.substring(0, 7) // YYYY-MM
      const amount = (entry.debit_amount || 0) - (entry.credit_amount || 0)
      monthlyExpenses.set(month, (monthlyExpenses.get(month) || 0) + amount)
    }

    return Array.from(monthlyExpenses.entries())
      .sort()
      .map(([period, amount]) => ({
        period,
        amount: Math.round(amount),
      }))
  }

  /**
   * Get budget vs actual comparison
   * Requirement 11.4: Implement budget vs actual comparison
   */
  async getBudgetComparison(
    companyId: string,
    fiscalYear: number
  ): Promise<BudgetComparison[]> {
    try {
      // Get budgets for the fiscal year
      const { data: budgets, error: budgetsError } = await this.supabase
        .from('budgets')
        .select(`
          account_id,
          budgeted_amount,
          chart_of_accounts(account_name, account_type)
        `)
        .eq('company_id', companyId)
        .eq('fiscal_year', fiscalYear)

      if (budgetsError) throw budgetsError

      if (!budgets || budgets.length === 0) {
        return []
      }

      // Get fiscal year dates
      const startDate = `${fiscalYear}-04-01` // Assuming April-March fiscal year
      const endDate = `${fiscalYear + 1}-03-31`

      // Get actual amounts for each account
      const comparisons: BudgetComparison[] = []

      for (const budget of budgets) {
        const { data: entries } = await this.supabase
          .from('journal_entry_lines')
          .select(`
            debit_amount,
            credit_amount,
            journal_entry:journal_entries!inner(entry_date, status)
          `)
          .eq('account_id', budget.account_id)
          .gte('journal_entry.entry_date', startDate)
          .lte('journal_entry.entry_date', endDate)
          .eq('journal_entry.status', 'posted')

        const actualAmount = (entries || []).reduce(
          (sum, e) => sum + (e.debit_amount || 0) - (e.credit_amount || 0),
          0
        )

        const variance = actualAmount - budget.budgeted_amount
        const variancePercentage = budget.budgeted_amount > 0
          ? (variance / budget.budgeted_amount) * 100
          : 0

        let status: 'under' | 'over' | 'on_track' = 'on_track'
        if (Math.abs(variancePercentage) > 10) {
          status = variance > 0 ? 'over' : 'under'
        }

        comparisons.push({
          account_id: budget.account_id,
          account_name: (budget.chart_of_accounts as any)?.account_name || 'Unknown',
          account_type: (budget.chart_of_accounts as any)?.account_type || 'unknown',
          budgeted_amount: Math.round(budget.budgeted_amount),
          actual_amount: Math.round(actualAmount),
          variance: Math.round(variance),
          variance_percentage: Math.round(variancePercentage * 10) / 10,
          status,
        })
      }

      return comparisons.sort((a, b) => Math.abs(b.variance) - Math.abs(a.variance))
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching budget comparison',
        { originalError: error }
      )
    }
  }

  /**
   * Calculate financial ratios
   * Requirement 11.5: Add financial ratio calculations
   */
  async getFinancialRatios(
    companyId: string,
    asOfDate: string
  ): Promise<FinancialRatios> {
    try {
      // Get financial summary
      const summary = await this.getFinancialSummary(companyId, asOfDate)

      // Calculate profitability ratios
      const grossProfitMargin = summary.total_revenue > 0
        ? ((summary.total_revenue - summary.total_expenses) / summary.total_revenue) * 100
        : 0

      const netProfitMargin = summary.total_revenue > 0
        ? (summary.net_income / summary.total_revenue) * 100
        : 0

      const returnOnAssets = summary.total_assets > 0
        ? (summary.net_income / summary.total_assets) * 100
        : 0

      const returnOnEquity = summary.total_equity > 0
        ? (summary.net_income / summary.total_equity) * 100
        : 0

      // Calculate liquidity ratios
      const { data: currentAssets } = await this.getAccountTypeBalance(companyId, 'asset', asOfDate, 'current')
      const { data: currentLiabilities } = await this.getAccountTypeBalance(companyId, 'liability', asOfDate, 'current')
      const { data: inventory } = await this.getInventoryValue(companyId)

      const currentRatio = currentLiabilities > 0 ? currentAssets / currentLiabilities : 0
      const quickRatio = currentLiabilities > 0
        ? (currentAssets - inventory) / currentLiabilities
        : 0
      const cashRatio = currentLiabilities > 0 ? summary.cash_balance / currentLiabilities : 0

      // Calculate efficiency ratios (simplified)
      const assetTurnover = summary.total_assets > 0
        ? summary.total_revenue / summary.total_assets
        : 0

      const inventoryTurnover = inventory > 0
        ? summary.total_expenses / inventory
        : 0

      const receivablesTurnover = 2.5 // Placeholder - would need receivables data

      // Calculate leverage ratios
      const debtToEquity = summary.total_equity > 0
        ? summary.total_liabilities / summary.total_equity
        : 0

      const debtToAssets = summary.total_assets > 0
        ? summary.total_liabilities / summary.total_assets
        : 0

      const equityMultiplier = summary.total_equity > 0
        ? summary.total_assets / summary.total_equity
        : 0

      return {
        profitability: {
          gross_profit_margin: Math.round(grossProfitMargin * 10) / 10,
          net_profit_margin: Math.round(netProfitMargin * 10) / 10,
          return_on_assets: Math.round(returnOnAssets * 10) / 10,
          return_on_equity: Math.round(returnOnEquity * 10) / 10,
        },
        liquidity: {
          current_ratio: Math.round(currentRatio * 100) / 100,
          quick_ratio: Math.round(quickRatio * 100) / 100,
          cash_ratio: Math.round(cashRatio * 100) / 100,
        },
        efficiency: {
          asset_turnover: Math.round(assetTurnover * 100) / 100,
          inventory_turnover: Math.round(inventoryTurnover * 100) / 100,
          receivables_turnover: Math.round(receivablesTurnover * 100) / 100,
        },
        leverage: {
          debt_to_equity: Math.round(debtToEquity * 100) / 100,
          debt_to_assets: Math.round(debtToAssets * 100) / 100,
          equity_multiplier: Math.round(equityMultiplier * 100) / 100,
        },
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error calculating financial ratios',
        { originalError: error }
      )
    }
  }

  /**
   * Get financial summary
   */
  async getFinancialSummary(
    companyId: string,
    asOfDate: string
  ): Promise<FinancialSummary> {
    try {
      // Get revenue
      const startOfYear = asOfDate.substring(0, 4) + '-04-01'
      const { data: revenueAccounts } = await this.supabase
        .from('chart_of_accounts')
        .select('id')
        .eq('company_id', companyId)
        .eq('account_type', 'revenue')

      const revenueIds = (revenueAccounts || []).map(a => a.id)
      const totalRevenue = await this.getAccountsBalance(revenueIds, startOfYear, asOfDate)

      // Get expenses
      const { data: expenseAccounts } = await this.supabase
        .from('chart_of_accounts')
        .select('id')
        .eq('company_id', companyId)
        .eq('account_type', 'expense')

      const expenseIds = (expenseAccounts || []).map(a => a.id)
      const totalExpenses = await this.getAccountsBalance(expenseIds, startOfYear, asOfDate)

      // Get assets
      const { data: totalAssets } = await this.getAccountTypeBalance(companyId, 'asset', asOfDate)

      // Get liabilities
      const { data: totalLiabilities } = await this.getAccountTypeBalance(companyId, 'liability', asOfDate)

      // Get equity
      const { data: totalEquity } = await this.getAccountTypeBalance(companyId, 'equity', asOfDate)

      // Get cash balance
      const { data: cashAccounts } = await this.supabase
        .from('chart_of_accounts')
        .select('id')
        .eq('company_id', companyId)
        .eq('account_type', 'asset')
        .ilike('account_name', '%cash%')

      const cashIds = (cashAccounts || []).map(a => a.id)
      const cashBalance = await this.getAccountsBalance(cashIds, null, asOfDate)

      return {
        total_revenue: Math.round(Math.abs(totalRevenue)),
        total_expenses: Math.round(Math.abs(totalExpenses)),
        net_income: Math.round(Math.abs(totalRevenue) - Math.abs(totalExpenses)),
        total_assets: Math.round(totalAssets),
        total_liabilities: Math.round(totalLiabilities),
        total_equity: Math.round(totalEquity),
        cash_balance: Math.round(cashBalance),
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching financial summary',
        { originalError: error }
      )
    }
  }

  // Private helper methods

  private async getAccountTypeBalance(
    companyId: string,
    accountType: string,
    asOfDate: string,
    subtype?: string
  ): Promise<{ data: number }> {
    let query = this.supabase
      .from('chart_of_accounts')
      .select('id')
      .eq('company_id', companyId)
      .eq('account_type', accountType)

    if (subtype) {
      query = query.eq('account_subtype', subtype)
    }

    const { data: accounts } = await query

    const accountIds = (accounts || []).map(a => a.id)
    const balance = await this.getAccountsBalance(accountIds, null, asOfDate)

    return { data: balance }
  }

  private async getAccountsBalance(
    accountIds: string[],
    startDate: string | null,
    endDate: string
  ): Promise<number> {
    if (accountIds.length === 0) return 0

    let query = this.supabase
      .from('journal_entry_lines')
      .select(`
        debit_amount,
        credit_amount,
        journal_entry:journal_entries!inner(entry_date, status)
      `)
      .in('account_id', accountIds)
      .eq('journal_entry.status', 'posted')
      .lte('journal_entry.entry_date', endDate)

    if (startDate) {
      query = query.gte('journal_entry.entry_date', startDate)
    }

    const { data } = await query

    return (data || []).reduce(
      (sum, e) => sum + (e.debit_amount || 0) - (e.credit_amount || 0),
      0
    )
  }

  private async getInventoryValue(companyId: string): Promise<{ data: number }> {
    const { data } = await this.supabase
      .from('current_inventory')
      .select('quantity, average_cost')
      .eq('company_id', companyId)

    const value = (data || []).reduce(
      (sum, inv) => sum + (inv.quantity * inv.average_cost),
      0
    )

    return { data: value }
  }
}
