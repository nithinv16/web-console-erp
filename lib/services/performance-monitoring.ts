// @ts-nocheck
/**
 * Performance Monitoring Service
 * 
 * Comprehensive performance monitoring system for tracking application performance,
 * slow queries, API response times, and system health metrics.
 */

import { createClient } from '@/lib/supabase'

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface PerformanceMetric {
  id?: string
  metric_type: 'page_load' | 'api_call' | 'database_query' | 'render_time' | 'memory_usage' | 'custom'
  metric_name: string
  value: number
  unit: 'ms' | 'mb' | 'count' | 'percentage'
  metadata?: Record<string, any>
  user_id?: string
  session_id?: string
  url?: string
  user_agent?: string
  timestamp?: string
  company_id?: string
}

export interface SlowQueryLog {
  id?: string
  query: string
  duration_ms: number
  table_name?: string
  operation_type?: 'SELECT' | 'INSERT' | 'UPDATE' | 'DELETE'
  row_count?: number
  user_id?: string
  company_id?: string
  timestamp?: string
  stack_trace?: string
}

export interface PerformanceAlert {
  id?: string
  alert_type: 'slow_query' | 'high_memory' | 'slow_page_load' | 'high_error_rate' | 'api_degradation'
  severity: 'low' | 'medium' | 'high' | 'critical'
  message: string
  metric_value: number
  threshold_value: number
  metadata?: Record<string, any>
  resolved: boolean
  resolved_at?: string
  timestamp?: string
  company_id?: string
}

export interface PerformanceThreshold {
  metric_type: string
  warning_threshold: number
  critical_threshold: number
  enabled: boolean
}

export interface SessionRecording {
  id?: string
  session_id: string
  user_id?: string
  company_id?: string
  started_at: string
  ended_at?: string
  duration_ms?: number
  page_views: number
  interactions: number
  errors: number
  metadata?: Record<string, any>
}

export interface PerformanceSummary {
  avgPageLoadTime: number
  avgApiResponseTime: number
  avgDatabaseQueryTime: number
  slowQueriesCount: number
  activeAlertsCount: number
  memoryUsageAvg: number
  errorRate: number
  totalSessions: number
}

// ============================================================================
// Performance Monitoring Service
// ============================================================================

export class PerformanceMonitoringService {
  private static thresholds: Map<string, PerformanceThreshold> = new Map([
    ['page_load', { metric_type: 'page_load', warning_threshold: 2000, critical_threshold: 5000, enabled: true }],
    ['api_call', { metric_type: 'api_call', warning_threshold: 1000, critical_threshold: 3000, enabled: true }],
    ['database_query', { metric_type: 'database_query', warning_threshold: 500, critical_threshold: 2000, enabled: true }],
    ['memory_usage', { metric_type: 'memory_usage', warning_threshold: 80, critical_threshold: 95, enabled: true }],
    ['error_rate', { metric_type: 'error_rate', warning_threshold: 5, critical_threshold: 10, enabled: true }],
  ])

  // ============================================================================
  // Metric Collection
  // ============================================================================

  /**
   * Record a performance metric
   */
  static async recordMetric(metric: PerformanceMetric): Promise<void> {
    try {
      const supabase = createClient()
      
      const { error } = await supabase
        .from('performance_metrics')
        .insert({
          ...metric,
          timestamp: metric.timestamp || new Date().toISOString()
        })
      
      if (error) {
        console.error('Error recording performance metric:', error)
        return
      }

      // Check if metric exceeds thresholds
      await this.checkThresholds(metric)
    } catch (error) {
      console.error('Error in recordMetric:', error)
    }
  }

