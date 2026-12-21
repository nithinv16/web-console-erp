/**
 * Category Profitability API
 * 
 * GET /api/reports/insights/profitability - Get profitability by category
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
    }

    const categoryProfitability = await businessIntelligenceService.getCategoryProfitability(filters)

    return NextResponse.json({
      success: true,
      data: categoryProfitability,
    })
  } catch (error) {
    console.error('Error fetching category profitability:', error)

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
          message: 'Failed to fetch category profitability',
        },
      },
      { status: 500 }
    )
  }
}
