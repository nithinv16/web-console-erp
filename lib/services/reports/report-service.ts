// @ts-nocheck
/**
 * Report Service
 * 
 * Service for executing reports and managing report data
 * Requirements: 16.1
 */

import { createClient } from '@supabase/supabase-js'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { ReportDefinition, ReportParameter } from './report-definitions'
import { ReportFilterOptions, reportFilterService } from './report-filters'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

export interface ReportExecutionParams {
  reportId: string
  parameters: Record<string, any>
  filters?: ReportFilterOptions
  companyId: string
  format?: 'json' | 'csv' | 'excel' | 'pdf'
}

export interface ReportResult {
  reportId: string
  reportName: string
  generatedAt: Date
  parameters: Record<string, any>
  columns: any[]
  data: any[]
  summary?: Record<string, any>
  totalRows: number
}

export class ReportService {
  /**
   * Execute a report with given parameters and filters
   */
  async executeReport(params: ReportExecutionParams): Promise<ReportResult> {
    try {
      // Validate filters if provided
      if (params.filters) {
        const validation = reportFilterService.validateFilters(params.filters)
        if (!validation.valid) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            'Invalid filters',
            { errors: validation.errors }
          )
        }
      }

      // This is a placeholder - actual implementation would:
      // 1. Get report definition
      // 2. Build SQL query with parameters and filters
      // 3. Apply filters using reportFilterService.buildWhereClause()
      // 4. Execute query against database
      // 5. Format results
      // 6. Return report data

      // Example of how filters would be used:
      // const whereClause = params.filters 
      //   ? reportFilterService.buildWhereClause(params.filters, 'table_alias')
      //   : ''
      // const query = `SELECT * FROM table ${whereClause}`

      return {
        reportId: params.reportId,
        reportName: 'Sample Report',
        generatedAt: new Date(),
        parameters: params.parameters,
        columns: [],
        data: [],
        totalRows: 0,
      }
    } catch (error) {
      console.error('Error executing report:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to execute report',
        { originalError: error }
      )
    }
  }

  /**
   * Save report to favorites
   */
  async saveToFavorites(userId: string, reportId: string): Promise<void> {
    try {
      const { error } = await supabase
        .from('user_favorite_reports')
        .insert({
          user_id: userId,
          report_id: reportId,
        })

      if (error) throw error
    } catch (error) {
      console.error('Error saving to favorites:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to save report to favorites',
        { originalError: error }
      )
    }
  }

  /**
   * Get user's favorite reports
   */
  async getFavorites(userId: string): Promise<string[]> {
    try {
      const { data, error } = await supabase
        .from('user_favorite_reports')
        .select('report_id')
        .eq('user_id', userId)

      if (error) throw error

      return data?.map(d => d.report_id) || []
    } catch (error) {
      console.error('Error fetching favorites:', error)
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'Failed to fetch favorite reports',
        { originalError: error }
      )
    }
  }

  /**
   * Log report execution for analytics
   */
  async logReportExecution(
    userId: string,
    reportId: string,
    executionTime: number
  ): Promise<void> {
    try {
      const { error } = await supabase
        .from('report_execution_log')
        .insert({
          user_id: userId,
          report_id: reportId,
          execution_time_ms: executionTime,
          executed_at: new Date().toISOString(),
        })

      if (error) throw error
    } catch (error) {
      console.error('Error logging report execution:', error)
      // Don't throw - logging failures shouldn't break report execution
    }
  }

  /**
   * Get popular reports based on execution frequency
   */
  async getPopularReports(limit: number = 10): Promise<string[]> {
    try {
      const { data, error } = await supabase
        .from('report_execution_log')
        .select('report_id')
        .gte('executed_at', new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString())
        .limit(limit)

      if (error) throw error

      // Count occurrences and return top reports
      const counts: Record<string, number> = {}
      data?.forEach(d => {
        counts[d.report_id] = (counts[d.report_id] || 0) + 1
      })

      return Object.entries(counts)
        .sort(([, a], [, b]) => b - a)
        .slice(0, limit)
        .map(([id]) => id)
    } catch (error) {
      console.error('Error fetching popular reports:', error)
      return []
    }
  }
}

export const reportService = new ReportService()
