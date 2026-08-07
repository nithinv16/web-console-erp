// @ts-nocheck
/**
 * Query Optimization Service
 * Provides utilities for database query optimization, monitoring, and maintenance
 */

import { createClient } from '@/lib/supabase'

export interface SlowQuery {
  query: string
  calls: number
  total_time: number
  mean_time: number
  max_time: number
}

export interface TableSize {
  table_name: string
  row_count: number
  total_size: string
  table_size: string
  indexes_size: string
}

export interface IndexUsage {
  table_name: string
  index_name: string
  index_scans: number
  rows_read: number
  rows_fetched: number
  index_size: string
}

export interface MissingIndex {
  table_name: string
  seq_scans: number
  seq_rows_read: number
  index_scans: number
  rows_in_table: number
  recommendation: string
}

export interface ConnectionStat {
  database: string
  username: string
  application_name: string
  client_addr: string
  state: string
  connection_count: number
  latest_connection: string
  latest_state_change: string
}

export class QueryOptimizationService {
  /**
   * Refresh all materialized views
   */
  static async refreshAllMaterializedViews(): Promise<string> {
    const supabase = createClient()
    
    const { data, error } = await supabase.rpc('refresh_all_materialized_views')
    
    if (error) {
      console.error('Error refreshing materialized views:', error)
      throw error
    }
    
    return data as string
  }

  /**
   * Refresh a specific materialized view
   */
  static async refreshMaterializedView(viewName: string): Promise<string> {
    const supabase = createClient()
    
    const { data, error } = await supabase.rpc('refresh_materialized_view', {
      view_name: viewName
    })
    
    if (error) {
      console.error(`Error refreshing materialized view ${viewName}:`, error)
      throw error
    }
    
    return data as string
  }

  /**
   * Get slow queries above a duration threshold
   */
  static async getSlowQueries(minDurationMs: number = 1000): Promise<SlowQuery[]> {
    const supabase = createClient()
    
    const { data, error } = await supabase.rpc('get_slow_queries', {
      min_duration_ms: minDurationMs
    })
    
    if (error) {
      console.error('Error getting slow queries:', error)
      throw error
    }
    
    return data as SlowQuery[]
  }

  /**
   * Get table sizes and row counts
   */
  static async getTableSizes(): Promise<TableSize[]> {
    const supabase = createClient()
    
    const { data, error } = await supabase.rpc('get_table_sizes')
    
    if (error) {
      console.error('Error getting table sizes:', error)
      throw error
    }
    
    return data as TableSize[]
  }

  /**
   * Get index usage statistics
   */
  static async getIndexUsage(): Promise<IndexUsage[]> {
    const supabase = createClient()
    
    const { data, error } = await supabase.rpc('get_index_usage')
    
    if (error) {
      console.error('Error getting index usage:', error)
      throw error
    }
    
    return data as IndexUsage[]
  }

  /**
   * Find tables that might benefit from additional indexes
   */
  static async findMissingIndexes(): Promise<MissingIndex[]> {
    const supabase = createClient()
    
    const { data, error } = await supabase.rpc('find_missing_indexes')
    
    if (error) {
      console.error('Error finding missing indexes:', error)
      throw error
    }
    
    return data as MissingIndex[]
  }

  /**
   * Perform database maintenance (VACUUM ANALYZE)
   */
  static async performDatabaseMaintenance(): Promise<string> {
    const supabase = createClient()
    
    const { data, error } = await supabase.rpc('perform_database_maintenance')
    
    if (error) {
      console.error('Error performing database maintenance:', error)
      throw error
    }
    
    return data as string
  }

  /**
   * Get connection statistics
   */
  static async getConnectionStats(): Promise<ConnectionStat[]> {
    const supabase = createClient()
    
    const { data, error } = await supabase
      .from('connection_stats')
      .select('*')
    
    if (error) {
      console.error('Error getting connection stats:', error)
      throw error
    }
    
    return data as ConnectionStat[]
  }

  /**
   * Get inventory valuation from materialized view
   */
  static async getInventoryValuation(companyId: string, warehouseId?: string) {
    const supabase = createClient()
    
    let query = supabase
      .from('mv_inventory_valuation')
      .select('*')
      .eq('company_id', companyId)
    
    if (warehouseId) {
      query = query.eq('warehouse_id', warehouseId)
    }
    
    const { data, error } = await query.order('total_value', { ascending: false })
    
    if (error) {
      console.error('Error getting inventory valuation:', error)
      throw error
    }
    
    return data
  }

