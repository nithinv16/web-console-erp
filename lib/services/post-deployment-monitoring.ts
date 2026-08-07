// @ts-nocheck
/**
 * Post-Deployment Monitoring Service
 * 
 * Comprehensive monitoring system for tracking application health,
 * user adoption, error rates, and system performance after deployment.
 */

import { createClient } from '@/lib/supabase'
import { PerformanceMonitoringService } from './performance-monitoring'

// ============================================================================
// Types and Interfaces
// ============================================================================

export interface ErrorLog {
  id?: string
  error_type: 'client' | 'server' | 'database' | 'api' | 'network'
  error_message: string
  error_stack?: string
  severity: 'low' | 'medium' | 'high' | 'critical'
  url?: string
  user_id?: string
  company_id?: string
  user_agent?: string
  metadata?: Record<string, any>
  timestamp?: string
  resolved: boolean
}

export interface UserAdoptionMetric {
  id?: string
  metric_type: 'daily_active_users' | 'weekly_active_users' | 'monthly_active_users' | 
                'new_users' | 'returning_users' | 'feature_usage' | 'session_duration'
  metric_value: number
  date: string
  company_id?: string
  metadata?: Record<string, any>
}

export interface FeatureUsage {
  feature_name: string
  usage_count: number
  unique_users: number
  avg_time_spent: number
  last_used: string
}

export interface SystemHealthMetric {
  id?: string
  metric_name: string
  metric_value: number
  status: 'healthy' | 'warning' | 'critical'
  threshold_warning: number
  threshold_critical: number
  timestamp?: string
  metadata?: Record<string, any>
}

export interface DeploymentMetric {
  deployment_id: string
  deployment_date: string
  version: string
  error_rate_before: number
  error_rate_after: number
  avg_response_time_before: number
  avg_response_time_after: number
  user_satisfaction_before?: number
  user_satisfaction_after?: number
  rollback_required: boolean
}

export interface UserFeedback {
  id?: string
  user_id?: string
  company_id?: string
  feedback_type: 'bug' | 'feature_request' | 'improvement' | 'praise' | 'complaint'
  category?: string
  title: string
  description: string
  priority: 'low' | 'medium' | 'high' | 'critical'
  status: 'new' | 'acknowledged' | 'in_progress' | 'resolved' | 'closed'
  assigned_to?: string
  created_at?: string
  resolved_at?: string
  metadata?: Record<string, any>
}

export interface MonitoringDashboard {
  errorRate: number
  errorTrend: 'increasing' | 'decreasing' | 'stable'
  avgResponseTime: number
  responseTrend: 'improving' | 'degrading' | 'stable'
  activeUsers: {
    daily: number
    weekly: number
    monthly: number
  }
  userGrowth: number
  topErrors: Array<{ message: string; count: number }>
  slowestEndpoints: Array<{ endpoint: string; avgTime: number }>
  systemHealth: {
    database: 'healthy' | 'warning' | 'critical'
    api: 'healthy' | 'warning' | 'critical'
    storage: 'healthy' | 'warning' | 'critical'
  }
  featureAdoption: FeatureUsage[]
}

// ============================================================================
// Post-Deployment Monitoring Service
// ============================================================================

export class PostDeploymentMonitoringService {
  
  // ============================================================================
  // Error Tracking
  // ============================================================================

  /**
   * Log an error
   */
  static async logError(error: ErrorLog): Promise<void> {
    try {
      const supabase = createClient()
      
      const { error: dbError } = await supabase
        .from('error_logs')
        .insert({
          ...error,
          timestamp: error.timestamp || new Date().toISOString(),
          resolved: false
        })
      
      if (dbError) {
        console.error('Error logging error:', dbError)
        return
      }

      // Send alert for critical errors
      if (error.severity === 'critical') {
        await this.sendCriticalErrorAlert(error)
      }
    } catch (err) {
      console.error('Error in logError:', err)
    }
  }

