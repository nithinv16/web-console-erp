// @ts-nocheck
import { SupabaseClient } from '@supabase/supabase-js'
import { BaseService } from './base'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { Database } from '@/types/database'

type SalesOrderRow = Database['public']['Tables']['sales_orders']['Row']

export interface SalesPipelineStage {
  stage: string
  count: number
  value: number
  percentage: number
}

export interface ConversionMetrics {
  draft_to_confirmed: number
  confirmed_to_shipped: number
  shipped_to_delivered: number
  overall_conversion: number
}

export interface SalesForecast {
  period: string
  forecasted_value: number
  actual_value: number
  variance: number
  variance_percentage: number
}

export interface SalesRepPerformance {
  rep_id: string
  rep_name: string
  total_orders: number
  total_value: number
  average_order_value: number
  conversion_rate: number
  orders_by_status: Record<string, number>
}

export interface SalesTrend {
  date: string
  orders_count: number
  total_value: number
  average_order_value: number
}

export interface ProductPerformance {
  product_id: string
  product_name: string
  sku: string
  quantity_sold: number
  total_value: number
  order_count: number
}

export interface CustomerSegment {
  segment: string
  customer_count: number
  total_value: number
  average_order_value: number
  order_count: number
}

/**
 * Service for sales pipeline analytics and forecasting
 */
