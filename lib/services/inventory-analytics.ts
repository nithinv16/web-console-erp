// @ts-nocheck
/**
 * Inventory Analytics Service
 * 
 * Provides comprehensive inventory analytics including:
 * - Stock turnover analysis
 * - ABC analysis
 * - Slow-moving stock identification
 * - Inventory aging analysis
 * - Stock valuation trends
 */

import { SupabaseClient } from '@supabase/supabase-js'
import { formatISO, subDays, subMonths, startOfMonth, endOfMonth } from 'date-fns'

export interface StockTurnoverMetrics {
  product_id: string
  product_name: string
  sku: string
  current_stock: number
  average_stock: number
  units_sold: number
  turnover_ratio: number
  days_to_sell: number
  category: 'fast' | 'medium' | 'slow' | 'dead'
}

export interface ABCAnalysisItem {
  product_id: string
  product_name: string
  sku: string
  annual_consumption_value: number
  percentage_of_total: number
  cumulative_percentage: number
  abc_category: 'A' | 'B' | 'C'
  quantity: number
  unit_cost: number
}

export interface ABCCategorySummary {
  category: 'A' | 'B' | 'C'
  product_count: number
  total_value: number
  percentage_of_value: number
  percentage_of_items: number
}

export interface SlowMovingStock {
  product_id: string
  product_name: string
  sku: string
  quantity: number
  value: number
  last_sale_date: string | null
  days_since_last_sale: number
  turnover_ratio: number
  recommendation: string
}

export interface InventoryAgingBucket {
  bucket: string
  days_range: string
  quantity: number
  value: number
  percentage: number
  product_count: number
}

export interface AgingProduct {
  product_id: string
  product_name: string
  sku: string
  batch_number?: string
  receipt_date: string
  age_days: number
  quantity: number
  value: number
  aging_bucket: string
}

export interface ValuationTrend {
  date: string
  total_value: number
  total_quantity: number
  average_cost: number
  change_percentage: number
}

export interface InventoryAnalyticsSummary {
  total_products: number
  total_value: number
  average_turnover: number
  slow_moving_count: number
  dead_stock_count: number
  aging_over_90_days_value: number
  abc_a_percentage: number
  abc_b_percentage: number
  abc_c_percentage: number
}

export class InventoryAnalyticsService {
  constructor(private supabase: SupabaseClient) {}

  /**
   * Calculate stock turnover analysis for all products
   */
  async getStockTurnoverAnalysis(
    companyId: string,
    warehouseId?: string,
    periodDays: number = 90
  ): Promise<StockTurnoverMetrics[]> {
    const startDate = formatISO(subDays(new Date(), periodDays), { representation: 'date' })

    // Get current inventory
    let inventoryQuery = this.supabase
      .from('current_inventory')
      .select(`
        product_id,
        quantity,
        average_cost,
        product:erp_products(id, name, sku)
      `)
      .eq('company_id', companyId)

    if (warehouseId) {
      inventoryQuery = inventoryQuery.eq('warehouse_id', warehouseId)
    }

    const { data: inventory, error: invError } = await inventoryQuery

    if (invError) throw invError

    // Calculate metrics for each product
    const metrics: StockTurnoverMetrics[] = []

    for (const item of inventory || []) {
      // Get sales transactions for the period
      let salesQuery = this.supabase
        .from('inventory_transactions')
        .select('quantity, created_at')
        .eq('company_id', companyId)
        .eq('product_id', item.product_id)
        .eq('transaction_type', 'out')
        .gte('created_at', startDate)

      if (warehouseId) {
        salesQuery = salesQuery.eq('warehouse_id', warehouseId)
      }

      const { data: sales } = await salesQuery

      const unitsSold = (sales || []).reduce((sum, t) => sum + t.quantity, 0)

      // Calculate average stock (simplified: current stock)
      const averageStock = item.quantity
      const currentStock = item.quantity

      // Calculate turnover ratio
      const turnoverRatio = averageStock > 0 ? unitsSold / averageStock : 0

      // Calculate days to sell
      const daysToSell = turnoverRatio > 0 ? periodDays / turnoverRatio : Infinity

      // Categorize
      let category: 'fast' | 'medium' | 'slow' | 'dead'
      if (daysToSell <= 30) category = 'fast'
      else if (daysToSell <= 90) category = 'medium'
      else if (daysToSell <= 180) category = 'slow'
      else category = 'dead'

      metrics.push({
        product_id: item.product_id,
        product_name: (item.product as any)?.name || 'Unknown',
        sku: (item.product as any)?.sku || '',
        current_stock: currentStock,
        average_stock: averageStock,
        units_sold: unitsSold,
        turnover_ratio: turnoverRatio,
        days_to_sell: isFinite(daysToSell) ? daysToSell : 999,
        category,
      })
    }

    return metrics.sort((a, b) => b.turnover_ratio - a.turnover_ratio)
  }