  /**
   * Get sales analytics from materialized view
   */
  static async getSalesAnalytics(
    companyId: string,
    startMonth?: string,
    endMonth?: string
  ) {
    const supabase = createClient()
    
    let query = supabase
      .from('mv_sales_analytics')
      .select('*')
      .eq('company_id', companyId)
    
    if (startMonth) {
      query = query.gte('month', startMonth)
    }
    
    if (endMonth) {
      query = query.lte('month', endMonth)
    }
    
    const { data, error } = await query.order('month', { ascending: false })
    
    if (error) {
      console.error('Error getting sales analytics:', error)
      throw error
    }
    
    return data
  }

  /**
   * Get purchase analytics from materialized view
   */
  static async getPurchaseAnalytics(
    companyId: string,
    startMonth?: string,
    endMonth?: string
  ) {
    const supabase = createClient()
    
    let query = supabase
      .from('mv_purchase_analytics')
      .select('*')
      .eq('company_id', companyId)
    
    if (startMonth) {
      query = query.gte('month', startMonth)
    }
    
    if (endMonth) {
      query = query.lte('month', endMonth)
    }
    
    const { data, error } = await query.order('month', { ascending: false })
    
    if (error) {
      console.error('Error getting purchase analytics:', error)
      throw error
    }
    
    return data
  }

  /**
   * Get product performance from materialized view
   */
  static async getProductPerformance(
    companyId: string,
    startMonth?: string,
    endMonth?: string
  ) {
    const supabase = createClient()
    
    let query = supabase
      .from('mv_product_performance')
      .select('*')
      .eq('company_id', companyId)
    
    if (startMonth) {
      query = query.gte('month', startMonth)
    }
    
    if (endMonth) {
      query = query.lte('month', endMonth)
    }
    
    const { data, error } = await query.order('total_revenue', { ascending: false })
    
    if (error) {
      console.error('Error getting product performance:', error)
      throw error
    }
    
    return data
  }

  /**
   * Get customer aging from materialized view
   */
  static async getCustomerAging(companyId: string) {
    const supabase = createClient()
    
    const { data, error } = await supabase
      .from('mv_customer_aging')
      .select('*')
      .eq('company_id', companyId)
      .order('total_outstanding', { ascending: false })
    
    if (error) {
      console.error('Error getting customer aging:', error)
      throw error
    }
    
    return data
  }

  /**
   * Schedule materialized view refresh
   * This should be called periodically (e.g., via cron job or scheduled task)
   */
  static async scheduleViewRefresh(viewName?: string): Promise<void> {
    try {
      if (viewName) {
        await this.refreshMaterializedView(viewName)
        console.log(`Refreshed materialized view: ${viewName}`)
      } else {
        await this.refreshAllMaterializedViews()
        console.log('Refreshed all materialized views')
      }
    } catch (error) {
      console.error('Error in scheduled view refresh:', error)
      throw error
    }
  }

  /**
   * Get optimization recommendations
   */
  static async getOptimizationRecommendations(): Promise<{
    slowQueries: SlowQuery[]
    missingIndexes: MissingIndex[]
    unusedIndexes: IndexUsage[]
    largestTables: TableSize[]
  }> {
    const [slowQueries, missingIndexes, indexUsage, tableSizes] = await Promise.all([
      this.getSlowQueries(1000),
      this.findMissingIndexes(),
      this.getIndexUsage(),
      this.getTableSizes()
    ])

    // Find unused indexes (scans = 0 and size > 1MB)
    const unusedIndexes = indexUsage.filter(
      idx => idx.index_scans === 0 && parseInt(idx.index_size) > 1024 * 1024
    )

    // Get top 10 largest tables
    const largestTables = tableSizes.slice(0, 10)

    return {
      slowQueries: slowQueries.slice(0, 10),
      missingIndexes: missingIndexes.filter(idx => idx.recommendation !== 'OK'),
      unusedIndexes: unusedIndexes.slice(0, 10),
      largestTables
    }
  }
}