export class SalesAnalyticsService extends BaseService<SalesOrderRow> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'sales_orders')
  }

  /**
   * Get sales pipeline by stage
   */
  async getSalesPipeline(
    companyId: string,
    filters?: {
      start_date?: string
      end_date?: string
      warehouse_id?: string
    }
  ): Promise<SalesPipelineStage[]> {
    try {
      let query = this.supabase
        .from('sales_orders')
        .select('status, total_amount')
        .eq('company_id', companyId)

      if (filters?.start_date) {
        query = query.gte('order_date', filters.start_date)
      }

      if (filters?.end_date) {
        query = query.lte('order_date', filters.end_date)
      }

      if (filters?.warehouse_id) {
        query = query.eq('warehouse_id', filters.warehouse_id)
      }

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch sales pipeline',
          { originalError: error }
        )
      }

      // Calculate pipeline stages
      const stageMap = new Map<string, { count: number; value: number }>()
      let totalValue = 0

      for (const order of data || []) {
        const stage = order.status
        const current = stageMap.get(stage) || { count: 0, value: 0 }
        current.count++
        current.value += order.total_amount || 0
        stageMap.set(stage, current)
        totalValue += order.total_amount || 0
      }

      const pipeline: SalesPipelineStage[] = []
      const stages = ['draft', 'confirmed', 'picking', 'packed', 'shipped', 'delivered']

      for (const stage of stages) {
        const stageData = stageMap.get(stage) || { count: 0, value: 0 }
        pipeline.push({
          stage,
          count: stageData.count,
          value: stageData.value,
          percentage: totalValue > 0 ? (stageData.value / totalValue) * 100 : 0,
        })
      }

      return pipeline
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching sales pipeline',
        { originalError: error }
      )
    }
  }

  /**
   * Calculate conversion rates between stages
   */
  async getConversionMetrics(
    companyId: string,
    filters?: {
      start_date?: string
      end_date?: string
    }
  ): Promise<ConversionMetrics> {
    try {
      let query = this.supabase
        .from('sales_orders')
        .select('status')
        .eq('company_id', companyId)

      if (filters?.start_date) {
        query = query.gte('order_date', filters.start_date)
      }

      if (filters?.end_date) {
        query = query.lte('order_date', filters.end_date)
      }

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch conversion metrics',
          { originalError: error }
        )
      }

      const statusCounts = new Map<string, number>()
      for (const order of data || []) {
        statusCounts.set(order.status, (statusCounts.get(order.status) || 0) + 1)
      }

      const draft = statusCounts.get('draft') || 0
      const confirmed = statusCounts.get('confirmed') || 0
      const shipped = statusCounts.get('shipped') || 0
      const delivered = statusCounts.get('delivered') || 0

      const totalOrders = data?.length || 0
      const completedOrders = delivered

      return {
        draft_to_confirmed: draft > 0 ? (confirmed / draft) * 100 : 0,
        confirmed_to_shipped: confirmed > 0 ? (shipped / confirmed) * 100 : 0,
        shipped_to_delivered: shipped > 0 ? (delivered / shipped) * 100 : 0,
        overall_conversion: totalOrders > 0 ? (completedOrders / totalOrders) * 100 : 0,
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error calculating conversion metrics',
        { originalError: error }
      )
    }
  }

  /**
   * Generate sales forecast based on historical data
   */
  async getSalesForecast(
    companyId: string,
    periods: number = 6
  ): Promise<SalesForecast[]> {
    try {
      // Get historical data for the last 12 months
      const endDate = new Date()
      const startDate = new Date()
      startDate.setMonth(startDate.getMonth() - 12)

      const { data, error } = await this.supabase
        .from('sales_orders')
        .select('order_date, total_amount, status')
        .eq('company_id', companyId)
        .gte('order_date', startDate.toISOString().split('T')[0])
        .lte('order_date', endDate.toISOString().split('T')[0])
        .in('status', ['confirmed', 'shipped', 'delivered'])

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch sales forecast data',
          { originalError: error }
        )
      }

      // Group by month
      const monthlyData = new Map<string, number>()
      for (const order of data || []) {
        const month = order.order_date.substring(0, 7) // YYYY-MM
        monthlyData.set(month, (monthlyData.get(month) || 0) + (order.total_amount || 0))
      }

      // Calculate average monthly growth
      const months = Array.from(monthlyData.keys()).sort()
      let totalGrowth = 0
      let growthCount = 0

      for (let i = 1; i < months.length; i++) {
        const prevValue = monthlyData.get(months[i - 1]) || 0
        const currValue = monthlyData.get(months[i]) || 0
        if (prevValue > 0) {
          totalGrowth += (currValue - prevValue) / prevValue
          growthCount++
        }
      }

      const avgGrowthRate = growthCount > 0 ? totalGrowth / growthCount : 0
      const lastMonthValue = monthlyData.get(months[months.length - 1]) || 0

      // Generate forecast
      const forecast: SalesForecast[] = []
      let forecastValue = lastMonthValue

      for (let i = 1; i <= periods; i++) {
        const forecastDate = new Date()
        forecastDate.setMonth(forecastDate.getMonth() + i)
        const period = forecastDate.toISOString().substring(0, 7)

        forecastValue = forecastValue * (1 + avgGrowthRate)

        // Get actual value if available
        const actualValue = monthlyData.get(period) || 0
        const variance = actualValue - forecastValue
        const variancePercentage = forecastValue > 0 ? (variance / forecastValue) * 100 : 0

        forecast.push({
          period,
          forecasted_value: Math.round(forecastValue),
          actual_value: Math.round(actualValue),
          variance: Math.round(variance),
          variance_percentage: Math.round(variancePercentage * 100) / 100,
        })
      }

      return forecast
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error generating sales forecast',
        { originalError: error }
      )
    }
  }

  /**
   * Get sales rep performance metrics
   */
  async getSalesRepPerformance(
    companyId: string,
    filters?: {
      start_date?: string
      end_date?: string
    }
  ): Promise<SalesRepPerformance[]> {
    try {
      let query = this.supabase
        .from('sales_orders')
        .select(`
          created_by,
          total_amount,
          status,
          profiles!sales_orders_created_by_fkey(id, email)
        `)
        .eq('company_id', companyId)

      if (filters?.start_date) {
        query = query.gte('order_date', filters.start_date)
      }

      if (filters?.end_date) {
        query = query.lte('order_date', filters.end_date)
      }

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch sales rep performance',
          { originalError: error }
        )
      }

      // Group by sales rep
      const repMap = new Map<string, {
        name: string
        orders: Array<{ total_amount: number; status: string }>
      }>()

      for (const order of data || []) {
        const repId = order.created_by
        const repName = (order.profiles as any)?.email || 'Unknown'
        
        if (!repMap.has(repId)) {
          repMap.set(repId, { name: repName, orders: [] })
        }

        repMap.get(repId)!.orders.push({
          total_amount: order.total_amount || 0,
          status: order.status,
        })
      }

      // Calculate metrics for each rep
      const performance: SalesRepPerformance[] = []

      for (const [repId, repData] of repMap.entries()) {
        const totalOrders = repData.orders.length
        const totalValue = repData.orders.reduce((sum, o) => sum + o.total_amount, 0)
        const deliveredOrders = repData.orders.filter(o => o.status === 'delivered').length

        const ordersByStatus: Record<string, number> = {}
        for (const order of repData.orders) {
          ordersByStatus[order.status] = (ordersByStatus[order.status] || 0) + 1
        }

        performance.push({
          rep_id: repId,
          rep_name: repData.name,
          total_orders: totalOrders,
          total_value: Math.round(totalValue),
          average_order_value: totalOrders > 0 ? Math.round(totalValue / totalOrders) : 0,
          conversion_rate: totalOrders > 0 ? (deliveredOrders / totalOrders) * 100 : 0,
          orders_by_status: ordersByStatus,
        })
      }

      return performance.sort((a, b) => b.total_value - a.total_value)
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching sales rep performance',
        { originalError: error }
      )
    }
  }

  /**
   * Get sales trends over time
   */
  async getSalesTrends(
    companyId: string,
    filters?: {
      start_date?: string
      end_date?: string
      granularity?: 'day' | 'week' | 'month'
    }
  ): Promise<SalesTrend[]> {
    try {
      const granularity = filters?.granularity || 'day'
      
      let query = this.supabase
        .from('sales_orders')
        .select('order_date, total_amount')
        .eq('company_id', companyId)
        .in('status', ['confirmed', 'shipped', 'delivered'])

      if (filters?.start_date) {
        query = query.gte('order_date', filters.start_date)
      }

      if (filters?.end_date) {
        query = query.lte('order_date', filters.end_date)
      }

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch sales trends',
          { originalError: error }
        )
      }

      // Group by date based on granularity
      const trendMap = new Map<string, { count: number; value: number }>()

      for (const order of data || []) {
        let dateKey = order.order_date

        if (granularity === 'week') {
          const date = new Date(order.order_date)
          const weekStart = new Date(date)
          weekStart.setDate(date.getDate() - date.getDay())
          dateKey = weekStart.toISOString().split('T')[0]
        } else if (granularity === 'month') {
          dateKey = order.order_date.substring(0, 7) // YYYY-MM
        }

        const current = trendMap.get(dateKey) || { count: 0, value: 0 }
        current.count++
        current.value += order.total_amount || 0
        trendMap.set(dateKey, current)
      }

      const trends: SalesTrend[] = []
      for (const [date, data] of Array.from(trendMap.entries()).sort()) {
        trends.push({
          date,
          orders_count: data.count,
          total_value: Math.round(data.value),
          average_order_value: data.count > 0 ? Math.round(data.value / data.count) : 0,
        })
      }

      return trends
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching sales trends',
        { originalError: error }
      )
    }
  }

  /**
   * Get top performing products
   */
  async getTopProducts(
    companyId: string,
    filters?: {
      start_date?: string
      end_date?: string
      limit?: number
    }
  ): Promise<ProductPerformance[]> {
    try {
      let query = this.supabase
        .from('sales_order_items')
        .select(`
          product_id,
          quantity,
          total_amount,
          sales_orders!inner(company_id, order_date, status),
          erp_products(name, sku)
        `)
        .eq('sales_orders.company_id', companyId)
        .in('sales_orders.status', ['confirmed', 'shipped', 'delivered'])

      if (filters?.start_date) {
        query = query.gte('sales_orders.order_date', filters.start_date)
      }

      if (filters?.end_date) {
        query = query.lte('sales_orders.order_date', filters.end_date)
      }

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch top products',
          { originalError: error }
        )
      }

      // Group by product
      const productMap = new Map<string, {
        name: string
        sku: string
        quantity: number
        value: number
        orders: Set<string>
      }>()

      for (const item of data || []) {
        const productId = item.product_id
        const product = item.erp_products as any

        if (!productMap.has(productId)) {
          productMap.set(productId, {
            name: product?.name || 'Unknown',
            sku: product?.sku || '',
            quantity: 0,
            value: 0,
            orders: new Set(),
          })
        }

        const productData = productMap.get(productId)!
        productData.quantity += item.quantity || 0
        productData.value += item.total_amount || 0
      }

      const products: ProductPerformance[] = []
      for (const [productId, data] of productMap.entries()) {
        products.push({
          product_id: productId,
          product_name: data.name,
          sku: data.sku,
          quantity_sold: data.quantity,
          total_value: Math.round(data.value),
          order_count: data.orders.size,
        })
      }

      // Sort by total value and limit
      products.sort((a, b) => b.total_value - a.total_value)
      return products.slice(0, filters?.limit || 10)
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching top products',
        { originalError: error }
      )
    }
  }

  /**
   * Get customer segmentation analysis
   */
  async getCustomerSegments(
    companyId: string,
    filters?: {
      start_date?: string
      end_date?: string
    }
  ): Promise<CustomerSegment[]> {
    try {
      let query = this.supabase
        .from('sales_orders')
        .select(`
          customer_id,
          total_amount,
          customers!inner(customer_type)
        `)
        .eq('company_id', companyId)
        .in('status', ['confirmed', 'shipped', 'delivered'])

      if (filters?.start_date) {
        query = query.gte('order_date', filters.start_date)
      }

      if (filters?.end_date) {
        query = query.lte('order_date', filters.end_date)
      }

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch customer segments',
          { originalError: error }
        )
      }

      // Group by customer type
      const segmentMap = new Map<string, {
        customers: Set<string>
        value: number
        orders: number
      }>()

      for (const order of data || []) {
        const segment = (order.customers as any)?.customer_type || 'unknown'

        if (!segmentMap.has(segment)) {
          segmentMap.set(segment, {
            customers: new Set(),
            value: 0,
            orders: 0,
          })
        }

        const segmentData = segmentMap.get(segment)!
        segmentData.customers.add(order.customer_id)
        segmentData.value += order.total_amount || 0
        segmentData.orders++
      }

      const segments: CustomerSegment[] = []
      for (const [segment, data] of segmentMap.entries()) {
        segments.push({
          segment,
          customer_count: data.customers.size,
          total_value: Math.round(data.value),
          average_order_value: data.orders > 0 ? Math.round(data.value / data.orders) : 0,
          order_count: data.orders,
        })
      }

      return segments
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching customer segments',
        { originalError: error }
      )
    }
  }
}
