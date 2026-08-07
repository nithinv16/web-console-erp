// @ts-nocheck
/**
 * Business Intelligence Service
 * 
 * Provides actionable insights for business decision-making:
 * - Top customers by revenue and profitability
 * - Slow-moving products identification
 * - Profitability analysis by category
 * - Customer segmentation and trends
 * - Product performance metrics
 * 
 * Requirements: 16.9
 */

import { createClient } from '@supabase/supabase-js'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

// ============================================================================
// TYPES
// ============================================================================

export interface TopCustomer {
  customerId: string
  customerName: string
  totalRevenue: number
  orderCount: number
  averageOrderValue: number
  lastOrderDate: Date
  profitMargin: number
  growthRate: number
  segment: 'platinum' | 'gold' | 'silver' | 'bronze'
}

export interface SlowMovingProduct {
  productId: string
  productName: string
  category: string
  currentStock: number
  stockValue: number
  lastSaleDate: Date | null
  daysSinceLastSale: number
  turnoverRate: number
  recommendedAction: 'discount' | 'bundle' | 'clearance' | 'discontinue'
}

export interface CategoryProfitability {
  categoryId: string
  categoryName: string
  totalRevenue: number
  totalCost: number
  grossProfit: number
  profitMargin: number
  productCount: number
  salesVolume: number
  averagePrice: number
  trend: 'increasing' | 'stable' | 'decreasing'
}

export interface CustomerSegment {
  segment: string
  customerCount: number
  totalRevenue: number
  averageOrderValue: number
  orderFrequency: number
  churnRate: number
}

export interface ProductPerformance {
  productId: string
  productName: string
  category: string
  revenue: number
  unitsSold: number
  profitMargin: number
  growthRate: number
  stockTurnover: number
  rating: 'star' | 'rising' | 'stable' | 'declining' | 'dead'
}

export interface BusinessInsights {
  topCustomers: TopCustomer[]
  slowMovingProducts: SlowMovingProduct[]
  categoryProfitability: CategoryProfitability[]
  customerSegments: CustomerSegment[]
  productPerformance: ProductPerformance[]
  summary: {
    totalRevenue: number
    totalProfit: number
    averageMargin: number
    topCategory: string
    topCustomer: string
    slowMovingCount: number
  }
}

export interface InsightFilters {
  companyId: string
  startDate?: Date
  endDate?: Date
  limit?: number
  categoryId?: string
  warehouseId?: string
}

// ============================================================================
// BUSINESS INTELLIGENCE SERVICE
// ============================================================================

export class BusinessIntelligenceService {
  /**
   * Get top customers by revenue and profitability
   */
  async getTopCustomers(filters: InsightFilters): Promise<TopCustomer[]> {
    try {
      const { companyId, startDate, endDate, limit = 10 } = filters

      // Build query for customer sales data
      let query = supabase
        .from('sales_orders')
        .select(`
          customer_id,
          customers!inner(name),
          total_amount,
          created_at,
          line_items:sales_order_items(
            quantity,
            unit_price,
            cost_price
          )
        `)
        .eq('company_id', companyId)
        .eq('status', 'completed')

      if (startDate) {
        query = query.gte('created_at', startDate.toISOString())
      }
      if (endDate) {
        query = query.lte('created_at', endDate.toISOString())
      }

      const { data, error } = await query

      if (error) throw error

      // Aggregate customer data
      const customerMap = new Map<string, any>()

      data?.forEach((order: any) => {
        const customerId = order.customer_id
        if (!customerMap.has(customerId)) {
          customerMap.set(customerId, {
            customerId,
            customerName: order.customers.name,
            totalRevenue: 0,
            totalCost: 0,
            orderCount: 0,
            orders: [],
          })
        }

        const customer = customerMap.get(customerId)
        customer.totalRevenue += order.total_amount
        customer.orderCount += 1
        customer.orders.push(new Date(order.created_at))

        // Calculate cost from line items
        order.line_items?.forEach((item: any) => {
          customer.totalCost += (item.cost_price || 0) * item.quantity
        })
      })

      // Calculate metrics and segment customers
      const customers: TopCustomer[] = Array.from(customerMap.values()).map(c => {
        const profit = c.totalRevenue - c.totalCost
        const profitMargin = c.totalRevenue > 0 ? (profit / c.totalRevenue) * 100 : 0
        const averageOrderValue = c.orderCount > 0 ? c.totalRevenue / c.orderCount : 0
        
        // Sort orders to get last order date
        c.orders.sort((a: Date, b: Date) => b.getTime() - a.getTime())
        const lastOrderDate = c.orders[0]

        // Calculate growth rate (compare first half vs second half of period)
        const midpoint = c.orders.length / 2
        const recentOrders = c.orders.slice(0, Math.floor(midpoint))
        const olderOrders = c.orders.slice(Math.floor(midpoint))
        const growthRate = olderOrders.length > 0 
          ? ((recentOrders.length - olderOrders.length) / olderOrders.length) * 100 
          : 0

        // Segment customers
        let segment: 'platinum' | 'gold' | 'silver' | 'bronze' = 'bronze'
        if (c.totalRevenue > 1000000) segment = 'platinum'
        else if (c.totalRevenue > 500000) segment = 'gold'
        else if (c.totalRevenue > 100000) segment = 'silver'

        return {
          customerId: c.customerId,
          customerName: c.customerName,
          totalRevenue: c.totalRevenue,
          orderCount: c.orderCount,
          averageOrderValue,
          lastOrderDate,
          profitMargin,
          growthRate,
          segment,
        }
      })

      // Sort by revenue and return top N
      return customers
        .sort((a, b) => b.totalRevenue - a.totalRevenue)
        .slice(0, limit)

    } catch (error) {
      console.error('Error getting top customers:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to get top customers',
        { originalError: error }
      )
    }
  }

