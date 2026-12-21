/**
 * Report Export Service
 *
 * Handles exporting reports to various formats (PDF, Excel, CSV)
 * Requirements: 16.4
 */

import { ReportResult } from './report-service'
import { ApiError, ErrorCode } from '@/lib/utils/errors'
import { neutralizeFormula } from '@/lib/utils/csv'
import { writeWorkbook, EXCEL_MIME_TYPE } from '@/lib/utils/excel'
import { registerPdfFonts } from '@/lib/services/pdf/fonts'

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
   * Export report to CSV format.
   *
   * Emits CRLF line endings and a UTF-8 BOM. The BOM matters: without it Excel
   * on Windows decodes the file as the local ANSI codepage, so `₹` and any
   * Indic text arrive as mojibake — a silent corruption of every export.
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

    // Mirror the summary block that the Excel and PDF exports include, so the
    // three formats carry the same information.
    if (report.summary && options.includeFooter !== false) {
      const summaryEntries = Object.entries(report.summary)
      if (summaryEntries.length > 0) {
        lines.push('')
        lines.push(this.escapeCSV('Summary'))
        summaryEntries.forEach(([key, value]) => {
          lines.push(`${this.escapeCSV(key)},${this.escapeCSV(this.formatValue(value))}`)
        })
      }
    }

    const UTF8_BOM = '﻿'
    const csvContent = UTF8_BOM + lines.join('\r\n')
    const filename =
      options.filename || `${this.slugify(report.reportName)}_${this.timestamp(report)}.csv`

    return {
      filename,
      mimeType: 'text/csv; charset=utf-8',
      data: csvContent,
      size: Buffer.byteLength(csvContent, 'utf8'),
    }
  }

  /**
   * Export report to Excel format
   *
   * Cell values keep their native JS type (numbers stay numeric, dates stay
   * dates) so the resulting workbook is sortable and formula-friendly — the
   * reason to pick Excel over CSV in the first place.
   */
  private async exportToExcel(
    report: ReportResult,
    options: ExportOptions
  ): Promise<ExportResult> {
    const rows: unknown[][] = []

    // Add headers
    const includeHeaders = options.includeHeaders !== false
    if (includeHeaders) {
      rows.push(report.columns.map(col => col.label || col.field))
    }

    // Add data rows, preserving numeric/date types.
    report.data.forEach(row => {
      rows.push(report.columns.map(col => this.toCellValue(row[col.field])))
    })

    // Add summary if available
    if (report.summary && options.includeFooter !== false) {
      rows.push([])
      rows.push(['Summary'])
      Object.entries(report.summary).forEach(([key, value]) => {
        rows.push([key, this.toCellValue(value)])
      })
    }

    const excelBuffer = await writeWorkbook([
      {
        name: report.reportName || 'Report',
        rows,
        headerRow: includeHeaders,
      },
    ])

    const filename = options.filename || `${this.slugify(report.reportName)}_${this.timestamp(report)}.xlsx`

    return {
      filename,
      mimeType: EXCEL_MIME_TYPE,
      data: excelBuffer,
      size: excelBuffer.length,
    }
  }

  /**
   * Export report to PDF format.
   *
   * Renders a paginating table: column widths are derived from content, every
   * page repeats the header row, row heights are measured before drawing so
   * wrapped cells never overlap the next row, and the footer is stamped on
   * every page once the total page count is known.
   */
  private async exportToPDF(
    report: ReportResult,
    options: ExportOptions
  ): Promise<ExportResult> {
    const PDFDocument = (await import('pdfkit')).default

    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: options.pageSize || 'A4',
          layout: options.orientation || 'portrait',
          margin: 40,
          bufferPages: true, // needed to stamp footers after the fact
          info: {
            Title: report.reportName,
            Creator: 'DukaaOn ERP',
          },
        })

        const chunks: Buffer[] = []
        doc.on('data', (chunk: Buffer) => chunks.push(chunk))
        doc.on('error', reject)
        doc.on('end', () => {
          const pdfBuffer = Buffer.concat(chunks)
          const filename =
            options.filename ||
            `${this.slugify(report.reportName)}_${this.timestamp(report)}.pdf`

          resolve({
            filename,
            mimeType: 'application/pdf',
            data: pdfBuffer,
            size: pdfBuffer.length,
          })
        })

        const fonts = registerPdfFonts(doc)
        const left = doc.page.margins.left
        const right = doc.page.margins.right
        const contentWidth = doc.page.width - left - right
        // Reserve space at the bottom for the footer line.
        const bottomLimit = doc.page.height - doc.page.margins.bottom - 24

        const HEADER_FONT_SIZE = 9
        const BODY_FONT_SIZE = 8.5
        const CELL_PAD = 4

        // ---- Title block ------------------------------------------------
        doc.font(fonts.bold).fontSize(16).text(report.reportName, { align: 'center' })
        doc.moveDown(0.3)

        const generatedAt = this.toDate(report.generatedAt)
        doc
          .font(fonts.regular)
          .fontSize(8)
          .fillColor('#555555')
          .text(`Generated: ${generatedAt ? generatedAt.toISOString().replace('T', ' ').slice(0, 19) : '—'} UTC`, {
            align: 'right',
          })
        doc.fillColor('#000000')

        // ---- Parameters --------------------------------------------------
        const parameters = report.parameters ?? {}
        if (Object.keys(parameters).length > 0) {
          doc.moveDown(0.5)
          doc.font(fonts.bold).fontSize(9).text('Parameters')
          doc.font(fonts.regular).fontSize(8)
          Object.entries(parameters).forEach(([key, value]) => {
            doc.text(`${key}: ${this.formatValue(value)}`, { width: contentWidth })
          })
        }

        doc.moveDown(0.6)

        // ---- Column widths ----------------------------------------------
        const columns = report.columns ?? []
        if (columns.length === 0) {
          doc.font(fonts.regular).fontSize(10).text('This report has no columns to display.')
          doc.end()
          return
        }

        const headerLabels = columns.map((col) => col.label || col.field)
        const bodyRows = (report.data ?? []).map((row) =>
          columns.map((col) => this.formatValue(row[col.field]))
        )
        const columnWidths = this.computeColumnWidths(
          doc,
          headerLabels,
          bodyRows,
          contentWidth,
          fonts,
          HEADER_FONT_SIZE,
          BODY_FONT_SIZE,
          CELL_PAD
        )

        // ---- Table rendering --------------------------------------------
        const drawHeaderRow = (): void => {
          const y = doc.y
          const height =
            this.measureRowHeight(doc, headerLabels, columnWidths, fonts.bold, HEADER_FONT_SIZE, CELL_PAD)

          doc.save()
          doc.rect(left, y, contentWidth, height).fill('#F0F0F0')
          doc.restore()

          doc.font(fonts.bold).fontSize(HEADER_FONT_SIZE).fillColor('#000000')
          let x = left
          headerLabels.forEach((label, i) => {
            doc.text(label, x + CELL_PAD, y + CELL_PAD, {
              width: columnWidths[i] - CELL_PAD * 2,
              align: 'left',
            })
            x += columnWidths[i]
          })

          doc
            .moveTo(left, y + height)
            .lineTo(left + contentWidth, y + height)
            .lineWidth(0.7)
            .strokeColor('#888888')
            .stroke()

          doc.y = y + height
        }

        drawHeaderRow()

        doc.font(fonts.regular).fontSize(BODY_FONT_SIZE)
        bodyRows.forEach((cells, rowIndex) => {
          const rowHeight = this.measureRowHeight(
            doc,
            cells,
            columnWidths,
            fonts.regular,
            BODY_FONT_SIZE,
            CELL_PAD
          )

          // Page break *before* drawing, so a row is never split or overlapped.
          if (doc.y + rowHeight > bottomLimit) {
            doc.addPage()
            doc.y = doc.page.margins.top
            drawHeaderRow()
            doc.font(fonts.regular).fontSize(BODY_FONT_SIZE)
          }

          const y = doc.y

          // Zebra striping aids readability on wide tables.
          if (rowIndex % 2 === 1) {
            doc.save()
            doc.rect(left, y, contentWidth, rowHeight).fill('#FAFAFA')
            doc.restore()
            doc.font(fonts.regular).fontSize(BODY_FONT_SIZE).fillColor('#000000')
          }

          let x = left
          cells.forEach((cell, i) => {
            const column = columns[i]
            const numeric = this.isNumericColumn(column)
            doc.text(cell, x + CELL_PAD, y + CELL_PAD, {
              width: columnWidths[i] - CELL_PAD * 2,
              align: numeric ? 'right' : 'left',
            })
            x += columnWidths[i]
          })

          doc.y = y + rowHeight
        })

        if (bodyRows.length === 0) {
          doc.moveDown(0.5)
          doc.font(fonts.regular).fontSize(9).fillColor('#666666')
          doc.text('No rows matched the report parameters.', left, doc.y, {
            width: contentWidth,
            align: 'center',
          })
          doc.fillColor('#000000')
        }

        // ---- Summary -----------------------------------------------------
        if (report.summary && options.includeFooter !== false) {
          const summaryEntries = Object.entries(report.summary)
          if (summaryEntries.length > 0) {
            const needed = 24 + summaryEntries.length * 13
            if (doc.y + needed > bottomLimit) {
              doc.addPage()
              doc.y = doc.page.margins.top
            }

            doc.moveDown(0.8)
            doc
              .moveTo(left, doc.y)
              .lineTo(left + contentWidth, doc.y)
              .lineWidth(0.7)
              .strokeColor('#888888')
              .stroke()
            doc.moveDown(0.5)

            doc.font(fonts.bold).fontSize(10).fillColor('#000000').text('Summary')
            doc.font(fonts.regular).fontSize(9)
            summaryEntries.forEach(([key, value]) => {
              doc.text(`${key}: ${this.formatValue(value)}`, { width: contentWidth })
            })
          }
        }

        // ---- Footer on every page ----------------------------------------
        const range = doc.bufferedPageRange()
        for (let i = 0; i < range.count; i++) {
          doc.switchToPage(range.start + i)
          const footerY = doc.page.height - doc.page.margins.bottom - 12
          doc.font(fonts.regular).fontSize(7.5).fillColor('#666666')
          doc.text(
            `${report.reportName}  •  Page ${i + 1} of ${range.count}  •  ${report.totalRows ?? bodyRows.length} row(s)`,
            doc.page.margins.left,
            footerY,
            {
              width: doc.page.width - doc.page.margins.left - doc.page.margins.right,
              align: 'center',
              lineBreak: false,
            }
          )
        }

        doc.end()
      } catch (error) {
        reject(error)
      }
    })
  }

  /**
   * Distribute the available width across columns proportionally to the widest
   * content each holds, with a floor so narrow columns stay readable and a cap
   * so one long free-text column cannot starve the rest.
   */
  private computeColumnWidths(
    doc: PDFKit.PDFDocument,
    headers: string[],
    rows: string[][],
    contentWidth: number,
    fonts: { regular: string; bold: string },
    headerFontSize: number,
    bodyFontSize: number,
    cellPad: number
  ): number[] {
    const count = headers.length
    // Sample at most 200 rows: enough to size columns well, cheap on big reports.
    const sample = rows.slice(0, 200)

    const natural = headers.map((header, i) => {
      doc.font(fonts.bold).fontSize(headerFontSize)
      let widest = doc.widthOfString(header)

      doc.font(fonts.regular).fontSize(bodyFontSize)
      for (const row of sample) {
        const text = row[i] ?? ''
        // Measure the longest single word too, so we don't size below the point
        // where a token must break mid-word.
        const w = doc.widthOfString(text.length > 120 ? text.slice(0, 120) : text)
        if (w > widest) widest = w
      }
      return widest + cellPad * 2
    })

    const MIN_WIDTH = Math.min(38, contentWidth / count)
    const MAX_WIDTH = contentWidth * 0.4

    const clamped = natural.map((w) => Math.max(MIN_WIDTH, Math.min(w, MAX_WIDTH)))
    const total = clamped.reduce((a, b) => a + b, 0)

    if (total <= contentWidth) {
      // Distribute the slack proportionally so the table fills the page width.
      const slack = contentWidth - total
      return clamped.map((w) => w + (slack * w) / total)
    }

    // Over budget: scale down, but never below MIN_WIDTH. Columns already at
    // the floor are excluded from the shrinking pool.
    const widths = [...clamped]
    let excess = total - contentWidth
    for (let guard = 0; guard < 12 && excess > 0.5; guard++) {
      const shrinkable = widths
        .map((w, i) => ({ w, i }))
        .filter(({ w }) => w > MIN_WIDTH + 0.5)
      if (shrinkable.length === 0) break

      const pool = shrinkable.reduce((a, { w }) => a + (w - MIN_WIDTH), 0)
      if (pool <= 0) break

      const step = Math.min(excess, pool)
      for (const { w, i } of shrinkable) {
        widths[i] = w - (step * (w - MIN_WIDTH)) / pool
      }
      excess = widths.reduce((a, b) => a + b, 0) - contentWidth
    }

    return widths
  }

  /**
   * Height a row needs once every cell has wrapped inside its column width.
   * Measured with the same font/size that will draw it.
   */
  private measureRowHeight(
    doc: PDFKit.PDFDocument,
    cells: string[],
    columnWidths: number[],
    font: string,
    fontSize: number,
    cellPad: number
  ): number {
    doc.font(font).fontSize(fontSize)
    let tallest = fontSize + 2

    cells.forEach((cell, i) => {
      const width = columnWidths[i] - cellPad * 2
      if (width <= 0) return
      const h = doc.heightOfString(cell || ' ', { width })
      if (h > tallest) tallest = h
    })

    return tallest + cellPad * 2
  }

  /** Right-align columns that hold numbers or money. */
  private isNumericColumn(column: { type?: string; field?: string } | undefined): boolean {
    if (!column) return false
    const type = (column.type ?? '').toLowerCase()
    return (
      type === 'number' ||
      type === 'currency' ||
      type === 'decimal' ||
      type === 'integer' ||
      type === 'percent'
    )
  }

  /** Coerce a possibly-stringified timestamp into a Date. */
  private toDate(value: unknown): Date | null {
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? null : value
    }
    if (typeof value === 'string' || typeof value === 'number') {
      const d = new Date(value)
      return Number.isNaN(d.getTime()) ? null : d
    }
    return null
  }
  /**
   * Escape a value for CSV output.
   *
   * Beyond RFC 4180 quoting this also neutralises spreadsheet formula
   * injection: a cell whose text begins with `=`, `+`, `-`, `@`, tab or CR is
   * evaluated as a formula by Excel/Sheets/LibreOffice when the CSV is opened,
   * which turns an exported report into an attack vector against whoever opens
   * it. Prefixing a single quote forces the value to be read as text.
   */
  private escapeCSV(value: string): string {
    // Shared neutralisation (keeps plain signed numbers numeric).
    const out = neutralizeFormula(value)

    if (
      out.includes(',') ||
      out.includes('"') ||
      out.includes('\n') ||
      out.includes('\r') ||
      out.startsWith("'")
    ) {
      return `"${out.replace(/"/g, '""')}"`
    }
    return out
  }

  /**
   * Format a value as text for CSV/PDF output.
   *
   * Numbers are emitted unformatted and dates as ISO `YYYY-MM-DD` so that the
   * output stays machine-readable and can be re-imported without locale
   * guesswork. Human-facing grouping is the spreadsheet's job, not the
   * exporter's.
   */
  private formatValue(value: unknown): string {
    if (value === null || value === undefined) {
      return ''
    }
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? '' : value.toISOString().slice(0, 10)
    }
    if (typeof value === 'number') {
      return Number.isFinite(value) ? String(value) : ''
    }
    if (typeof value === 'boolean') {
      return value ? 'Yes' : 'No'
    }
    if (typeof value === 'object') {
      return JSON.stringify(value)
    }
    return String(value)
  }

  /**
   * Coerce a value into something Excel should store natively, so numbers stay
   * numeric and dates stay dates in the workbook.
   */
  private toCellValue(value: unknown): string | number | boolean | Date | null {
    if (value === null || value === undefined) {
      return null
    }
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? null : value
    }
    if (typeof value === 'number') {
      return Number.isFinite(value) ? value : null
    }
    if (typeof value === 'boolean' || typeof value === 'string') {
      return value
    }
    return JSON.stringify(value)
  }

  /** Make a report name safe to use inside a download filename. */
  private slugify(name: string): string {
    const slug = (name || 'report')
      .trim()
      .replace(/[^\w\s-]/g, '')
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase()
    return slug || 'report'
  }

  /** Stable, sortable timestamp for filenames: `YYYYMMDD-HHmmss`. */
  private timestamp(report: ReportResult): string {
    const d = report.generatedAt instanceof Date ? report.generatedAt : new Date()
    const iso = (Number.isNaN(d.getTime()) ? new Date() : d).toISOString()
    return `${iso.slice(0, 10).replace(/-/g, '')}-${iso.slice(11, 19).replace(/:/g, '')}`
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