  /**
   * Record multiple metrics in batch
   */
  static async recordMetricsBatch(metrics: PerformanceMetric[]): Promise<void> {
    try {
      const supabase = createClient()
      
      const metricsWithTimestamp = metrics.map(m => ({
        ...m,
        timestamp: m.timestamp || new Date().toISOString()
      }))
      
      const { error } = await supabase
        .from('performance_metrics')
        .insert(metricsWithTimestamp)
      
      if (error) {
        console.error('Error recording metrics batch:', error)
      }
    } catch (error) {
      console.error('Error in recordMetricsBatch:', error)
    }
  }

  /**
   * Record page load time
   */
  static async recordPageLoad(
    pageName: string,
    loadTime: number,
    metadata?: Record<string, any>
  ): Promise<void> {
    await this.recordMetric({
      metric_type: 'page_load',
      metric_name: pageName,
      value: loadTime,
      unit: 'ms',
      metadata,
      url: typeof window !== 'undefined' ? window.location.href : undefined,
      user_agent: typeof navigator !== 'undefined' ? navigator.userAgent : undefined
    })
  }

  /**
   * Record API call performance
   */
  static async recordApiCall(
    endpoint: string,
    duration: number,
    statusCode: number,
    metadata?: Record<string, any>
  ): Promise<void> {
    await this.recordMetric({
      metric_type: 'api_call',
      metric_name: endpoint,
      value: duration,
      unit: 'ms',
      metadata: {
        ...metadata,
        statusCode
      }
    })
  }

  /**
   * Record database query performance
   */
  static async recordDatabaseQuery(
    queryName: string,
    duration: number,
    metadata?: Record<string, any>
  ): Promise<void> {
    await this.recordMetric({
      metric_type: 'database_query',
      metric_name: queryName,
      value: duration,
      unit: 'ms',
      metadata
    })
  }

  /**
   * Record component render time
   */
  static async recordRenderTime(
    componentName: string,
    renderTime: number,
    metadata?: Record<string, any>
  ): Promise<void> {
    await this.recordMetric({
      metric_type: 'render_time',
      metric_name: componentName,
      value: renderTime,
      unit: 'ms',
      metadata
    })
  }

  /**
   * Record memory usage
   */
  static async recordMemoryUsage(
    usedMemoryMB: number,
    metadata?: Record<string, any>
  ): Promise<void> {
    await this.recordMetric({
      metric_type: 'memory_usage',
      metric_name: 'heap_usage',
      value: usedMemoryMB,
      unit: 'mb',
      metadata
    })
  }

  // ============================================================================
  // Slow Query Logging
  // ============================================================================

  /**
   * Log a slow query
   */
  static async logSlowQuery(query: SlowQueryLog): Promise<void> {
    try {
      const supabase = createClient()
      
      const { error } = await supabase
        .from('slow_query_logs')
        .insert({
          ...query,
          timestamp: query.timestamp || new Date().toISOString()
        })
      
      if (error) {
        console.error('Error logging slow query:', error)
        return
      }

      // Create alert if query is critically slow
      const threshold = this.thresholds.get('database_query')
      if (threshold && query.duration_ms > threshold.critical_threshold) {
        await this.createAlert({
          alert_type: 'slow_query',
          severity: 'critical',
          message: `Critical slow query detected: ${query.query.substring(0, 100)}...`,
          metric_value: query.duration_ms,
          threshold_value: threshold.critical_threshold,
          metadata: {
            query: query.query,
            table_name: query.table_name,
            operation_type: query.operation_type
          },
          resolved: false,
          company_id: query.company_id
        })
      }
    } catch (error) {
      console.error('Error in logSlowQuery:', error)
    }
  }

  /**
   * Get slow queries within a time range
   */
  static async getSlowQueries(
    startDate: string,
    endDate: string,
    minDuration?: number
  ): Promise<SlowQueryLog[]> {
    const supabase = createClient()
    
    let query = supabase
      .from('slow_query_logs')
      .select('*')
      .gte('timestamp', startDate)
      .lte('timestamp', endDate)
    
    if (minDuration) {
      query = query.gte('duration_ms', minDuration)
    }
    
    const { data, error } = await query.order('duration_ms', { ascending: false })
    
    if (error) {
      console.error('Error getting slow queries:', error)
      throw error
    }
    
    return data as SlowQueryLog[]
  }