  /**
   * Perform ABC analysis based on consumption value
   */
  async getABCAnalysis(
    companyId: string,
    warehouseId?: string,
    periodDays: number = 365
  ): Promise<{
    items: ABCAnalysisItem[]
    summary: ABCCategorySummary[]
  }> {
    const startDate = formatISO(subDays(new Date(), periodDays), { representation: 'date' })

    // Get current inventory with product details
    let inventoryQuery = this.supabase
      .from('current_inventory')
      .select(`
        product_id,
        quantity,
        average_cost,
        product:erp_products(id, name, sku)
      `)
      .eq('company_id', companyId)

    if (warehouseId) {
      inventoryQuery = inventoryQuery.eq('warehouse_id', warehouseId)
    }

    const { data: inventory, error: invError } = await inventoryQuery

    if (invError) throw invError

    // Calculate annual consumption value for each product
    const items: ABCAnalysisItem[] = []

    for (const item of inventory || []) {
      // Get consumption (outbound transactions)
      let consumptionQuery = this.supabase
        .from('inventory_transactions')
        .select('quantity, unit_cost')
        .eq('company_id', companyId)
        .eq('product_id', item.product_id)
        .eq('transaction_type', 'out')
        .gte('created_at', startDate)

      if (warehouseId) {
        consumptionQuery = consumptionQuery.eq('warehouse_id', warehouseId)
      }

      const { data: consumption } = await consumptionQuery

      const annualConsumptionValue = (consumption || []).reduce(
        (sum, t) => sum + t.quantity * (t.unit_cost || item.average_cost),
        0
      )

      items.push({
        product_id: item.product_id,
        product_name: (item.product as any)?.name || 'Unknown',
        sku: (item.product as any)?.sku || '',
        annual_consumption_value: annualConsumptionValue,
        percentage_of_total: 0, // Will calculate below
        cumulative_percentage: 0, // Will calculate below
        abc_category: 'C', // Will assign below
        quantity: item.quantity,
        unit_cost: item.average_cost,
      })
    }

    // Sort by consumption value descending
    items.sort((a, b) => b.annual_consumption_value - a.annual_consumption_value)

    // Calculate percentages and assign categories
    const totalValue = items.reduce((sum, item) => sum + item.annual_consumption_value, 0)
    let cumulativeValue = 0

    items.forEach((item) => {
      item.percentage_of_total = totalValue > 0 ? (item.annual_consumption_value / totalValue) * 100 : 0
      cumulativeValue += item.annual_consumption_value
      item.cumulative_percentage = totalValue > 0 ? (cumulativeValue / totalValue) * 100 : 0

      // Assign ABC category
      if (item.cumulative_percentage <= 80) {
        item.abc_category = 'A'
      } else if (item.cumulative_percentage <= 95) {
        item.abc_category = 'B'
      } else {
        item.abc_category = 'C'
      }
    })

    // Calculate summary
    const summary: ABCCategorySummary[] = ['A', 'B', 'C'].map((category) => {
      const categoryItems = items.filter((item) => item.abc_category === category)
      const categoryValue = categoryItems.reduce((sum, item) => sum + item.annual_consumption_value, 0)

      return {
        category: category as 'A' | 'B' | 'C',
        product_count: categoryItems.length,
        total_value: categoryValue,
        percentage_of_value: totalValue > 0 ? (categoryValue / totalValue) * 100 : 0,
        percentage_of_items: items.length > 0 ? (categoryItems.length / items.length) * 100 : 0,
      }
    })

    return { items, summary }
  }

