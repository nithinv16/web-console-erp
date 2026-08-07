// @ts-nocheck
/**
 * Trend Analysis Service
 * 
 * Service for comparing report data across different time periods
 * Requirements: 16.7
 */

import { createClient } from '@supabase/supabase-js'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

export type ComparisonPeriod = 'previous_period' | 'same_period_last_year' | 'budget'

export interface TrendAnalysisParams {
  reportId: string
  companyId: string
  startDate: Date
  endDate: Date
  comparisonTypes: ComparisonPeriod[]
  metrics: string[] // e.g., ['total_sales', 'total_quantity', 'profit_margin']
}

export interface PeriodComparison {
  period: string
  startDate: Date
  endDate: Date
  metrics: Record<string, number>
}

export interface TrendAnalysisResult {
  current: PeriodComparison
  comparisons: {
    type: ComparisonPeriod
    data: PeriodComparison
    variance: Record<string, {
      absolute: number
      percentage: number
      trend: 'up' | 'down' | 'neutral'
    }>
  }[]
  insights: string[]
}

export class TrendAnalysisService {
  /**
   * Calculate previous period dates based on current period
   */
  private calculatePreviousPeriod(startDate: Date, endDate: Date): { start: Date; end: Date } {
    const duration = endDate.getTime() - startDate.getTime()
    const previousEnd = new Date(startDate.getTime() - 1) // Day before start
    const previousStart = new Date(previousEnd.getTime() - duration)
    
    return {
      start: previousStart,
      end: previousEnd
    }
  }

  /**
   * Calculate same period last year dates
   */
  private calculateSamePeriodLastYear(startDate: Date, endDate: Date): { start: Date; end: Date } {
    const lastYearStart = new Date(startDate)
    lastYearStart.setFullYear(lastYearStart.getFullYear() - 1)
    
    const lastYearEnd = new Date(endDate)
    lastYearEnd.setFullYear(lastYearEnd.getFullYear() - 1)
    
    return {
      start: lastYearStart,
      end: lastYearEnd
    }
  }

  /**
   * Calculate variance between two values
   */
  private calculateVariance(current: number, comparison: number): {
    absolute: number
    percentage: number
    trend: 'up' | 'down' | 'neutral'
  } {
    const absolute = current - comparison
    const percentage = comparison !== 0 ? (absolute / comparison) * 100 : 0
    
    let trend: 'up' | 'down' | 'neutral' = 'neutral'
    if (Math.abs(percentage) > 0.5) { // More than 0.5% change
      trend = absolute > 0 ? 'up' : 'down'
    }
    
    return {
      absolute,
      percentage,
      trend
    }
  }

  /**
   * Fetch metrics for a specific period
   */
  private async fetchPeriodMetrics(
    reportId: string,
    companyId: string,
    startDate: Date,
    endDate: Date,
    metrics: string[]
  ): Promise<Record<string, number>> {
    try {
      // This is a placeholder implementation
      // In production, this would query the appropriate tables based on reportId
      // and calculate the requested metrics
      
      const result: Record<string, number> = {}
      
      // Example: For sales report
      if (reportId.includes('sales')) {
        const { data, error } = await supabase
          .from('sales_orders')
          .select('total_amount, quantity')
          .eq('company_id', companyId)
          .gte('order_date', startDate.toISOString())
          .lte('order_date', endDate.toISOString())
          .eq('status', 'completed')
        
        if (error) throw error
        
        // Calculate metrics
        result.total_sales = data?.reduce((sum, order) => sum + (order.total_amount || 0), 0) || 0
        result.total_quantity = data?.reduce((sum, order) => sum + (order.quantity || 0), 0) || 0
        result.order_count = data?.length || 0
        result.average_order_value = result.order_count > 0 ? result.total_sales / result.order_count : 0
      }
      
      // Filter to only requested metrics
      const filteredResult: Record<string, number> = {}
      metrics.forEach(metric => {
        if (metric in result) {
          filteredResult[metric] = result[metric]
        }
      })
      
      return filteredResult
    } catch (error) {
      console.error('Error fetching period metrics:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch period metrics',
        { originalError: error }
      )
    }
  }

  /**
   * Fetch budget data for comparison
   */
  private async fetchBudgetMetrics(
    companyId: string,
    startDate: Date,
    endDate: Date,
    metrics: string[]
  ): Promise<Record<string, number>> {
    try {
      const { data, error } = await supabase
        .from('budgets')
        .select('metric_name, budgeted_amount')
        .eq('company_id', companyId)
        .gte('period_start', startDate.toISOString())
        .lte('period_end', endDate.toISOString())
      
      if (error) throw error
      
      const result: Record<string, number> = {}
      data?.forEach(budget => {
        if (metrics.includes(budget.metric_name)) {
          result[budget.metric_name] = budget.budgeted_amount || 0
        }
      })
      
      return result
    } catch (error) {
      console.error('Error fetching budget metrics:', error)
      // Return empty object if budget data not available
      return {}
    }
  }