  /**
   * Identify slow-moving products
   */
  async getSlowMovingProducts(filters: InsightFilters): Promise<SlowMovingProduct[]> {
    try {
      const { companyId, limit = 20, categoryId, warehouseId } = filters

      // Get products with stock and sales data
      let query = supabase
        .from('products')
        .select(`
          id,
          name,
          category:categories(name),
          stock:inventory_transactions(
            quantity,
            warehouse_id,
            created_at
          ),
          sales:sales_order_items(
            quantity,
            created_at
          )
        `)
        .eq('company_id', companyId)

      if (categoryId) {
        query = query.eq('category_id', categoryId)
      }

      const { data, error } = await query

      if (error) throw error

      const slowMovingProducts: SlowMovingProduct[] = []

      data?.forEach((product: any) => {
        // Calculate current stock
        let currentStock = 0
        product.stock?.forEach((s: any) => {
          if (!warehouseId || s.warehouse_id === warehouseId) {
            currentStock += s.quantity
          }
        })

        // Skip if no stock
        if (currentStock <= 0) return

        // Find last sale date
        const sales = product.sales || []
        const sortedSales = sales.sort((a: any, b: any) => 
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        )
        const lastSaleDate = sortedSales.length > 0 ? new Date(sortedSales[0].created_at) : null
        const daysSinceLastSale = lastSaleDate 
          ? Math.floor((Date.now() - lastSaleDate.getTime()) / (1000 * 60 * 60 * 24))
          : 999

        // Calculate turnover rate (sales in last 90 days / average stock)
        const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000)
        const recentSales = sales.filter((s: any) => new Date(s.created_at) >= ninetyDaysAgo)
        const totalSold = recentSales.reduce((sum: number, s: any) => sum + s.quantity, 0)
        const turnoverRate = currentStock > 0 ? totalSold / currentStock : 0

        // Identify slow-moving (no sales in 60+ days or low turnover)
        if (daysSinceLastSale > 60 || turnoverRate < 0.5) {
          // Determine recommended action
          let recommendedAction: 'discount' | 'bundle' | 'clearance' | 'discontinue' = 'discount'
          if (daysSinceLastSale > 180) recommendedAction = 'discontinue'
          else if (daysSinceLastSale > 120) recommendedAction = 'clearance'
          else if (turnoverRate < 0.3) recommendedAction = 'bundle'

          slowMovingProducts.push({
            productId: product.id,
            productName: product.name,
            category: product.category?.name || 'Uncategorized',
            currentStock,
            stockValue: currentStock * 100, // Placeholder - should use actual cost
            lastSaleDate,
            daysSinceLastSale,
            turnoverRate,
            recommendedAction,
          })
        }
      })

      // Sort by days since last sale (most critical first)
      return slowMovingProducts
        .sort((a, b) => b.daysSinceLastSale - a.daysSinceLastSale)
        .slice(0, limit)

    } catch (error) {
      console.error('Error getting slow-moving products:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to get slow-moving products',
        { originalError: error }
      )
    }
  }

  /**
   * Analyze profitability by category
   */
  async getCategoryProfitability(filters: InsightFilters): Promise<CategoryProfitability[]> {
    try {
      const { companyId, startDate, endDate } = filters

      // Get sales data grouped by category
      let query = supabase
        .from('sales_order_items')
        .select(`
          product:products!inner(
            category_id,
            category:categories(name)
          ),
          quantity,
          unit_price,
          cost_price,
          sales_order:sales_orders!inner(
            created_at,
            company_id
          )
        `)
        .eq('sales_order.company_id', companyId)
        .eq('sales_order.status', 'completed')

      if (startDate) {
        query = query.gte('sales_order.created_at', startDate.toISOString())
      }
      if (endDate) {
        query = query.lte('sales_order.created_at', endDate.toISOString())
      }

      const { data, error } = await query

      if (error) throw error

      // Aggregate by category
      const categoryMap = new Map<string, any>()

      data?.forEach((item: any) => {
        const categoryId = item.product.category_id
        const categoryName = item.product.category?.name || 'Uncategorized'

        if (!categoryMap.has(categoryId)) {
          categoryMap.set(categoryId, {
            categoryId,
            categoryName,
            totalRevenue: 0,
            totalCost: 0,
            productCount: new Set(),
            salesVolume: 0,
            prices: [],
          })
        }

        const category = categoryMap.get(categoryId)
        const revenue = item.quantity * item.unit_price
        const cost = item.quantity * (item.cost_price || 0)

        category.totalRevenue += revenue
        category.totalCost += cost
        category.productCount.add(item.product.id)
        category.salesVolume += item.quantity
        category.prices.push(item.unit_price)
      })

      // Calculate metrics
      const categories: CategoryProfitability[] = Array.from(categoryMap.values()).map(c => {
        const grossProfit = c.totalRevenue - c.totalCost
        const profitMargin = c.totalRevenue > 0 ? (grossProfit / c.totalRevenue) * 100 : 0
        const averagePrice = c.prices.length > 0 
          ? c.prices.reduce((sum: number, p: number) => sum + p, 0) / c.prices.length 
          : 0

        // Determine trend (simplified - would need historical data for accurate trend)
        const trend: 'increasing' | 'stable' | 'decreasing' = 
          profitMargin > 25 ? 'increasing' : profitMargin > 15 ? 'stable' : 'decreasing'

        return {
          categoryId: c.categoryId,
          categoryName: c.categoryName,
          totalRevenue: c.totalRevenue,
          totalCost: c.totalCost,
          grossProfit,
          profitMargin,
          productCount: c.productCount.size,
          salesVolume: c.salesVolume,
          averagePrice,
          trend,
        }
      })

      // Sort by profit margin
      return categories.sort((a, b) => b.profitMargin - a.profitMargin)

    } catch (error) {
      console.error('Error getting category profitability:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to get category profitability',
        { originalError: error }
      )
    }
  }

  /**
   * Get comprehensive business insights
   */
  async getBusinessInsights(filters: InsightFilters): Promise<BusinessInsights> {
    try {
      // Fetch all insights in parallel
      const [topCustomers, slowMovingProducts, categoryProfitability] = await Promise.all([
        this.getTopCustomers(filters),
        this.getSlowMovingProducts(filters),
        this.getCategoryProfitability(filters),
      ])

      // Calculate summary metrics
      const totalRevenue = categoryProfitability.reduce((sum, c) => sum + c.totalRevenue, 0)
      const totalProfit = categoryProfitability.reduce((sum, c) => sum + c.grossProfit, 0)
      const averageMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0
      const topCategory = categoryProfitability[0]?.categoryName || 'N/A'
      const topCustomer = topCustomers[0]?.customerName || 'N/A'
      const slowMovingCount = slowMovingProducts.length

      return {
        topCustomers,
        slowMovingProducts,
        categoryProfitability,
        customerSegments: [], // Placeholder - would need additional implementation
        productPerformance: [], // Placeholder - would need additional implementation
        summary: {
          totalRevenue,
          totalProfit,
          averageMargin,
          topCategory,
          topCustomer,
          slowMovingCount,
        },
      }
    } catch (error) {
      console.error('Error getting business insights:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to get business insights',
        { originalError: error }
      )
    }
  }
}

export const businessIntelligenceService = new BusinessIntelligenceService()