  /**
   * Get slow query statistics
   */
  static async getSlowQueryStats(
    startDate: string,
    endDate: string
  ): Promise<{
    totalQueries: number
    avgDuration: number
    maxDuration: number
    byTable: Record<string, number>
    byOperation: Record<string, number>
  }> {
    const queries = await this.getSlowQueries(startDate, endDate)
    
    const stats = {
      totalQueries: queries.length,
      avgDuration: queries.reduce((sum, q) => sum + q.duration_ms, 0) / queries.length || 0,
      maxDuration: Math.max(...queries.map(q => q.duration_ms), 0),
      byTable: {} as Record<string, number>,
      byOperation: {} as Record<string, number>
    }
    
    queries.forEach(q => {
      if (q.table_name) {
        stats.byTable[q.table_name] = (stats.byTable[q.table_name] || 0) + 1
      }
      if (q.operation_type) {
        stats.byOperation[q.operation_type] = (stats.byOperation[q.operation_type] || 0) + 1
      }
    })
    
    return stats
  }

  // ============================================================================
  // Performance Alerts
  // ============================================================================

  /**
   * Create a performance alert
   */
  static async createAlert(alert: PerformanceAlert): Promise<void> {
    try {
      const supabase = createClient()
      
      const { error } = await supabase
        .from('performance_alerts')
        .insert({
          ...alert,
          timestamp: alert.timestamp || new Date().toISOString()
        })
      
      if (error) {
        console.error('Error creating performance alert:', error)
      }
    } catch (error) {
      console.error('Error in createAlert:', error)
    }
  }

  /**
   * Get active alerts
   */
  static async getActiveAlerts(companyId?: string): Promise<PerformanceAlert[]> {
    const supabase = createClient()
    
    let query = supabase
      .from('performance_alerts')
      .select('*')
      .eq('resolved', false)
    
    if (companyId) {
      query = query.eq('company_id', companyId)
    }
    
    const { data, error } = await query.order('timestamp', { ascending: false })
    
    if (error) {
      console.error('Error getting active alerts:', error)
      throw error
    }
    
    return data as PerformanceAlert[]
  }

  /**
   * Resolve an alert
   */
  static async resolveAlert(alertId: string): Promise<void> {
    const supabase = createClient()
    
    const { error } = await supabase
      .from('performance_alerts')
      .update({
        resolved: true,
        resolved_at: new Date().toISOString()
      })
      .eq('id', alertId)
    
    if (error) {
      console.error('Error resolving alert:', error)
      throw error
    }
  }

  /**
   * Check if metric exceeds thresholds
   */
  private static async checkThresholds(metric: PerformanceMetric): Promise<void> {
    const threshold = this.thresholds.get(metric.metric_type)
    
    if (!threshold || !threshold.enabled) {
      return
    }
    
    let severity: 'low' | 'medium' | 'high' | 'critical' | null = null
    let thresholdValue = 0
    
    if (metric.value > threshold.critical_threshold) {
      severity = 'critical'
      thresholdValue = threshold.critical_threshold
    } else if (metric.value > threshold.warning_threshold) {
      severity = 'high'
      thresholdValue = threshold.warning_threshold
    }
    
    if (severity) {
      await this.createAlert({
        alert_type: metric.metric_type === 'page_load' ? 'slow_page_load' :
                    metric.metric_type === 'api_call' ? 'api_degradation' :
                    metric.metric_type === 'database_query' ? 'slow_query' :
                    metric.metric_type === 'memory_usage' ? 'high_memory' : 'high_error_rate',
        severity,
        message: `${metric.metric_type} threshold exceeded for ${metric.metric_name}`,
        metric_value: metric.value,
        threshold_value: thresholdValue,
        metadata: metric.metadata,
        resolved: false,
        company_id: metric.company_id
      })
    }
  }

