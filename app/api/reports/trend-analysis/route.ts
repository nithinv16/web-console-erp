/**
 * Trend Analysis API Route
 * 
 * POST /api/reports/trend-analysis
 * Analyzes trends by comparing current period with previous periods
 * 
 * Requirements: 16.7
 */

import { NextRequest, NextResponse } from 'next/server'
import { trendAnalysisService, ComparisonPeriod } from '@/lib/services/reports/trend-analysis'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    
    const {
      reportId,
      companyId,
      startDate,
      endDate,
      comparisonTypes,
      metrics
    } = body
    
    // Validation
    if (!reportId || !companyId || !startDate || !endDate) {
      return NextResponse.json(
        {
          error: 'Missing required fields',
          details: 'reportId, companyId, startDate, and endDate are required'
        },
        { status: 400 }
      )
    }
    
    if (!metrics || !Array.isArray(metrics) || metrics.length === 0) {
      return NextResponse.json(
        {
          error: 'Invalid metrics',
          details: 'At least one metric must be specified'
        },
        { status: 400 }
      )
    }
    
    if (!comparisonTypes || !Array.isArray(comparisonTypes) || comparisonTypes.length === 0) {
      return NextResponse.json(
        {
          error: 'Invalid comparison types',
          details: 'At least one comparison type must be specified'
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
    
    if (parsedStartDate >= parsedEndDate) {
      return NextResponse.json(
        {
          error: 'Invalid date range',
          details: 'startDate must be before endDate'
        },
        { status: 400 }
      )
    }
    
    // Perform trend analysis
    const result = await trendAnalysisService.analyzeTrends({
      reportId,
      companyId,
      startDate: parsedStartDate,
      endDate: parsedEndDate,
      comparisonTypes: comparisonTypes as ComparisonPeriod[],
      metrics
    })
    
    return NextResponse.json({
      success: true,
      data: result
    })
  } catch (error) {
    console.error('Error in trend analysis API:', error)
    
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
        details: 'An unexpected error occurred while analyzing trends'
      },
      { status: 500 }
    )
  }
}
