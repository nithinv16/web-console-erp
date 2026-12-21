// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server'
import { reportService } from '@/lib/services/reports/report-service'
import { reportExportService, ExportFormat, ExportOptions } from '@/lib/services/reports/report-export'
import { reportEmailService } from '@/lib/services/reports/report-email'
import { ReportFilterOptions } from '@/lib/services/reports/report-filters'
import { requireCompanyContext, forbidden } from '@/lib/api/route-guard'
import { publicErrorMessage } from '@/lib/middleware/error-response';

/**
 * POST /api/reports/export
 * Export a report to PDF, Excel, or CSV
 * Requirements: 16.4
 */
/** Hard cap on email recipients to prevent this endpoint being used as a mailer. */
const MAX_RECIPIENTS = 10

export async function POST(request: NextRequest) {
  try {
    // SECURITY: this route previously accepted an arbitrary `companyId` and
    // arbitrary email recipients with no authentication, allowing cross-tenant
    // report exfiltration to an attacker-chosen mailbox.
    const auth = await requireCompanyContext()
    if (!auth.ok) return auth.response

    const body = await request.json()
    const {
      reportId,
      parameters,
      filters,
      format,
      exportOptions,
      emailDelivery,
    } = body

    // Validate required fields
    if (!reportId) {
      return NextResponse.json(
        { error: 'Report ID is required' },
        { status: 400 }
      )
    }

    // The tenant is always derived from the verified session. A caller-supplied
    // companyId is only honoured when the caller is a member of it.
    const requestedCompanyId = body?.companyId
    if (requestedCompanyId && !auth.context.companyIds.includes(requestedCompanyId)) {
      return forbidden('Requested company does not belong to the current user')
    }
    const companyId = requestedCompanyId || auth.context.companyId

    if (!format || !['pdf', 'excel', 'csv'].includes(format)) {
      return NextResponse.json(
        { error: 'Valid format (pdf, excel, csv) is required' },
        { status: 400 }
      )
    }

    if (emailDelivery?.enabled) {
      const recipients = [
        ...(emailDelivery.recipients || []),
        ...(emailDelivery.cc || []),
        ...(emailDelivery.bcc || []),
      ]

      if (recipients.length === 0) {
        return NextResponse.json(
          { error: 'At least one recipient is required for email delivery' },
          { status: 400 }
        )
      }

      if (recipients.length > MAX_RECIPIENTS) {
        return NextResponse.json(
          { error: `A maximum of ${MAX_RECIPIENTS} recipients is allowed` },
          { status: 400 }
        )
      }

      const invalid = recipients.filter(
        (address: unknown) =>
          typeof address !== 'string' || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)
      )

      if (invalid.length > 0) {
        return NextResponse.json(
          { error: 'One or more recipient addresses are invalid' },
          { status: 400 }
        )
      }
    }

    // Execute report against the verified tenant
    const reportResult = await reportService.executeReport({
      reportId,
      parameters: parameters || {},
      filters: filters as ReportFilterOptions,
      companyId,
      format: 'json', // Always get JSON first, then convert
    })

    // Export report to requested format
    const exportResult = await reportExportService.exportReport(
      reportResult,
      {
        format: format as ExportFormat,
        ...exportOptions,
      } as ExportOptions
    )

    // If email delivery is requested
    if (emailDelivery && emailDelivery.enabled) {
      const emailResult = await reportEmailService.sendReport({
        to: emailDelivery.recipients,
        cc: emailDelivery.cc,
        bcc: emailDelivery.bcc,
        subject: emailDelivery.subject || `Report: ${reportResult.reportName}`,
        body: emailDelivery.body || `
          <p>Please find attached the requested report: <strong>${reportResult.reportName}</strong></p>
          <p>Generated on: ${reportResult.generatedAt.toLocaleString()}</p>
          ${reportResult.totalRows > 0 ? `<p>Total rows: ${reportResult.totalRows}</p>` : ''}
        `,
        attachments: [exportResult],
      })

      return NextResponse.json({
        success: true,
        message: 'Report exported and emailed successfully',
        emailDelivery: emailResult,
        filename: exportResult.filename,
        size: exportResult.size,
      })
    }

    // Return file for download
    const headers = new Headers()
    headers.set('Content-Type', exportResult.mimeType)
    headers.set('Content-Disposition', `attachment; filename="${exportResult.filename}"`)
    headers.set('Content-Length', exportResult.size.toString())

    return new NextResponse(exportResult.data, {
      status: 200,
      headers,
    })
  } catch (error: any) {
    console.error('Error exporting report:', error)
    return NextResponse.json(
      { error: publicErrorMessage(error, 'Failed to export report') },
      { status: 500 }
    )
  }
}
