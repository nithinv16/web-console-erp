import { NextRequest, NextResponse } from 'next/server'
import { asyncReportGenerator } from '@/lib/services/reports/async-report-generator'
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/reports/async/history
 * Get user's report generation history
 * Requirements: 16.5
 */
export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams
    const userId = searchParams.get('userId')
    const companyId = searchParams.get('companyId')
    const limit = parseInt(searchParams.get('limit') || '20')

    if (!userId) {
      return NextResponse.json(
        { error: 'User ID is required' },
        { status: 400 }
      )
    }

    if (!companyId) {
      return NextResponse.json(
        { error: 'Company ID is required' },
        { status: 400 }
      )
    }

    const history = await asyncReportGenerator.getUserReportHistory(
      userId,
      companyId,
      limit
    )

    return NextResponse.json(history)
  } catch (error: any) {
    console.error('Error getting report history:', error)
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to get report history') },
      { status: 500 }
    )
  }
}
