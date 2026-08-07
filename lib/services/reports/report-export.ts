// @ts-nocheck
/**
 * Report Export Service
 * 
 * Handles exporting reports to various formats (PDF, Excel, CSV)
 * Requirements: 16.4
 */

import { ReportResult } from './report-service'
import { ApiError, ErrorCode } from '@/lib/utils/errors'

export type ExportFormat = 'pdf' | 'excel' | 'csv'

export interface ExportOptions {
  format: ExportFormat
  filename?: string
  includeHeaders?: boolean
  includeFooter?: boolean
  orientation?: 'portrait' | 'landscape'
  pageSize?: 'A4' | 'Letter' | 'Legal'
}

export interface ExportResult {
  filename: string
  mimeType: string
  data: Buffer | string
  size: number
}

export class ReportExportService {
  /**
   * Export report to specified format
   */
  async exportReport(
    report: ReportResult,
    options: ExportOptions
  ): Promise<ExportResult> {
    try {
      switch (options.format) {
        case 'csv':
          return await this.exportToCSV(report, options)
        case 'excel':
          return await this.exportToExcel(report, options)
        case 'pdf':
          return await this.exportToPDF(report, options)
        default:
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            `Unsupported export format: ${options.format}`
          )
      }
    } catch (error) {
      console.error('Error exporting report:', error)
      throw new ApiError(
        ErrorCode.INTERNAL_ERROR,
        'Failed to export report',
        { originalError: error }
      )
    }
  }

  /**
   * Export report to CSV format
   */
  private async exportToCSV(
    report: ReportResult,
    options: ExportOptions
  ): Promise<ExportResult> {
    const lines: string[] = []

    // Add headers
    if (options.includeHeaders !== false) {
      const headers = report.columns.map(col => this.escapeCSV(col.label || col.field))
      lines.push(headers.join(','))
    }

    // Add data rows
    report.data.forEach(row => {
      const values = report.columns.map(col => {
        const value = row[col.field]
        return this.escapeCSV(this.formatValue(value))
      })
      lines.push(values.join(','))
    })

    const csvContent = lines.join('\n')
    const filename = options.filename || `${report.reportName}_${Date.now()}.csv`

    return {
      filename,
      mimeType: 'text/csv',
      data: csvContent,
      size: Buffer.byteLength(csvContent, 'utf8'),
    }
  }

  /**
   * Export report to Excel format
   */
  private async exportToExcel(
    report: ReportResult,
    options: ExportOptions
  ): Promise<ExportResult> {
    // Using xlsx library for Excel generation
    const XLSX = await import('xlsx')

    // Create workbook
    const workbook = XLSX.utils.book_new()

    // Prepare data for worksheet
    const worksheetData: any[][] = []

    // Add headers
    if (options.includeHeaders !== false) {
      worksheetData.push(report.columns.map(col => col.label || col.field))
    }

    // Add data rows
    report.data.forEach(row => {
      const rowData = report.columns.map(col => {
        const value = row[col.field]
        return this.formatValue(value)
      })
      worksheetData.push(rowData)
    })

    // Add summary if available
    if (report.summary && options.includeFooter !== false) {
      worksheetData.push([]) // Empty row
      worksheetData.push(['Summary'])
      Object.entries(report.summary).forEach(([key, value]) => {
        worksheetData.push([key, value])
      })
    }

    // Create worksheet
    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData)

    // Auto-size columns
    const columnWidths = report.columns.map(col => ({
      wch: Math.max(
        (col.label || col.field).length,
        ...report.data.map(row => String(row[col.field] || '').length)
      ) + 2
    }))
    worksheet['!cols'] = columnWidths

    // Add worksheet to workbook
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Report')

    // Generate Excel file
    const excelBuffer = XLSX.write(workbook, {
      type: 'buffer',
      bookType: 'xlsx',
    })

    const filename = options.filename || `${report.reportName}_${Date.now()}.xlsx`

    return {
      filename,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      data: excelBuffer,
      size: excelBuffer.length,
    }
  }

  /**
   * Export report to PDF format
   */
  private async exportToPDF(
    report: ReportResult,
    options: ExportOptions
  ): Promise<ExportResult> {
    // Using pdfkit for PDF generation
    const PDFDocument = (await import('pdfkit')).default

    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: options.pageSize || 'A4',
          layout: options.orientation || 'portrait',
          margin: 50,
        })

        const chunks: Buffer[] = []

        doc.on('data', (chunk) => chunks.push(chunk))
        doc.on('end', () => {
          const pdfBuffer = Buffer.concat(chunks)
          const filename = options.filename || `${report.reportName}_${Date.now()}.pdf`

          resolve({
            filename,
            mimeType: 'application/pdf',
            data: pdfBuffer,
            size: pdfBuffer.length,
          })
        })

        // Add title
        doc.fontSize(18).text(report.reportName, { align: 'center' })
        doc.moveDown()

        // Add generation date
        doc.fontSize(10).text(`Generated: ${report.generatedAt.toLocaleString()}`, {
          align: 'right',
        })
        doc.moveDown()

        // Add parameters if any
        if (Object.keys(report.parameters).length > 0) {
          doc.fontSize(12).text('Parameters:', { underline: true })
          Object.entries(report.parameters).forEach(([key, value]) => {
            doc.fontSize(10).text(`${key}: ${value}`)
          })
          doc.moveDown()
        }

        // Calculate column widths
        const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right
        const columnWidth = pageWidth / report.columns.length

        // Add table headers
        doc.fontSize(10).font('Helvetica-Bold')
        let xPos = doc.page.margins.left
        report.columns.forEach(col => {
          doc.text(col.label || col.field, xPos, doc.y, {
            width: columnWidth,
            align: 'left',
          })
          xPos += columnWidth
        })
        doc.moveDown()

        // Add horizontal line
        doc.moveTo(doc.page.margins.left, doc.y)
          .lineTo(doc.page.width - doc.page.margins.right, doc.y)
          .stroke()
        doc.moveDown(0.5)

        // Add data rows
        doc.font('Helvetica')
        report.data.forEach((row, index) => {
          // Check if we need a new page
          if (doc.y > doc.page.height - doc.page.margins.bottom - 50) {
            doc.addPage()
          }

          xPos = doc.page.margins.left
          const startY = doc.y

          report.columns.forEach(col => {
            const value = this.formatValue(row[col.field])
            doc.text(value, xPos, startY, {
              width: columnWidth,
              align: 'left',
            })
            xPos += columnWidth
          })

          doc.moveDown(0.5)
        })

        // Add summary if available
        if (report.summary && options.includeFooter !== false) {
          doc.moveDown()
          doc.moveTo(doc.page.margins.left, doc.y)
            .lineTo(doc.page.width - doc.page.margins.right, doc.y)
            .stroke()
          doc.moveDown()

          doc.fontSize(12).font('Helvetica-Bold').text('Summary:')
          doc.fontSize(10).font('Helvetica')
          Object.entries(report.summary).forEach(([key, value]) => {
            doc.text(`${key}: ${value}`)
          })
        }

        // Add footer
        doc.fontSize(8).text(
          `Page ${doc.bufferedPageRange().count} | Total Rows: ${report.totalRows}`,
          doc.page.margins.left,
          doc.page.height - doc.page.margins.bottom,
          { align: 'center' }
        )

        doc.end()
      } catch (error) {
        reject(error)
      }
    })
  }

  /**
   * Escape CSV value
   */
  private escapeCSV(value: string): string {
    if (value.includes(',') || value.includes('"') || value.includes('\n')) {
      return `"${value.replace(/"/g, '""')}"`
    }
    return value
  }

  /**
   * Format value for export
   */
  private formatValue(value: any): string {
    if (value === null || value === undefined) {
      return ''
    }
    if (value instanceof Date) {
      return value.toLocaleDateString()
    }
    if (typeof value === 'number') {
      return value.toLocaleString()
    }
    return String(value)
  }

  /**
   * Get file extension for format
   */
  getFileExtension(format: ExportFormat): string {
    switch (format) {
      case 'csv':
        return 'csv'
      case 'excel':
        return 'xlsx'
      case 'pdf':
        return 'pdf'
      default:
        return 'txt'
    }
  }

  /**
   * Get MIME type for format
   */
  getMimeType(format: ExportFormat): string {
    switch (format) {
      case 'csv':
        return 'text/csv'
      case 'excel':
        return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
      case 'pdf':
        return 'application/pdf'
      default:
        return 'text/plain'
    }
  }
}

export const reportExportService = new ReportExportService()
