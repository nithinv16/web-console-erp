// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server'
import { asyncReportGenerator } from '@/lib/services/reports/async-report-generator'

/**
 * POST /api/reports/async/cancel/[jobId]
 * Cancel a pending report generation
 * Requirements: 16.5
 */
export async function POST(
  request: NextRequest,
  { params }: { params: { jobId: string } }
) {
  try {
    const { jobId } = params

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
      { error: error.message || 'Failed to cancel report' },
      { status: 500 }
    )
  }
}
