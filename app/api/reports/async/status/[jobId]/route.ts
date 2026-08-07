// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server'
import { asyncReportGenerator } from '@/lib/services/reports/async-report-generator'

/**
 * GET /api/reports/async/status/[jobId]
 * Get status of async report generation
 * Requirements: 16.5
 */
export async function GET(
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
      { error: error.message || 'Failed to get report status' },
      { status: 500 }
    )
  }
}