  /**
   * Identify slow-moving and dead stock
   */
  async getSlowMovingStock(
    companyId: string,
    warehouseId?: string,
    slowMovingDays: number = 90
  ): Promise<SlowMovingStock[]> {
    const slowMovingDate = formatISO(subDays(new Date(), slowMovingDays), { representation: 'date' })

    // Get current inventory
    let inventoryQuery = this.supabase
      .from('current_inventory')
      .select(`
        product_id,
        quantity,
        average_cost,
        product:erp_products(id, name, sku)
      `)
      .eq('company_id', companyId)
      .gt('quantity', 0)

    if (warehouseId) {
      inventoryQuery = inventoryQuery.eq('warehouse_id', warehouseId)
    }

    const { data: inventory, error: invError } = await inventoryQuery

    if (invError) throw invError

    const slowMovingItems: SlowMovingStock[] = []

    for (const item of inventory || []) {
      // Get last sale date
      let lastSaleQuery = this.supabase
        .from('inventory_transactions')
        .select('created_at')
        .eq('company_id', companyId)
        .eq('product_id', item.product_id)
        .eq('transaction_type', 'out')
        .order('created_at', { ascending: false })
        .limit(1)

      if (warehouseId) {
        lastSaleQuery = lastSaleQuery.eq('warehouse_id', warehouseId)
      }

      const { data: lastSale } = await lastSaleQuery

      const lastSaleDate = lastSale?.[0]?.created_at || null
      const daysSinceLastSale = lastSaleDate
        ? Math.floor((Date.now() - new Date(lastSaleDate).getTime()) / (1000 * 60 * 60 * 24))
        : 999

      // Get sales in last 90 days for turnover
      const ninetyDaysAgo = formatISO(subDays(new Date(), 90), { representation: 'date' })
      let salesQuery = this.supabase
        .from('inventory_transactions')
        .select('quantity')
        .eq('company_id', companyId)
        .eq('product_id', item.product_id)
        .eq('transaction_type', 'out')
        .gte('created_at', ninetyDaysAgo)

      if (warehouseId) {
        salesQuery = salesQuery.eq('warehouse_id', warehouseId)
      }

      const { data: sales } = await salesQuery

      const unitsSold = (sales || []).reduce((sum, t) => sum + t.quantity, 0)
      const turnoverRatio = item.quantity > 0 ? unitsSold / item.quantity : 0

      // Only include if slow-moving or dead stock
      if (daysSinceLastSale >= slowMovingDays || turnoverRatio < 0.1) {
        let recommendation = ''
        if (daysSinceLastSale > 180) {
          recommendation = 'Consider liquidation or write-off'
        } else if (daysSinceLastSale > 120) {
          recommendation = 'Offer discount or promotion'
        } else {
          recommendation = 'Monitor closely'
        }

        slowMovingItems.push({
          product_id: item.product_id,
          product_name: (item.product as any)?.name || 'Unknown',
          sku: (item.product as any)?.sku || '',
          quantity: item.quantity,
          value: item.quantity * item.average_cost,
          last_sale_date: lastSaleDate,
          days_since_last_sale: daysSinceLastSale,
          turnover_ratio: turnoverRatio,
          recommendation,
        })
      }
    }

    return slowMovingItems.sort((a, b) => b.days_since_last_sale - a.days_since_last_sale)
  }

  /**
   * Analyze inventory aging
   */
  async getInventoryAging(
    companyId: string,
    warehouseId?: string
  ): Promise<{
    buckets: InventoryAgingBucket[]
    products: AgingProduct[]
  }> {
    // Get all inventory transactions (receipts)
    let transactionsQuery = this.supabase
      .from('inventory_transactions')
      .select(`
        product_id,
        quantity,
        unit_cost,
        batch_number,
        created_at,
        product:erp_products(id, name, sku)
      `)
      .eq('company_id', companyId)
      .eq('transaction_type', 'in')
      .order('created_at', { ascending: true })

    if (warehouseId) {
      transactionsQuery = transactionsQuery.eq('warehouse_id', warehouseId)
    }

    const { data: transactions, error: txError } = await transactionsQuery

    if (txError) throw txError

    // Calculate age for each transaction
    const now = Date.now()
    const products: AgingProduct[] = []

    for (const tx of transactions || []) {
      const receiptDate = new Date(tx.created_at)
      const ageDays = Math.floor((now - receiptDate.getTime()) / (1000 * 60 * 60 * 24))

      let agingBucket = ''
      if (ageDays <= 30) agingBucket = '0-30 days'
      else if (ageDays <= 60) agingBucket = '31-60 days'
      else if (ageDays <= 90) agingBucket = '61-90 days'
      else if (ageDays <= 180) agingBucket = '91-180 days'
      else agingBucket = '180+ days'

      products.push({
        product_id: tx.product_id,
        product_name: (tx.product as any)?.name || 'Unknown',
        sku: (tx.product as any)?.sku || '',
        batch_number: tx.batch_number || undefined,
        receipt_date: tx.created_at,
        age_days: ageDays,
        quantity: tx.quantity,
        value: tx.quantity * (tx.unit_cost || 0),
        aging_bucket: agingBucket,
      })
    }

    // Create aging buckets summary
    const bucketRanges = [
      { bucket: '0-30 days', days_range: '0-30', min: 0, max: 30 },
      { bucket: '31-60 days', days_range: '31-60', min: 31, max: 60 },
      { bucket: '61-90 days', days_range: '61-90', min: 61, max: 90 },
      { bucket: '91-180 days', days_range: '91-180', min: 91, max: 180 },
      { bucket: '180+ days', days_range: '180+', min: 181, max: Infinity },
    ]

    const totalValue = products.reduce((sum, p) => sum + p.value, 0)

    const buckets: InventoryAgingBucket[] = bucketRanges.map((range) => {
      const bucketProducts = products.filter(
        (p) => p.age_days >= range.min && p.age_days <= range.max
      )
      const bucketValue = bucketProducts.reduce((sum, p) => sum + p.value, 0)
      const bucketQuantity = bucketProducts.reduce((sum, p) => sum + p.quantity, 0)
      const uniqueProducts = new Set(bucketProducts.map((p) => p.product_id)).size

      return {
        bucket: range.bucket,
        days_range: range.days_range,
        quantity: bucketQuantity,
        value: bucketValue,
        percentage: totalValue > 0 ? (bucketValue / totalValue) * 100 : 0,
        product_count: uniqueProducts,
      }
    })

    return { buckets, products: products.sort((a, b) => b.age_days - a.age_days) }
  }