  /**
   * Get error rate for a time period
   */
  static async getErrorRate(
    startDate: string,
    endDate: string,
    companyId?: string
  ): Promise<{
    totalErrors: number
    errorRate: number
    byType: Record<string, number>
    bySeverity: Record<string, number>
    trend: 'increasing' | 'decreasing' | 'stable'
  }> {
    const supabase = createClient()
    
    let query = supabase
      .from('error_logs')
      .select('*')
      .gte('timestamp', startDate)
      .lte('timestamp', endDate)
    
    if (companyId) {
      query = query.eq('company_id', companyId)
    }
    
    const { data: errors, error } = await query
    
    if (error) {
      console.error('Error getting error rate:', error)
      throw error
    }

    // Calculate total requests (from performance metrics)
    const metrics = await PerformanceMonitoringService.getMetrics(
      startDate,
      endDate,
      'api_call',
      companyId
    )
    
    const totalRequests = metrics.length
    const totalErrors = errors?.length || 0
    const errorRate = totalRequests > 0 ? (totalErrors / totalRequests) * 100 : 0

    // Group by type and severity
    const byType: Record<string, number> = {}
    const bySeverity: Record<string, number> = {}
    
    errors?.forEach(err => {
      byType[err.error_type] = (byType[err.error_type] || 0) + 1
      bySeverity[err.severity] = (bySeverity[err.severity] || 0) + 1
    })

    // Calculate trend (compare with previous period)
    const periodDuration = new Date(endDate).getTime() - new Date(startDate).getTime()
    const previousStart = new Date(new Date(startDate).getTime() - periodDuration).toISOString()
    const previousEnd = startDate
    
    const previousErrors = await this.getErrorCount(previousStart, previousEnd, companyId)
    const trend = totalErrors > previousErrors * 1.1 ? 'increasing' :
                  totalErrors < previousErrors * 0.9 ? 'decreasing' : 'stable'

    return {
      totalErrors,
      errorRate,
      byType,
      bySeverity,
      trend
    }
  }

  /**
   * Get error count for a period
   */
  private static async getErrorCount(
    startDate: string,
    endDate: string,
    companyId?: string
  ): Promise<number> {
    const supabase = createClient()
    
    let query = supabase
      .from('error_logs')
      .select('id', { count: 'exact', head: true })
      .gte('timestamp', startDate)
      .lte('timestamp', endDate)
    
    if (companyId) {
      query = query.eq('company_id', companyId)
    }
    
    const { count } = await query
    return count || 0
  }

