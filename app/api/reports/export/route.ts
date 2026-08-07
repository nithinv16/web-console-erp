// @ts-nocheck
import { NextRequest, NextResponse } from 'next/server'
import { reportService } from '@/lib/services/reports/report-service'
import { reportExportService, ExportFormat, ExportOptions } from '@/lib/services/reports/report-export'
import { reportEmailService } from '@/lib/services/reports/report-email'
import { ReportFilterOptions } from '@/lib/services/reports/report-filters'

/**
 * POST /api/reports/export
 * Export a report to PDF, Excel, or CSV
 * Requirements: 16.4
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const {
      reportId,
      parameters,
      filters,
      companyId,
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

    if (!companyId) {
      return NextResponse.json(
        { error: 'Company ID is required' },
        { status: 400 }
      )
    }

    if (!format || !['pdf', 'excel', 'csv'].includes(format)) {
      return NextResponse.json(
        { error: 'Valid format (pdf, excel, csv) is required' },
        { status: 400 }
      )
    }

    // Execute report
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
      { error: error.message || 'Failed to export report' },
      { status: 500 }
    )
  }
}
