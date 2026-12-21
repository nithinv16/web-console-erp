import { NextRequest, NextResponse } from 'next/server'
import { reportService } from '@/lib/services/reports/report-service'
import { ReportFilterOptions } from '@/lib/services/reports/report-filters'
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * POST /api/reports/execute
 * Execute a report with filters
 * Requirements: 16.2
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { reportId, parameters, filters, companyId, format } = body

    if (!reportId) {
      return NextResponse.json(
        { error: 'Report ID is required' },
        { status: 400 }
      )
    }

    if (!companyId) {
      return NextResponse.json(
        { error: 'Company ID is required' },
        { status: 400 }
      )
    }

    const result = await reportService.executeReport({
      reportId,
      parameters: parameters || {},
      filters: filters as ReportFilterOptions,
      companyId,
      format: format || 'json',
    })

    return NextResponse.json(result)
  } catch (error: any) {
    console.error('Error executing report:', error)
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to execute report') },
      { status: 500 }
    )
  }
}