  /**
   * Get top errors
   */
  static async getTopErrors(
    startDate: string,
    endDate: string,
    limit: number = 10,
    companyId?: string
  ): Promise<Array<{ message: string; count: number; severity: string }>> {
    const supabase = createClient()
    
    let query = supabase
      .from('error_logs')
      .select('error_message, severity')
      .gte('timestamp', startDate)
      .lte('timestamp', endDate)
    
    if (companyId) {
      query = query.eq('company_id', companyId)
    }
    
    const { data: errors } = await query
    
    if (!errors) return []

    // Group and count errors
    const errorCounts = new Map<string, { count: number; severity: string }>()
    
    errors.forEach(err => {
      const existing = errorCounts.get(err.error_message)
      if (existing) {
        existing.count++
      } else {
        errorCounts.set(err.error_message, { count: 1, severity: err.severity })
      }
    })

    // Sort by count and return top N
    return Array.from(errorCounts.entries())
      .map(([message, data]) => ({ message, ...data }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit)
  }

  /**
   * Resolve an error
   */
  static async resolveError(errorId: string): Promise<void> {
    const supabase = createClient()
    
    const { error } = await supabase
      .from('error_logs')
      .update({ resolved: true })
      .eq('id', errorId)
    
    if (error) {
      console.error('Error resolving error:', error)
      throw error
    }
  }

  // ============================================================================
  // User Adoption Tracking
  // ============================================================================

  /**
   * Track user adoption metric
   */
  static async trackAdoptionMetric(metric: UserAdoptionMetric): Promise<void> {
    try {
      const supabase = createClient()
      
      const { error } = await supabase
        .from('user_adoption_metrics')
        .insert(metric)
      
      if (error) {
        console.error('Error tracking adoption metric:', error)
      }
    } catch (err) {
      console.error('Error in trackAdoptionMetric:', err)
    }
  }

  /**
   * Get active users count
   */
  static async getActiveUsers(
    period: 'daily' | 'weekly' | 'monthly',
    date: string,
    companyId?: string
  ): Promise<number> {
    const supabase = createClient()
    
    const endDate = new Date(date)
    const startDate = new Date(date)
    
    if (period === 'daily') {
      startDate.setDate(startDate.getDate() - 1)
    } else if (period === 'weekly') {
      startDate.setDate(startDate.getDate() - 7)
    } else {
      startDate.setMonth(startDate.getMonth() - 1)
    }

    let query = supabase
      .from('erp_audit_logs')
      .select('user_id', { count: 'exact' })
      .gte('created_at', startDate.toISOString())
      .lte('created_at', endDate.toISOString())
    
    if (companyId) {
      query = query.eq('company_id', companyId)
    }

    const { data } = await query
    
    // Count unique users
    const uniqueUsers = new Set(data?.map(log => log.user_id))
    return uniqueUsers.size
  }

  /**
   * Get user growth rate
   */
  static async getUserGrowth(
    startDate: string,
    endDate: string,
    companyId?: string
  ): Promise<{
    newUsers: number
    totalUsers: number
    growthRate: number
  }> {
    const supabase = createClient()
    
    // Get new users in period
    let newUsersQuery = supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .gte('created_at', startDate)
      .lte('created_at', endDate)
    
    if (companyId) {
      newUsersQuery = newUsersQuery.eq('company_id', companyId)
    }
    
    const { count: newUsers } = await newUsersQuery

    // Get total users
    let totalUsersQuery = supabase
      .from('profiles')
      .select('id', { count: 'exact', head: true })
      .lte('created_at', endDate)
    
    if (companyId) {
      totalUsersQuery = totalUsersQuery.eq('company_id', companyId)
    }
    
    const { count: totalUsers } = await totalUsersQuery

    // Calculate growth rate
    const previousTotal = (totalUsers || 0) - (newUsers || 0)
    const growthRate = previousTotal > 0 ? ((newUsers || 0) / previousTotal) * 100 : 0

    return {
      newUsers: newUsers || 0,
      totalUsers: totalUsers || 0,
      growthRate
    }
  }

  /**
   * Track feature usage
   */
  static async trackFeatureUsage(
    featureName: string,
    userId?: string,
    companyId?: string,
    timeSpent?: number
  ): Promise<void> {
    try {
      const supabase = createClient()
      
      const { error } = await supabase
        .from('feature_usage_logs')
        .insert({
          feature_name: featureName,
          user_id: userId,
          company_id: companyId,
          time_spent_ms: timeSpent,
          timestamp: new Date().toISOString()
        })
      
      if (error) {
        console.error('Error tracking feature usage:', error)
      }
    } catch (err) {
      console.error('Error in trackFeatureUsage:', err)
    }
  }

  /**
   * Get feature adoption metrics
   */
  static async getFeatureAdoption(
    startDate: string,
    endDate: string,
    companyId?: string
  ): Promise<FeatureUsage[]> {
    const supabase = createClient()
    
    let query = supabase
      .from('feature_usage_logs')
      .select('*')
      .gte('timestamp', startDate)
      .lte('timestamp', endDate)
    
    if (companyId) {
      query = query.eq('company_id', companyId)
    }
    
    const { data: logs } = await query
    
    if (!logs) return []

    // Group by feature
    const featureMap = new Map<string, {
      count: number
      users: Set<string>
      totalTime: number
      lastUsed: string
    }>()
    
    logs.forEach(log => {
      const existing = featureMap.get(log.feature_name)
      if (existing) {
        existing.count++
        if (log.user_id) existing.users.add(log.user_id)
        existing.totalTime += log.time_spent_ms || 0
        if (log.timestamp > existing.lastUsed) existing.lastUsed = log.timestamp
      } else {
        featureMap.set(log.feature_name, {
          count: 1,
          users: new Set(log.user_id ? [log.user_id] : []),
          totalTime: log.time_spent_ms || 0,
          lastUsed: log.timestamp
        })
      }
    })

    // Convert to array
    return Array.from(featureMap.entries()).map(([name, data]) => ({
      feature_name: name,
      usage_count: data.count,
      unique_users: data.users.size,
      avg_time_spent: data.count > 0 ? data.totalTime / data.count : 0,
      last_used: data.lastUsed
    })).sort((a, b) => b.usage_count - a.usage_count)
  }

  // ============================================================================
  // System Health Monitoring
  // ============================================================================

  /**
   * Check system health
   */
  static async checkSystemHealth(): Promise<{
    database: 'healthy' | 'warning' | 'critical'
    api: 'healthy' | 'warning' | 'critical'
    storage: 'healthy' | 'warning' | 'critical'
    overall: 'healthy' | 'warning' | 'critical'
  }> {
    const health = {
      database: 'healthy' as 'healthy' | 'warning' | 'critical',
      api: 'healthy' as 'healthy' | 'warning' | 'critical',
      storage: 'healthy' as 'healthy' | 'warning' | 'critical',
      overall: 'healthy' as 'healthy' | 'warning' | 'critical'
    }

    try {
      // Check database
      const supabase = createClient()
      const dbStart = Date.now()
      const { error: dbError } = await supabase.from('companies').select('id').limit(1)
      const dbTime = Date.now() - dbStart
      
      if (dbError) {
        health.database = 'critical'
      } else if (dbTime > 1000) {
        health.database = 'warning'
      }

      // Check API response times
      const now = new Date()
      const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000)
      const apiMetrics = await PerformanceMonitoringService.getMetrics(
        oneHourAgo.toISOString(),
        now.toISOString(),
        'api_call'
      )
      
      if (apiMetrics.length > 0) {
        const avgApiTime = apiMetrics.reduce((sum, m) => sum + m.value, 0) / apiMetrics.length
        if (avgApiTime > 3000) {
          health.api = 'critical'
        } else if (avgApiTime > 1000) {
          health.api = 'warning'
        }
      }

      // Check storage (placeholder - would need actual storage API)
      // For now, assume healthy
      health.storage = 'healthy'

      // Determine overall health
      if (health.database === 'critical' || health.api === 'critical' || health.storage === 'critical') {
        health.overall = 'critical'
      } else if (health.database === 'warning' || health.api === 'warning' || health.storage === 'warning') {
        health.overall = 'warning'
      }

    } catch (error) {
      console.error('Error checking system health:', error)
      health.overall = 'critical'
    }

    return health
  }

