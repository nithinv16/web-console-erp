// @ts-nocheck
/**
 * CRM Analytics Service
 * 
 * Provides analytics for CRM dashboard including pipeline visualization,
 * conversion metrics, sales velocity, and win/loss analysis.
 * 
 * Requirements: 7.3, 11.2
 */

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

export interface SalesVelocity {
  velocity_days: number
  avg_deal_size: number
  deals_in_pipeline: number
  daily_velocity: number
}

export interface WinLossAnalysis {
  won_count: number
  won_value: number
  lost_count: number
  lost_value: number
  in_progress_count: number
  in_progress_value: number
  total_deals: number
  win_rate: number
  loss_reasons: Array<{ reason: string; count: number; value: number }>
  trend: Array<{ period: string; won: number; lost: number }>
}

export interface CustomerMetrics {
  total_customers: number
  active_customers: number
  new_customers: number
  avg_customer_value: number
  segments: Array<{ segment: string; count: number }>
  top_customers: Array<{ name: string; order_count: number; revenue: number }>
}

export interface InteractionMetrics {
  total_interactions: number
  by_type: Array<{ type: string; count: number }>
  recent_interactions: Array<any>
}

export interface SupportMetrics {
  total_tickets: number
  open_tickets: number
  avg_resolution_time: number
  by_status: Array<{ status: string; count: number }>
  by_priority: Array<{ priority: string; count: number }>
}

export interface CRMTrend {
  date: string
  orders_count: number
  total_value: number
  new_customers: number
  interactions: number
}

/**
 * Service for CRM analytics and reporting
 */
export class CRMAnalyticsService extends BaseService<SalesOrderRow> {
  constructor(supabase: SupabaseClient) {
    super(supabase, 'sales_orders')
  }

  /**
   * Get sales pipeline by stage
   * Requirement 7.3: Display opportunities by stage with probability and value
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
      const stages = ['draft', 'confirmed', 'picking', 'packed', 'shipped', 'delivered', 'cancelled']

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
   * Requirement 11.2: Show conversion rate metrics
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
   * Calculate sales velocity metrics
   * Requirement 11.2: Track sales velocity
   */
  async getSalesVelocity(
    companyId: string,
    filters?: {
      start_date?: string
      end_date?: string
    }
  ): Promise<SalesVelocity> {
    try {
      let query = this.supabase
        .from('sales_orders')
        .select('order_date, created_at, total_amount, status')
        .eq('company_id', companyId)
        .in('status', ['delivered', 'shipped'])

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
          'Failed to fetch sales velocity data',
          { originalError: error }
        )
      }

      // Calculate average days to close
      let totalDays = 0
      let totalValue = 0
      let count = 0

      for (const order of data || []) {
        const createdDate = new Date(order.created_at)
        const orderDate = new Date(order.order_date)
        const daysDiff = Math.abs(
          (orderDate.getTime() - createdDate.getTime()) / (1000 * 60 * 60 * 24)
        )
        
        totalDays += daysDiff
        totalValue += order.total_amount || 0
        count++
      }

      const avgDays = count > 0 ? totalDays / count : 0
      const avgDealSize = count > 0 ? totalValue / count : 0

      // Get deals in pipeline
      const { count: pipelineCount } = await this.supabase
        .from('sales_orders')
        .select('*', { count: 'exact', head: true })
        .eq('company_id', companyId)
        .in('status', ['draft', 'confirmed', 'picking', 'packed'])

      // Calculate daily velocity (avg deal size * deals in pipeline / avg days to close)
      const dailyVelocity =
        avgDays > 0 ? (avgDealSize * (pipelineCount || 0)) / avgDays : 0

