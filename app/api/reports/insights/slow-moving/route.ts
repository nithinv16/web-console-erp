/**
 * Slow-Moving Products API
 * 
 * GET /api/reports/insights/slow-moving - Get slow-moving products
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
      limit: limit ? parseInt(limit) : 20,
      categoryId: categoryId || undefined,
      warehouseId: warehouseId || undefined,
    }

    const slowMovingProducts = await businessIntelligenceService.getSlowMovingProducts(filters)

    return NextResponse.json({
      success: true,
      data: slowMovingProducts,
    })
  } catch (error) {
    console.error('Error fetching slow-moving products:', error)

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
          message: 'Failed to fetch slow-moving products',
        },
      },
      { status: 500 }
    )
  }
}