  /**
   * Record system health metric
   */
  static async recordHealthMetric(metric: SystemHealthMetric): Promise<void> {
    try {
      const supabase = createClient()
      
      const { error } = await supabase
        .from('system_health_metrics')
        .insert({
          ...metric,
          timestamp: metric.timestamp || new Date().toISOString()
        })
      
      if (error) {
        console.error('Error recording health metric:', error)
      }
    } catch (err) {
      console.error('Error in recordHealthMetric:', err)
    }
  }

  // ============================================================================
  // User Feedback
  // ============================================================================

  /**
   * Submit user feedback
   */
  static async submitFeedback(feedback: UserFeedback): Promise<string> {
    const supabase = createClient()
    
    const { data, error } = await supabase
      .from('user_feedback')
      .insert({
        ...feedback,
        status: 'new',
        created_at: new Date().toISOString()
      })
      .select()
      .single()
    
    if (error) {
      console.error('Error submitting feedback:', error)
      throw error
    }
    
    return data.id
  }

  /**
   * Get user feedback
   */
  static async getFeedback(
    filters?: {
      status?: string
      feedbackType?: string
      priority?: string
      companyId?: string
    }
  ): Promise<UserFeedback[]> {
    const supabase = createClient()
    
    let query = supabase
      .from('user_feedback')
      .select('*')
    
    if (filters?.status) {
      query = query.eq('status', filters.status)
    }
    if (filters?.feedbackType) {
      query = query.eq('feedback_type', filters.feedbackType)
    }
    if (filters?.priority) {
      query = query.eq('priority', filters.priority)
    }
    if (filters?.companyId) {
      query = query.eq('company_id', filters.companyId)
    }
    
    const { data, error } = await query.order('created_at', { ascending: false })
    
    if (error) {
      console.error('Error getting feedback:', error)
      throw error
    }
    
    return data as UserFeedback[]
  }