  // ============================================================================
  // Performance Metrics Retrieval
  // ============================================================================

  /**
   * Get performance metrics within a time range
   */
  static async getMetrics(
    startDate: string,
    endDate: string,
    metricType?: string,
    companyId?: string
  ): Promise<PerformanceMetric[]> {
    const supabase = createClient()
    
    let query = supabase
      .from('performance_metrics')
      .select('*')
      .gte('timestamp', startDate)
      .lte('timestamp', endDate)
    
    if (metricType) {
      query = query.eq('metric_type', metricType)
    }
    
    if (companyId) {
      query = query.eq('company_id', companyId)
    }
    
    const { data, error } = await query.order('timestamp', { ascending: false })
    
    if (error) {
      console.error('Error getting metrics:', error)
      throw error
    }
    
    return data as PerformanceMetric[]
  }

  /**
   * Get performance summary
   */
  static async getPerformanceSummary(
    startDate: string,
    endDate: string,
    companyId?: string
  ): Promise<PerformanceSummary> {
    const metrics = await this.getMetrics(startDate, endDate, undefined, companyId)
    const slowQueries = await this.getSlowQueries(startDate, endDate)
    const activeAlerts = await this.getActiveAlerts(companyId)
    
    const pageLoadMetrics = metrics.filter(m => m.metric_type === 'page_load')
    const apiMetrics = metrics.filter(m => m.metric_type === 'api_call')
    const dbMetrics = metrics.filter(m => m.metric_type === 'database_query')
    const memoryMetrics = metrics.filter(m => m.metric_type === 'memory_usage')
    
    return {
      avgPageLoadTime: pageLoadMetrics.reduce((sum, m) => sum + m.value, 0) / pageLoadMetrics.length || 0,
      avgApiResponseTime: apiMetrics.reduce((sum, m) => sum + m.value, 0) / apiMetrics.length || 0,
      avgDatabaseQueryTime: dbMetrics.reduce((sum, m) => sum + m.value, 0) / dbMetrics.length || 0,
      slowQueriesCount: slowQueries.length,
      activeAlertsCount: activeAlerts.length,
      memoryUsageAvg: memoryMetrics.reduce((sum, m) => sum + m.value, 0) / memoryMetrics.length || 0,
      errorRate: 0, // TODO: Calculate from error logs
      totalSessions: new Set(metrics.map(m => m.session_id).filter(Boolean)).size
    }
  }

  /**
   * Get metrics grouped by time period
   */
  static async getMetricsTrend(
    startDate: string,
    endDate: string,
    metricType: string,
    groupBy: 'hour' | 'day' | 'week' = 'day',
    companyId?: string
  ): Promise<Array<{ period: string; avgValue: number; maxValue: number; count: number }>> {
    const metrics = await this.getMetrics(startDate, endDate, metricType, companyId)
    
    const grouped = new Map<string, number[]>()
    
    metrics.forEach(metric => {
      const date = new Date(metric.timestamp!)
      let period: string
      
      if (groupBy === 'hour') {
        period = date.toISOString().substring(0, 13) + ':00:00'
      } else if (groupBy === 'day') {
        period = date.toISOString().substring(0, 10)
      } else {
        const weekStart = new Date(date)
        weekStart.setDate(date.getDate() - date.getDay())
        period = weekStart.toISOString().substring(0, 10)
      }
      
      if (!grouped.has(period)) {
        grouped.set(period, [])
      }
      grouped.get(period)!.push(metric.value)
    })
    
    return Array.from(grouped.entries()).map(([period, values]) => ({
      period,
      avgValue: values.reduce((sum, v) => sum + v, 0) / values.length,
      maxValue: Math.max(...values),
      count: values.length
    })).sort((a, b) => a.period.localeCompare(b.period))
  }