  /**
   * Get stock valuation trends over time
   */
  async getValuationTrends(
    companyId: string,
    warehouseId?: string,
    months: number = 6
  ): Promise<ValuationTrend[]> {
    const trends: ValuationTrend[] = []
    const startDate = subMonths(new Date(), months)

    for (let i = 0; i < months; i++) {
      const monthDate = subMonths(new Date(), months - i - 1)
      const monthStart = startOfMonth(monthDate)
      const monthEnd = endOfMonth(monthDate)

      // Get inventory snapshot at end of month
      let snapshotQuery = this.supabase
        .from('inventory_transactions')
        .select('product_id, quantity, unit_cost')
        .eq('company_id', companyId)
        .lte('created_at', monthEnd.toISOString())

      if (warehouseId) {
        snapshotQuery = snapshotQuery.eq('warehouse_id', warehouseId)
      }

      const { data: transactions } = await snapshotQuery

      // Calculate inventory position at month end
      const productInventory = new Map<string, { quantity: number; totalCost: number }>()

      for (const tx of transactions || []) {
        const current = productInventory.get(tx.product_id) || { quantity: 0, totalCost: 0 }
        productInventory.set(tx.product_id, {
          quantity: current.quantity + tx.quantity,
          totalCost: current.totalCost + tx.quantity * (tx.unit_cost || 0),
        })
      }

      let totalValue = 0
      let totalQuantity = 0

      productInventory.forEach((inv) => {
        if (inv.quantity > 0) {
          totalValue += inv.totalCost
          totalQuantity += inv.quantity
        }
      })

      const averageCost = totalQuantity > 0 ? totalValue / totalQuantity : 0

      // Calculate change percentage
      const previousValue = i > 0 ? trends[i - 1].total_value : totalValue
      const changePercentage = previousValue > 0 ? ((totalValue - previousValue) / previousValue) * 100 : 0

      trends.push({
        date: formatISO(monthEnd, { representation: 'date' }),
        total_value: totalValue,
        total_quantity: totalQuantity,
        average_cost: averageCost,
        change_percentage: changePercentage,
      })
    }

    return trends
  }

  /**
   * Get comprehensive analytics summary
   */
  async getAnalyticsSummary(
    companyId: string,
    warehouseId?: string
  ): Promise<InventoryAnalyticsSummary> {
    // Get turnover analysis
    const turnoverMetrics = await this.getStockTurnoverAnalysis(companyId, warehouseId)

    // Get ABC analysis
    const { summary: abcSummary } = await this.getABCAnalysis(companyId, warehouseId)

    // Get slow-moving stock
    const slowMoving = await this.getSlowMovingStock(companyId, warehouseId)

    // Get aging analysis
    const { buckets: agingBuckets } = await this.getInventoryAging(companyId, warehouseId)

    const totalProducts = turnoverMetrics.length
    const totalValue = turnoverMetrics.reduce((sum, m) => sum + m.current_stock * m.average_stock, 0)
    const averageTurnover =
      turnoverMetrics.length > 0
        ? turnoverMetrics.reduce((sum, m) => sum + m.turnover_ratio, 0) / turnoverMetrics.length
        : 0

    const slowMovingCount = turnoverMetrics.filter((m) => m.category === 'slow').length
    const deadStockCount = turnoverMetrics.filter((m) => m.category === 'dead').length

    const aging90Plus = agingBuckets
      .filter((b) => b.bucket === '91-180 days' || b.bucket === '180+ days')
      .reduce((sum, b) => sum + b.value, 0)

    return {
      total_products: totalProducts,
      total_value: totalValue,
      average_turnover: averageTurnover,
      slow_moving_count: slowMovingCount,
      dead_stock_count: deadStockCount,
      aging_over_90_days_value: aging90Plus,
      abc_a_percentage: abcSummary.find((s) => s.category === 'A')?.percentage_of_value || 0,
      abc_b_percentage: abcSummary.find((s) => s.category === 'B')?.percentage_of_value || 0,
      abc_c_percentage: abcSummary.find((s) => s.category === 'C')?.percentage_of_value || 0,
    }
  }
}
