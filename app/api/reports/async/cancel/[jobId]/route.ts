import { NextRequest, NextResponse } from 'next/server'
import { asyncReportGenerator } from '@/lib/services/reports/async-report-generator'
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * POST /api/reports/async/cancel/[jobId]
 * Cancel a pending report generation
 * Requirements: 16.5
 */
export async function POST(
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

    await asyncReportGenerator.cancelReport(jobId)

    return NextResponse.json({
      success: true,
      message: 'Report generation cancelled'
    })
  } catch (error: any) {
    console.error('Error cancelling report:', error)
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to cancel report') },
      { status: 500 }
    )
  }
}
