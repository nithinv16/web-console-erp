// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server'
import { asyncReportGenerator } from '@/lib/services/reports/async-report-generator'

/**
 * POST /api/reports/async/generate
 * Queue a report for async generation
 * Requirements: 16.5
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      reportId,
      reportName,
      parameters,
      filters,
      companyId,
      userId,
      format,
      emailOnComplete,
      emailTo
    } = body

    // Validation
    if (!reportId) {
      return NextResponse.json(
        { error: 'Report ID is required' },
        { status: 400 }
      )
    }

    if (!reportName) {
      return NextResponse.json(
        { error: 'Report name is required' },
        { status: 400 }
      )
    }

    if (!companyId) {
      return NextResponse.json(
        { error: 'Company ID is required' },
        { status: 400 }
      )
    }

    if (!userId) {
      return NextResponse.json(
        { error: 'User ID is required' },
        { status: 400 }
      )
    }

    if (!format || !['json', 'csv', 'excel', 'pdf'].includes(format)) {
      return NextResponse.json(
        { error: 'Valid format is required (json, csv, excel, pdf)' },
        { status: 400 }
      )
    }

    if (emailOnComplete && !emailTo) {
      return NextResponse.json(
        { error: 'Email address is required when emailOnComplete is true' },
        { status: 400 }
      )
    }

    // Queue the report
    const jobId = await asyncReportGenerator.queueReport({
      reportId,
      reportName,
      parameters: parameters || {},
      filters,
      companyId,
      userId,
      format,
      emailOnComplete,
      emailTo
    })

    return NextResponse.json({
      success: true,
      jobId,
      message: 'Report queued for generation'
    })
  } catch (error: any) {
    console.error('Error queuing report:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to queue report' },
      { status: 500 }
    )
  }
}