      return {
        velocity_days: Math.round(avgDays * 10) / 10,
        avg_deal_size: Math.round(avgDealSize),
        deals_in_pipeline: pipelineCount || 0,
        daily_velocity: Math.round(dailyVelocity),
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error calculating sales velocity',
        { originalError: error }
      )
    }
  }

  /**
   * Get win/loss analysis
   * Requirement 11.2: Implement win/loss analysis
   */
  async getWinLossAnalysis(
    companyId: string,
    filters?: {
      start_date?: string
      end_date?: string
    }
  ): Promise<WinLossAnalysis> {
    try {
      let query = this.supabase
        .from('sales_orders')
        .select('status, total_amount, order_date, notes')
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
          'Failed to fetch win/loss data',
          { originalError: error }
        )
      }

      let wonCount = 0
      let wonValue = 0
      let lostCount = 0
      let lostValue = 0
      let inProgressCount = 0
      let inProgressValue = 0

      const lossReasonMap = new Map<string, { count: number; value: number }>()
      const trendMap = new Map<string, { won: number; lost: number }>()

      for (const order of data || []) {
        const month = order.order_date.substring(0, 7) // YYYY-MM

        if (order.status === 'delivered') {
          wonCount++
          wonValue += order.total_amount || 0

          const trend = trendMap.get(month) || { won: 0, lost: 0 }
          trend.won++
          trendMap.set(month, trend)
        } else if (order.status === 'cancelled') {
          lostCount++
          lostValue += order.total_amount || 0

          const trend = trendMap.get(month) || { won: 0, lost: 0 }
          trend.lost++
          trendMap.set(month, trend)

          // Extract loss reason from notes (simplified)
          const reason = order.notes || 'Unknown'
          const reasonData = lossReasonMap.get(reason) || { count: 0, value: 0 }
          reasonData.count++
          reasonData.value += order.total_amount || 0
          lossReasonMap.set(reason, reasonData)
        } else {
          inProgressCount++
          inProgressValue += order.total_amount || 0
        }
      }

      const totalDeals = wonCount + lostCount
      const winRate = totalDeals > 0 ? (wonCount / totalDeals) * 100 : 0

      // Convert loss reasons to array and sort
      const lossReasons = Array.from(lossReasonMap.entries())
        .map(([reason, data]) => ({
          reason,
          count: data.count,
          value: Math.round(data.value),
        }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5)

      // Convert trend to array and sort
      const trend = Array.from(trendMap.entries())
        .map(([period, data]) => ({
          period,
          won: data.won,
          lost: data.lost,
        }))
        .sort((a, b) => a.period.localeCompare(b.period))

      return {
        won_count: wonCount,
        won_value: Math.round(wonValue),
        lost_count: lostCount,
        lost_value: Math.round(lostValue),
        in_progress_count: inProgressCount,
        in_progress_value: Math.round(inProgressValue),
        total_deals: totalDeals,
        win_rate: Math.round(winRate * 10) / 10,
        loss_reasons: lossReasons,
        trend,
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error calculating win/loss analysis',
        { originalError: error }
      )
    }
  }

  /**
   * Get customer metrics
   * Requirement 7.3: Track customer lifecycle
   */
  async getCustomerMetrics(
    companyId: string,
    filters?: {
      start_date?: string
      end_date?: string
    }
  ): Promise<CustomerMetrics> {
    try {
      // Get total and active customers
      const { data: customers, error: customersError } = await this.supabase
        .from('customers')
        .select('id, status, created_at, customer_type')
        .eq('company_id', companyId)

      if (customersError) throw customersError

      const totalCustomers = customers?.length || 0
      const activeCustomers = customers?.filter(c => c.status === 'active').length || 0

      // Get new customers in period
      let newCustomers = 0
      if (filters?.start_date) {
        newCustomers = customers?.filter(
          c => c.created_at >= filters.start_date!
        ).length || 0
      }

      // Get customer segments
      const segmentMap = new Map<string, number>()
      for (const customer of customers || []) {
        const segment = customer.customer_type || 'unknown'
        segmentMap.set(segment, (segmentMap.get(segment) || 0) + 1)
      }

      const segments = Array.from(segmentMap.entries()).map(([segment, count]) => ({
        segment,
        count,
      }))

      // Get top customers by revenue
      let orderQuery = this.supabase
        .from('sales_orders')
        .select(`
          customer_id,
          total_amount,
          customers!inner(name)
        `)
        .eq('company_id', companyId)
        .in('status', ['confirmed', 'shipped', 'delivered'])

      if (filters?.start_date) {
        orderQuery = orderQuery.gte('order_date', filters.start_date)
      }

      if (filters?.end_date) {
        orderQuery = orderQuery.lte('order_date', filters.end_date)
      }

      const { data: orders, error: ordersError } = await orderQuery

      if (ordersError) throw ordersError

      // Calculate customer revenue
      const customerRevenueMap = new Map<string, { name: string; revenue: number; count: number }>()
      
      for (const order of orders || []) {
        const customerId = order.customer_id
        const customerName = (order.customers as any)?.name || 'Unknown'
        const current = customerRevenueMap.get(customerId) || {
          name: customerName,
          revenue: 0,
          count: 0,
        }
        current.revenue += order.total_amount || 0
        current.count++
        customerRevenueMap.set(customerId, current)
      }

      const topCustomers = Array.from(customerRevenueMap.values())
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 10)
        .map(c => ({
          name: c.name,
          order_count: c.count,
          revenue: Math.round(c.revenue),
        }))

      const totalRevenue = Array.from(customerRevenueMap.values()).reduce(
        (sum, c) => sum + c.revenue,
        0
      )
      const avgCustomerValue = activeCustomers > 0 ? totalRevenue / activeCustomers : 0

      return {
        total_customers: totalCustomers,
        active_customers: activeCustomers,
        new_customers: newCustomers,
        avg_customer_value: Math.round(avgCustomerValue),
        segments,
        top_customers: topCustomers,
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching customer metrics',
        { originalError: error }
      )
    }
  }

  /**
   * Get interaction metrics
   * Requirement 7.3: Track customer interactions
   */
  async getInteractionMetrics(
    companyId: string,
    filters?: {
      start_date?: string
      end_date?: string
    }
  ): Promise<InteractionMetrics> {
    try {
      let query = this.supabase
        .from('customer_interactions')
        .select(`
          id,
          interaction_type,
          subject,
          interaction_date,
          customers!inner(company_id)
        `)
        .eq('customers.company_id', companyId)

      if (filters?.start_date) {
        query = query.gte('interaction_date', filters.start_date)
      }

      if (filters?.end_date) {
        query = query.lte('interaction_date', filters.end_date)
      }

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch interaction metrics',
          { originalError: error }
        )
      }

      const totalInteractions = data?.length || 0

      // Group by type
      const typeMap = new Map<string, number>()
      for (const interaction of data || []) {
        const type = interaction.interaction_type
        typeMap.set(type, (typeMap.get(type) || 0) + 1)
      }

      const byType = Array.from(typeMap.entries()).map(([type, count]) => ({
        type,
        count,
      }))

      // Get recent interactions
      const recentInteractions = (data || [])
        .sort((a, b) => b.interaction_date.localeCompare(a.interaction_date))
        .slice(0, 10)

      return {
        total_interactions: totalInteractions,
        by_type: byType,
        recent_interactions: recentInteractions,
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching interaction metrics',
        { originalError: error }
      )
    }
  }

  /**
   * Get support ticket metrics
   * Requirement 7.3: Track support tickets
   */
  async getSupportMetrics(
    companyId: string,
    filters?: {
      start_date?: string
      end_date?: string
    }
  ): Promise<SupportMetrics> {
    try {
      let query = this.supabase
        .from('support_tickets')
        .select(`
          id,
          status,
          priority,
          created_at,
          resolved_at,
          customers!inner(company_id)
        `)
        .eq('customers.company_id', companyId)

      if (filters?.start_date) {
        query = query.gte('created_at', filters.start_date)
      }

      if (filters?.end_date) {
        query = query.lte('created_at', filters.end_date)
      }

      const { data, error } = await query

      if (error) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to fetch support metrics',
          { originalError: error }
        )
      }

      const totalTickets = data?.length || 0
      const openTickets = data?.filter(t => t.status === 'open' || t.status === 'in_progress').length || 0

      // Calculate average resolution time
      let totalResolutionTime = 0
      let resolvedCount = 0

      for (const ticket of data || []) {
        if (ticket.resolved_at) {
          const createdDate = new Date(ticket.created_at)
          const resolvedDate = new Date(ticket.resolved_at)
          const hours = (resolvedDate.getTime() - createdDate.getTime()) / (1000 * 60 * 60)
          totalResolutionTime += hours
          resolvedCount++
        }
      }

      const avgResolutionTime = resolvedCount > 0 ? totalResolutionTime / resolvedCount : 0

      // Group by status
      const statusMap = new Map<string, number>()
      for (const ticket of data || []) {
        statusMap.set(ticket.status, (statusMap.get(ticket.status) || 0) + 1)
      }

      const byStatus = Array.from(statusMap.entries()).map(([status, count]) => ({
        status,
        count,
      }))

      // Group by priority
      const priorityMap = new Map<string, number>()
      for (const ticket of data || []) {
        priorityMap.set(ticket.priority, (priorityMap.get(ticket.priority) || 0) + 1)
      }

      const byPriority = Array.from(priorityMap.entries()).map(([priority, count]) => ({
        priority,
        count,
      }))

      return {
        total_tickets: totalTickets,
        open_tickets: openTickets,
        avg_resolution_time: Math.round(avgResolutionTime * 10) / 10,
        by_status: byStatus,
        by_priority: byPriority,
      }
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching support metrics',
        { originalError: error }
      )
    }
  }

  /**
   * Get CRM trends over time
   * Requirement 11.2: Display trends
   */
  async getCRMTrends(
    companyId: string,
    filters?: {
      start_date?: string
      end_date?: string
      granularity?: 'day' | 'week' | 'month'
    }
  ): Promise<CRMTrend[]> {
    try {
      const granularity = filters?.granularity || 'day'
      
      // Get sales orders
      let orderQuery = this.supabase
        .from('sales_orders')
        .select('order_date, total_amount')
        .eq('company_id', companyId)
        .in('status', ['confirmed', 'shipped', 'delivered'])

      if (filters?.start_date) {
        orderQuery = orderQuery.gte('order_date', filters.start_date)
      }

      if (filters?.end_date) {
        orderQuery = orderQuery.lte('order_date', filters.end_date)
      }

      const { data: orders, error: ordersError } = await orderQuery

      if (ordersError) throw ordersError

      // Get new customers
      let customerQuery = this.supabase
        .from('customers')
        .select('created_at')
        .eq('company_id', companyId)

      if (filters?.start_date) {
        customerQuery = customerQuery.gte('created_at', filters.start_date)
      }

      if (filters?.end_date) {
        customerQuery = customerQuery.lte('created_at', filters.end_date)
      }

      const { data: customers, error: customersError } = await customerQuery

      if (customersError) throw customersError

      // Get interactions
      let interactionQuery = this.supabase
        .from('customer_interactions')
        .select(`
          interaction_date,
          customers!inner(company_id)
        `)
        .eq('customers.company_id', companyId)

      if (filters?.start_date) {
        interactionQuery = interactionQuery.gte('interaction_date', filters.start_date)
      }

      if (filters?.end_date) {
        interactionQuery = interactionQuery.lte('interaction_date', filters.end_date)
      }

      const { data: interactions, error: interactionsError } = await interactionQuery

      if (interactionsError) throw interactionsError

      // Group by date
      const trendMap = new Map<string, {
        orders_count: number
        total_value: number
        new_customers: number
        interactions: number
      }>()

      for (const order of orders || []) {
        let dateKey = order.order_date

        if (granularity === 'week') {
          const date = new Date(order.order_date)
          const weekStart = new Date(date)
          weekStart.setDate(date.getDate() - date.getDay())
          dateKey = weekStart.toISOString().split('T')[0]
        } else if (granularity === 'month') {
          dateKey = order.order_date.substring(0, 7) // YYYY-MM
        }

        const current = trendMap.get(dateKey) || {
          orders_count: 0,
          total_value: 0,
          new_customers: 0,
          interactions: 0,
        }
        current.orders_count++
        current.total_value += order.total_amount || 0
        trendMap.set(dateKey, current)
      }

      for (const customer of customers || []) {
        let dateKey = customer.created_at.split('T')[0]

        if (granularity === 'week') {
          const date = new Date(customer.created_at)
          const weekStart = new Date(date)
          weekStart.setDate(date.getDate() - date.getDay())
          dateKey = weekStart.toISOString().split('T')[0]
        } else if (granularity === 'month') {
          dateKey = customer.created_at.substring(0, 7)
        }

        const current = trendMap.get(dateKey) || {
          orders_count: 0,
          total_value: 0,
          new_customers: 0,
          interactions: 0,
        }
        current.new_customers++
        trendMap.set(dateKey, current)
      }

      for (const interaction of interactions || []) {
        let dateKey = interaction.interaction_date

        if (granularity === 'week') {
          const date = new Date(interaction.interaction_date)
          const weekStart = new Date(date)
          weekStart.setDate(date.getDate() - date.getDay())
          dateKey = weekStart.toISOString().split('T')[0]
        } else if (granularity === 'month') {
          dateKey = interaction.interaction_date.substring(0, 7)
        }

        const current = trendMap.get(dateKey) || {
          orders_count: 0,
          total_value: 0,
          new_customers: 0,
          interactions: 0,
        }
        current.interactions++
        trendMap.set(dateKey, current)
      }

      const trends: CRMTrend[] = []
      for (const [date, data] of Array.from(trendMap.entries()).sort()) {
        trends.push({
          date,
          orders_count: data.orders_count,
          total_value: Math.round(data.total_value),
          new_customers: data.new_customers,
          interactions: data.interactions,
        })
      }

      return trends
    } catch (error) {
      if (error instanceof ApiError) throw error
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Unexpected error fetching CRM trends',
        { originalError: error }
      )
    }
  }
}