  /**
   * Update feedback status
   */
  static async updateFeedbackStatus(
    feedbackId: string,
    status: string,
    assignedTo?: string
  ): Promise<void> {
    const supabase = createClient()
    
    const updates: any = { status }
    if (assignedTo) updates.assigned_to = assignedTo
    if (status === 'resolved' || status === 'closed') {
      updates.resolved_at = new Date().toISOString()
    }
    
    const { error } = await supabase
      .from('user_feedback')
      .update(updates)
      .eq('id', feedbackId)
    
    if (error) {
      console.error('Error updating feedback:', error)
      throw error
    }
  }

  // ============================================================================
  // Monitoring Dashboard
  // ============================================================================

  /**
   * Get comprehensive monitoring dashboard data
   */
  static async getMonitoringDashboard(
    startDate: string,
    endDate: string,
    companyId?: string
  ): Promise<MonitoringDashboard> {
    // Get error metrics
    const errorMetrics = await this.getErrorRate(startDate, endDate, companyId)
    const topErrors = await this.getTopErrors(startDate, endDate, 5, companyId)

    // Get performance metrics
    const perfSummary = await PerformanceMonitoringService.getPerformanceSummary(
      startDate,
      endDate,
      companyId
    )

    // Get slowest endpoints
    const apiMetrics = await PerformanceMonitoringService.getMetrics(
      startDate,
      endDate,
      'api_call',
      companyId
    )
    
    const endpointTimes = new Map<string, number[]>()
    apiMetrics.forEach(m => {
      if (!endpointTimes.has(m.metric_name)) {
        endpointTimes.set(m.metric_name, [])
      }
      endpointTimes.get(m.metric_name)!.push(m.value)
    })
    
    const slowestEndpoints = Array.from(endpointTimes.entries())
      .map(([endpoint, times]) => ({
        endpoint,
        avgTime: times.reduce((sum, t) => sum + t, 0) / times.length
      }))
      .sort((a, b) => b.avgTime - a.avgTime)
      .slice(0, 5)

    // Get user adoption
    const now = new Date(endDate)
    const dailyUsers = await this.getActiveUsers('daily', endDate, companyId)
    const weeklyUsers = await this.getActiveUsers('weekly', endDate, companyId)
    const monthlyUsers = await this.getActiveUsers('monthly', endDate, companyId)
    const userGrowth = await this.getUserGrowth(startDate, endDate, companyId)

    // Get feature adoption
    const featureAdoption = await this.getFeatureAdoption(startDate, endDate, companyId)

    // Get system health
    const systemHealth = await this.checkSystemHealth()

    // Determine response time trend
    const midpoint = new Date((new Date(startDate).getTime() + new Date(endDate).getTime()) / 2)
    const firstHalfMetrics = await PerformanceMonitoringService.getMetrics(
      startDate,
      midpoint.toISOString(),
      'api_call',
      companyId
    )
    const secondHalfMetrics = await PerformanceMonitoringService.getMetrics(
      midpoint.toISOString(),
      endDate,
      'api_call',
      companyId
    )
    
    const firstHalfAvg = firstHalfMetrics.length > 0 ?
      firstHalfMetrics.reduce((sum, m) => sum + m.value, 0) / firstHalfMetrics.length : 0
    const secondHalfAvg = secondHalfMetrics.length > 0 ?
      secondHalfMetrics.reduce((sum, m) => sum + m.value, 0) / secondHalfMetrics.length : 0
    
    const responseTrend = secondHalfAvg < firstHalfAvg * 0.9 ? 'improving' :
                         secondHalfAvg > firstHalfAvg * 1.1 ? 'degrading' : 'stable'

    return {
      errorRate: errorMetrics.errorRate,
      errorTrend: errorMetrics.trend,
      avgResponseTime: perfSummary.avgApiResponseTime,
      responseTrend,
      activeUsers: {
        daily: dailyUsers,
        weekly: weeklyUsers,
        monthly: monthlyUsers
      },
      userGrowth: userGrowth.growthRate,
      topErrors,
      slowestEndpoints,
      systemHealth,
      featureAdoption
    }
  }

