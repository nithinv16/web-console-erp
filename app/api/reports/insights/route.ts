/**
 * Business Intelligence Insights API
 * 
 * GET /api/reports/insights - Get comprehensive business insights
 * GET /api/reports/insights/customers - Get top customers
 * GET /api/reports/insights/slow-moving - Get slow-moving products
 * GET /api/reports/insights/profitability - Get category profitability
 * 
 * Requirements: 16.9
 */

import { NextRequest, NextResponse } from 'next/server'
import { businessIntelligenceService } from '@/lib/services/reports/business-intelligence'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { publicErrorMessage } from '@/lib/middleware/error-response';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const companyId = searchParams.get('companyId')
    const startDate = searchParams.get('startDate')
    const endDate = searchParams.get('endDate')
    const limit = searchParams.get('limit')
    const categoryId = searchParams.get('categoryId')
    const warehouseId = searchParams.get('warehouseId')

    if (!companyId) {
      throw new ApiError(
        ErrorCode.VALIDATION_ERROR,
        'Company ID is required'
      )
    }

    const filters = {
      companyId,
      startDate: startDate ? new Date(startDate) : undefined,
      endDate: endDate ? new Date(endDate) : undefined,
      limit: limit ? parseInt(limit) : undefined,
      categoryId: categoryId || undefined,
      warehouseId: warehouseId || undefined,
    }

    const insights = await businessIntelligenceService.getBusinessInsights(filters)

    return NextResponse.json({
      success: true,
      data: insights,
    })
  } catch (error) {
    console.error('Error fetching business insights:', error)

    if (error instanceof ApiError) {
      return NextResponse.json(
        {
          success: false,
          error: {
            code: error.code,
            message: publicErrorMessage(error, 'Request failed')
          },
        },
        { status: error.statusCode }
      )
    }

    return NextResponse.json(
      {
        success: false,
        error: {
          code: ErrorCode.INTERNAL_ERROR,
          message: 'Failed to fetch business insights',
        },
      },
      { status: 500 }
    )
  }
}
