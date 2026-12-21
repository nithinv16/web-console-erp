import { NextRequest, NextResponse } from 'next/server'
import { asyncReportGenerator } from '@/lib/services/reports/async-report-generator'
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * GET /api/reports/async/status/[jobId]
 * Get status of async report generation
 * Requirements: 16.5
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ jobId: string }> }
) {
  try {
    const { jobId } = await params
    if (!jobId) {
      return NextResponse.json(
        { error: 'Job ID is required' },
        { status: 400 }
      )
    }

    const status = await asyncReportGenerator.getReportStatus(jobId)

    return NextResponse.json(status)
  } catch (error: any) {
    console.error('Error getting report status:', error)
    
    if (error.message === 'Report job not found') {
      return NextResponse.json(
        { error: 'Report job not found' },
        { status: 404 }
      )
    }

    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to get report status') },
      { status: 500 }
    )
  }
}