  // ============================================================================
  // Alerting
  // ============================================================================

  /**
   * Send critical error alert
   */
  private static async sendCriticalErrorAlert(error: ErrorLog): Promise<void> {
    // This would integrate with your alerting system (Slack, email, etc.)
    console.error('CRITICAL ERROR ALERT:', {
      type: error.error_type,
      message: error.error_message,
      url: error.url,
      timestamp: error.timestamp
    })

    // TODO: Implement actual alerting (Slack webhook, email, etc.)
  }

  /**
   * Check and send alerts based on thresholds
   */
  static async checkAndSendAlerts(
    startDate: string,
    endDate: string,
    companyId?: string
  ): Promise<void> {
    const dashboard = await this.getMonitoringDashboard(startDate, endDate, companyId)

    // Check error rate
    if (dashboard.errorRate > 5) {
      console.warn('HIGH ERROR RATE ALERT:', dashboard.errorRate + '%')
      // TODO: Send alert
    }

    // Check response time
    if (dashboard.avgResponseTime > 2000) {
      console.warn('SLOW RESPONSE TIME ALERT:', dashboard.avgResponseTime + 'ms')
      // TODO: Send alert
    }

    // Check system health
    if (dashboard.systemHealth.overall === 'critical') {
      console.error('CRITICAL SYSTEM HEALTH ALERT')
      // TODO: Send alert
    }
  }

  // ============================================================================
  // Deployment Tracking
  // ============================================================================

  /**
   * Track deployment metrics
   */
  static async trackDeployment(deployment: DeploymentMetric): Promise<void> {
    try {
      const supabase = createClient()
      
      const { error } = await supabase
        .from('deployment_metrics')
        .insert(deployment)
      
      if (error) {
        console.error('Error tracking deployment:', error)
      }
    } catch (err) {
      console.error('Error in trackDeployment:', err)
    }
  }

  /**
   * Compare deployment performance
   */
  static async compareDeployments(
    deploymentId1: string,
    deploymentId2: string
  ): Promise<{
    errorRateChange: number
    responseTimeChange: number
    recommendation: string
  }> {
    const supabase = createClient()
    
    const { data: deployments } = await supabase
      .from('deployment_metrics')
      .select('*')
      .in('deployment_id', [deploymentId1, deploymentId2])
    
    if (!deployments || deployments.length !== 2) {
      throw new Error('Could not find both deployments')
    }

    const [d1, d2] = deployments
    const errorRateChange = ((d2.error_rate_after - d1.error_rate_after) / d1.error_rate_after) * 100
    const responseTimeChange = ((d2.avg_response_time_after - d1.avg_response_time_after) / d1.avg_response_time_after) * 100

    let recommendation = 'Performance is stable'
    if (errorRateChange > 20 || responseTimeChange > 20) {
      recommendation = 'Consider rollback - significant performance degradation detected'
    } else if (errorRateChange < -10 && responseTimeChange < -10) {
      recommendation = 'Deployment successful - performance improved'
    }

    return {
      errorRateChange,
      responseTimeChange,
      recommendation
    }
  }
}
