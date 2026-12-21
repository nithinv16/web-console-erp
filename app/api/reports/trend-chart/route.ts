/**
 * Trend Chart Data API Route
 * 
 * GET /api/reports/trend-chart
 * Returns time-series data for trend visualization
 * 
 * Requirements: 16.7
 */

import { NextRequest, NextResponse } from 'next/server'
import { trendAnalysisService } from '@/lib/services/reports/trend-analysis'
import { ApiError } from '@/lib/utils/errors'
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    
    const reportId = searchParams.get('reportId')
    const companyId = searchParams.get('companyId')
    const metric = searchParams.get('metric')
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')
    const granularity = searchParams.get('granularity') as 'daily' | 'weekly' | 'monthly' || 'monthly'
    
    // Validation
    if (!reportId || !companyId || !metric || !startDate || !endDate) {
      return NextResponse.json(
        {
          error: 'Missing required parameters',
          details: 'reportId, companyId, metric, startDate, and endDate are required'
        },
        { status: 400 }
      )
    }
    
    // Parse dates
    const parsedStartDate = new Date(startDate)
    const parsedEndDate = new Date(endDate)
    
    if (isNaN(parsedStartDate.getTime()) || isNaN(parsedEndDate.getTime())) {
      return NextResponse.json(
        {
          error: 'Invalid dates',
          details: 'startDate and endDate must be valid ISO date strings'
        },
        { status: 400 }
      )
    }
    
    // Get trend chart data
    const chartData = await trendAnalysisService.getTrendChartData(
      reportId,
      companyId,
      metric,
      parsedStartDate,
      parsedEndDate,
      granularity
    )
    
    return NextResponse.json({
      success: true,
      data: chartData
    })
  } catch (error) {
    console.error('Error in trend chart API:', error)
    
    if (error instanceof ApiError) {
      return NextResponse.json(
        {
          error: publicErrorMessage(error, 'Request failed'),
          code: error.code
        },
        { status: error.statusCode }
      )
    }
    
    return NextResponse.json(
      {
        error: 'Internal server error',
        details: 'An unexpected error occurred while fetching trend chart data'
      },
      { status: 500 }
    )
  }
}