  // ============================================================================
  // Session Recording
  // ============================================================================

  /**
   * Start a session recording
   */
  static async startSession(
    sessionId: string,
    userId?: string,
    companyId?: string,
    metadata?: Record<string, any>
  ): Promise<void> {
    try {
      const supabase = createClient()
      
      const { error } = await supabase
        .from('session_recordings')
        .insert({
          session_id: sessionId,
          user_id: userId,
          company_id: companyId,
          started_at: new Date().toISOString(),
          page_views: 0,
          interactions: 0,
          errors: 0,
          metadata
        })
      
      if (error) {
        console.error('Error starting session:', error)
      }
    } catch (error) {
      console.error('Error in startSession:', error)
    }
  }

  /**
   * Update session recording
   */
  static async updateSession(
    sessionId: string,
    updates: Partial<SessionRecording>
  ): Promise<void> {
    try {
      const supabase = createClient()
      
      const { error } = await supabase
        .from('session_recordings')
        .update(updates)
        .eq('session_id', sessionId)
      
      if (error) {
        console.error('Error updating session:', error)
      }
    } catch (error) {
      console.error('Error in updateSession:', error)
    }
  }

  /**
   * End a session recording
   */
  static async endSession(sessionId: string): Promise<void> {
    try {
      const supabase = createClient()
      
      // Get session start time
      const { data: session } = await supabase
        .from('session_recordings')
        .select('started_at')
        .eq('session_id', sessionId)
        .single()
      
      if (session) {
        const endTime = new Date()
        const startTime = new Date(session.started_at)
        const durationMs = endTime.getTime() - startTime.getTime()
        
        await supabase
          .from('session_recordings')
          .update({
            ended_at: endTime.toISOString(),
            duration_ms: durationMs
          })
          .eq('session_id', sessionId)
      }
    } catch (error) {
      console.error('Error in endSession:', error)
    }
  }

  /**
   * Get session recordings
   */
  static async getSessions(
    startDate: string,
    endDate: string,
    userId?: string,
    companyId?: string
  ): Promise<SessionRecording[]> {
    const supabase = createClient()
    
    let query = supabase
      .from('session_recordings')
      .select('*')
      .gte('started_at', startDate)
      .lte('started_at', endDate)
    
    if (userId) {
      query = query.eq('user_id', userId)
    }
    
    if (companyId) {
      query = query.eq('company_id', companyId)
    }
    
    const { data, error } = await query.order('started_at', { ascending: false })
    
    if (error) {
      console.error('Error getting sessions:', error)
      throw error
    }
    
    return data as SessionRecording[]
  }

  // ============================================================================
  // Threshold Management
  // ============================================================================

  /**
   * Update performance threshold
   */
  static updateThreshold(
    metricType: string,
    threshold: Partial<PerformanceThreshold>
  ): void {
    const existing = this.thresholds.get(metricType)
    if (existing) {
      this.thresholds.set(metricType, { ...existing, ...threshold })
    }
  }

  /**
   * Get all thresholds
   */
  static getThresholds(): Map<string, PerformanceThreshold> {
    return new Map(this.thresholds)
  }

  // ============================================================================
  // Utility Methods
  // ============================================================================

  /**
   * Clear old metrics (for maintenance)
   */
  static async clearOldMetrics(daysToKeep: number = 30): Promise<void> {
    const supabase = createClient()
    const cutoffDate = new Date()
    cutoffDate.setDate(cutoffDate.getDate() - daysToKeep)
    
    await Promise.all([
      supabase
        .from('performance_metrics')
        .delete()
        .lt('timestamp', cutoffDate.toISOString()),
      
      supabase
        .from('slow_query_logs')
        .delete()
        .lt('timestamp', cutoffDate.toISOString()),
      
      supabase
        .from('session_recordings')
        .delete()
        .lt('started_at', cutoffDate.toISOString())
    ])
  }
}