  /**
   * Generate insights based on trend analysis
   */
  private generateInsights(result: TrendAnalysisResult): string[] {
    const insights: string[] = []
    
    result.comparisons.forEach(comparison => {
      Object.entries(comparison.variance).forEach(([metric, variance]) => {
        const metricLabel = metric.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())
        
        if (variance.trend === 'up') {
          if (comparison.type === 'previous_period') {
            insights.push(
              `${metricLabel} increased by ${variance.percentage.toFixed(1)}% compared to previous period`
            )
          } else if (comparison.type === 'same_period_last_year') {
            insights.push(
              `${metricLabel} grew ${variance.percentage.toFixed(1)}% year-over-year`
            )
          } else if (comparison.type === 'budget') {
            insights.push(
              `${metricLabel} exceeded budget by ${variance.percentage.toFixed(1)}%`
            )
          }
        } else if (variance.trend === 'down') {
          if (comparison.type === 'previous_period') {
            insights.push(
              `${metricLabel} decreased by ${Math.abs(variance.percentage).toFixed(1)}% compared to previous period`
            )
          } else if (comparison.type === 'same_period_last_year') {
            insights.push(
              `${metricLabel} declined ${Math.abs(variance.percentage).toFixed(1)}% year-over-year`
            )
          } else if (comparison.type === 'budget') {
            insights.push(
              `${metricLabel} fell short of budget by ${Math.abs(variance.percentage).toFixed(1)}%`
            )
          }
        }
      })
    })
    
    return insights
  }

  /**
   * Perform trend analysis
   */
  async analyzeTrends(params: TrendAnalysisParams): Promise<TrendAnalysisResult> {
    try {
      // Fetch current period metrics
      const currentMetrics = await this.fetchPeriodMetrics(
        params.reportId,
        params.companyId,
        params.startDate,
        params.endDate,
        params.metrics
      )
      
      const current: PeriodComparison = {
        period: 'current',
        startDate: params.startDate,
        endDate: params.endDate,
        metrics: currentMetrics
      }
      
      // Fetch comparison periods
      const comparisons: TrendAnalysisResult['comparisons'] = []
      
      for (const comparisonType of params.comparisonTypes) {
        let comparisonPeriod: { start: Date; end: Date }
        let comparisonMetrics: Record<string, number>
        
        if (comparisonType === 'previous_period') {
          comparisonPeriod = this.calculatePreviousPeriod(params.startDate, params.endDate)
          comparisonMetrics = await this.fetchPeriodMetrics(
            params.reportId,
            params.companyId,
            comparisonPeriod.start,
            comparisonPeriod.end,
            params.metrics
          )
        } else if (comparisonType === 'same_period_last_year') {
          comparisonPeriod = this.calculateSamePeriodLastYear(params.startDate, params.endDate)
          comparisonMetrics = await this.fetchPeriodMetrics(
            params.reportId,
            params.companyId,
            comparisonPeriod.start,
            comparisonPeriod.end,
            params.metrics
          )
        } else if (comparisonType === 'budget') {
          comparisonPeriod = { start: params.startDate, end: params.endDate }
          comparisonMetrics = await this.fetchBudgetMetrics(
            params.companyId,
            params.startDate,
            params.endDate,
            params.metrics
          )
        } else {
          continue
        }
        
        // Calculate variance for each metric
        const variance: Record<string, any> = {}
        params.metrics.forEach(metric => {
          const currentValue = currentMetrics[metric] || 0
          const comparisonValue = comparisonMetrics[metric] || 0
          variance[metric] = this.calculateVariance(currentValue, comparisonValue)
        })
        
        comparisons.push({
          type: comparisonType,
          data: {
            period: comparisonType,
            startDate: comparisonPeriod.start,
            endDate: comparisonPeriod.end,
            metrics: comparisonMetrics
          },
          variance
        })
      }
      
      const result: TrendAnalysisResult = {
        current,
        comparisons,
        insights: []
      }
      
      // Generate insights
      result.insights = this.generateInsights(result)
      
      return result
    } catch (error) {
      console.error('Error analyzing trends:', error)
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to analyze trends',
        { originalError: error }
      )
    }
  }

  /**
   * Get trend chart data for visualization
   */
  async getTrendChartData(
    reportId: string,
    companyId: string,
    metric: string,
    startDate: Date,
    endDate: Date,
    granularity: 'daily' | 'weekly' | 'monthly' = 'monthly'
  ): Promise<{
    labels: string[]
    current: number[]
    previousPeriod: number[]
    lastYear: number[]
  }> {
    try {
      // This would generate time-series data for charting
      // Placeholder implementation
      return {
        labels: [],
        current: [],
        previousPeriod: [],
        lastYear: []
      }
    } catch (error) {
      console.error('Error getting trend chart data:', error)
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to get trend chart data',
        { originalError: error }
      )
    }
  }
}

export const trendAnalysisService = new TrendAnalysisService()
