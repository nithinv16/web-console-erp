import { NextRequest, NextResponse } from 'next/server'
import { asyncReportGenerator } from '@/lib/services/reports/async-report-generator'
import { requireCompanyContext, forbidden } from '@/lib/api/route-guard'
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * POST /api/reports/async/generate
 * Queue a report for async generation
 * Requirements: 16.5
 */
export async function POST(request: NextRequest) {
  try {
    // SECURITY: companyId and userId were previously taken from the request body
    // with no authentication, so a caller could queue reports for any tenant and
    // attribute them to any user. Both are now derived from the verified session.
    const auth = await requireCompanyContext()
    if (!auth.ok) return auth.response

    const body = await request.json()
    const {
      reportId,
      reportName,
      parameters,
      filters,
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

    const requestedCompanyId = body?.companyId
    if (requestedCompanyId && !auth.context.companyIds.includes(requestedCompanyId)) {
      return forbidden('Requested company does not belong to the current user')
    }
    const companyId = requestedCompanyId || auth.context.companyId
    const userId = auth.context.userId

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

    if (
      emailOnComplete &&
      (typeof emailTo !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTo))
    ) {
      return NextResponse.json(
        { error: 'A valid email address is required when emailOnComplete is true' },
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
      { error: publicErrorMessage(error, 'Failed to queue report') },
      { status: 500 }
    )
  }
}
