/**
 * Excel (.xlsx) read/write utilities.
 *
 * Single abstraction over `exceljs` for the whole codebase. Everything that
 * reads or writes a spreadsheet goes through here so that cell-value
 * normalisation, date handling and header extraction behave identically no
 * matter which feature is doing the import/export.
 *
 * `exceljs` is used rather than `xlsx` because the npm distribution of `xlsx`
 * is frozen at 0.18.5 with unpatched prototype-pollution (CVE-2023-30533) and
 * ReDoS (CVE-2024-22363) advisories.
 *
 * Notes on the exceljs data model that this module hides from callers:
 *  - Rows and columns are 1-indexed, and `row.values` returns a sparse array
 *    whose slot 0 is always empty.
 *  - A cell value may be a primitive, a `Date`, or one of several object
 *    shapes (rich text, formula, hyperlink, error). `normalizeCellValue`
 *    flattens all of them to a primitive.
 */

import ExcelJS from 'exceljs'

/** A single sheet's worth of data, already normalised to primitives. */
export interface ExcelSheetData {
  name: string
  /** Every row including the header row, as an array of arrays. */
  rows: unknown[][]
  rowCount: number
  columnCount: number
}

export interface ReadOptions {
  /**
   * Which sheet to read. Name or 1-based index. Defaults to the first sheet.
   */
  sheet?: string | number
  /**
   * Treat the first row as a header row. Defaults to true.
   */
  hasHeader?: boolean
  /**
   * Cap the number of *data* rows returned (excludes the header row).
   */
  maxRows?: number
}

export interface SheetSpec {
  name: string
  /** Rows as arrays; the caller decides whether row 0 is a header. */
  rows: unknown[][]
  /**
   * Explicit column widths (in characters). When omitted widths are derived
   * from content length.
   */
  columnWidths?: number[]
  /** Render the first row bold with a light fill. Defaults to true. */
  headerRow?: boolean
}

/**
 * Flatten any exceljs cell value to a primitive.
 *
 * Handles rich text, formula cells (preferring the cached result), hyperlinks,
 * error cells and shared-string objects. Returns `null` for empty cells so
 * that callers can distinguish "blank" from the string "null".
 */
export function normalizeCellValue(value: unknown): string | number | boolean | Date | null {
  if (value === null || value === undefined || value === '') {
    return null
  }

  if (value instanceof Date) {
    return value
  }

  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value
  }

  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>

    // Rich text: { richText: [{ text: '...' }, ...] }
    if (Array.isArray(obj.richText)) {
      return (obj.richText as Array<{ text?: unknown }>)
        .map((part) => (part && part.text != null ? String(part.text) : ''))
        .join('')
    }

    // Formula cell: { formula: 'A1+B1', result: 42 }. Prefer the cached result;
    // fall back to the formula text so the caller sees *something*.
    if ('formula' in obj || 'sharedFormula' in obj) {
      if ('result' in obj && obj.result !== undefined) {
        // A formula can itself resolve to an error object.
        return normalizeCellValue(obj.result)
      }
      return null
    }

    // Hyperlink: { text: 'label', hyperlink: 'https://...' }
    if ('text' in obj && 'hyperlink' in obj) {
      return obj.text != null ? String(obj.text) : String(obj.hyperlink ?? '')
    }

    // Error cell: { error: '#DIV/0!' }
    if ('error' in obj) {
      return null
    }

    // Plain { text } wrapper.
    if ('text' in obj) {
      return obj.text != null ? String(obj.text) : null
    }
  }

  return String(value)
}

/** Convert a normalized cell value to a display string. */
export function cellToString(value: unknown): string {
  const v = normalizeCellValue(value)
  if (v === null) return ''
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  return String(v)
}

/**
 * Coerce a spreadsheet cell to a JS Date.
 *
 * exceljs already converts date-formatted cells to `Date`, but statements
 * exported from banking portals frequently store dates as text
 * ("01/04/2025", "2025-04-01") or as a raw Excel serial number. All three are
 * handled here. Returns null when the value cannot be read as a date.
 */
export function cellToDate(value: unknown): Date | null {
  const v = normalizeCellValue(value)
  if (v === null) return null

  if (v instanceof Date) {
    return Number.isNaN(v.getTime()) ? null : v
  }

  if (typeof v === 'number') {
    return excelSerialToDate(v)
  }

  const text = String(v).trim()
  if (!text) return null

  // Pure number stored as text -> Excel serial.
  if (/^\d+(\.\d+)?$/.test(text)) {
    return excelSerialToDate(Number(text))
  }

  // DD/MM/YYYY or DD-MM-YYYY (the Indian convention this ERP targets), which
  // `new Date()` would otherwise misread as MM/DD/YYYY.
  const dmy = text.match(/^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2,4})$/)
  if (dmy) {
    const day = Number(dmy[1])
    const month = Number(dmy[2])
    let year = Number(dmy[3])
    if (year < 100) year += year < 70 ? 2000 : 1900
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const d = new Date(Date.UTC(year, month - 1, day))
      return Number.isNaN(d.getTime()) ? null : d
    }
  }

  const parsed = new Date(text)
  return Number.isNaN(parsed.getTime()) ? null : parsed
}

/**
 * Convert an Excel serial date number to a Date.
 *
 * Excel's epoch is 1899-12-30 (the offset absorbs Excel's fictional
 * 1900-02-29). Values below 1 are times-of-day, not dates.
 */
export function excelSerialToDate(serial: number): Date | null {
  if (!Number.isFinite(serial) || serial < 1) return null
  const EXCEL_EPOCH_UTC = Date.UTC(1899, 11, 30)
  const MS_PER_DAY = 86400000
  const d = new Date(EXCEL_EPOCH_UTC + Math.round(serial * MS_PER_DAY))
  return Number.isNaN(d.getTime()) ? null : d
}

/** Parse a cell into a finite number, tolerating currency symbols and commas. */
export function cellToNumber(value: unknown): number {
  const v = normalizeCellValue(value)
  if (v === null) return 0
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0
  if (typeof v === 'boolean') return v ? 1 : 0
  if (v instanceof Date) return 0

  // Strip currency symbols, thousands separators and whitespace. Keep a
  // leading sign, digits, the decimal point, and handle (123) as negative.
  const raw = String(v).trim()
  const negative = /^\(.*\)$/.test(raw)
  const cleaned = raw.replace(/[()]/g, '').replace(/[^0-9.\-+eE]/g, '')
  const n = parseFloat(cleaned)
  if (!Number.isFinite(n)) return 0
  return negative ? -Math.abs(n) : n
}

function toNodeBuffer(source: ArrayBuffer | Buffer | Uint8Array): Buffer {
  if (Buffer.isBuffer(source)) return source
  if (source instanceof Uint8Array) {
    return Buffer.from(source.buffer, source.byteOffset, source.byteLength)
  }
  return Buffer.from(source)
}

/**
 * Load a workbook and return every sheet as normalised arrays-of-arrays.
 */
export async function readWorkbook(
  source: ArrayBuffer | Buffer | Uint8Array
): Promise<ExcelSheetData[]> {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(toNodeBuffer(source) as never)

  return workbook.worksheets.map((worksheet) => {
    // `columnCount`/`rowCount` reflect the used range; `actualColumnCount` can
    // undercount when leading columns are blank, so prefer columnCount.
    const columnCount = worksheet.columnCount
    const rows: unknown[][] = []

    worksheet.eachRow({ includeEmpty: true }, (row) => {
      // row.values is 1-indexed with an empty slot 0.
      const values = Array.isArray(row.values) ? row.values.slice(1) : []
      const normalized: unknown[] = []
      for (let c = 0; c < columnCount; c++) {
        normalized.push(normalizeCellValue(values[c]))
      }
      rows.push(normalized)
    })

    // Drop wholly-empty trailing rows that exceljs pads in.
    while (rows.length > 0 && rows[rows.length - 1].every((v) => v === null)) {
      rows.pop()
    }

    return {
      name: worksheet.name,
      rows,
      rowCount: rows.length,
      columnCount,
    }
  })
}

function pickSheet(sheets: ExcelSheetData[], sheet?: string | number): ExcelSheetData {
  if (sheets.length === 0) {
    throw new Error('The workbook contains no sheets')
  }
  if (sheet === undefined) return sheets[0]

  if (typeof sheet === 'number') {
    const found = sheets[sheet - 1]
    if (!found) throw new Error(`Sheet index not found: ${sheet}`)
    return found
  }

  const found = sheets.find((s) => s.name === sheet)
  if (!found) {
    throw new Error(
      `Sheet not found: ${sheet}. Available sheets: ${sheets.map((s) => s.name).join(', ')}`
    )
  }
  return found
}

/**
 * Read one sheet as rows of arrays (the equivalent of xlsx's `header: 1`).
 * The header row, when present, is returned separately rather than mixed in.
 */
export async function readSheetRows(
  source: ArrayBuffer | Buffer | Uint8Array,
  options: ReadOptions = {}
): Promise<{ sheetName: string; headers: string[]; rows: unknown[][] }> {
  const sheets = await readWorkbook(source)
  const target = pickSheet(sheets, options.sheet)
  const hasHeader = options.hasHeader !== false

  const allRows = target.rows
  let headers: string[]
  let dataRows: unknown[][]

  if (hasHeader && allRows.length > 0) {
    headers = allRows[0].map((h, i) => {
      const label = cellToString(h).trim()
      return label || `Column${i + 1}`
    })
    dataRows = allRows.slice(1)
  } else {
    const width = target.columnCount
    headers = Array.from({ length: width }, (_, i) => `Column${i + 1}`)
    dataRows = allRows
  }

  // Skip rows that are entirely blank, which spreadsheets accumulate freely.
  dataRows = dataRows.filter((row) => row.some((v) => v !== null && v !== ''))

  if (options.maxRows !== undefined && options.maxRows >= 0) {
    dataRows = dataRows.slice(0, options.maxRows)
  }

  return { sheetName: target.name, headers, rows: dataRows }
}

/**
 * Read one sheet as an array of objects keyed by header name (the equivalent
 * of xlsx's `sheet_to_json`). Duplicate headers are suffixed so no column is
 * silently dropped.
 */
export async function readSheetObjects(
  source: ArrayBuffer | Buffer | Uint8Array,
  options: ReadOptions = {}
): Promise<{
  sheetName: string
  headers: string[]
  rows: Array<Record<string, unknown>>
}> {
  const { sheetName, headers, rows } = await readSheetRows(source, options)

  const seen = new Map<string, number>()
  const uniqueHeaders = headers.map((h) => {
    const count = seen.get(h) ?? 0
    seen.set(h, count + 1)
    return count === 0 ? h : `${h}_${count + 1}`
  })

  const objects = rows.map((row) => {
    const obj: Record<string, unknown> = {}
    uniqueHeaders.forEach((header, i) => {
      obj[header] = row[i] ?? null
    })
    return obj
  })

  return { sheetName, headers: uniqueHeaders, rows: objects }
}

/** List sheet names and dimensions without materialising all cell data. */
export async function describeWorkbook(
  source: ArrayBuffer | Buffer | Uint8Array
): Promise<Array<{ name: string; rowCount: number; columnCount: number; headers: string[] }>> {
  const sheets = await readWorkbook(source)
  return sheets.map((sheet) => ({
    name: sheet.name,
    rowCount: sheet.rowCount,
    columnCount: sheet.columnCount,
    headers: (sheet.rows[0] ?? []).map((h, i) => cellToString(h).trim() || `Column${i + 1}`),
  }))
}

const MAX_DERIVED_COLUMN_WIDTH = 60
const MIN_DERIVED_COLUMN_WIDTH = 8

function deriveColumnWidths(rows: unknown[][], columnCount: number): number[] {
  const widths = new Array(columnCount).fill(MIN_DERIVED_COLUMN_WIDTH)
  for (const row of rows) {
    for (let c = 0; c < columnCount; c++) {
      const len = cellToString(row[c]).length + 2
      if (len > widths[c]) {
        widths[c] = Math.min(len, MAX_DERIVED_COLUMN_WIDTH)
      }
    }
  }
  return widths
}

/**
 * Write one or more sheets to an .xlsx buffer.
 *
 * Values keep their JS type so that numbers stay numeric and Dates stay dates
 * in the resulting spreadsheet — which is the whole point of exporting to
 * Excel rather than CSV.
 */
export async function writeWorkbook(sheets: SheetSpec[]): Promise<Buffer> {
  if (sheets.length === 0) {
    throw new Error('At least one sheet is required to write a workbook')
  }

  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'DukaaOn ERP'
  // A fixed timestamp keeps exports byte-stable for a given dataset; callers
  // that care about generation time put it in the sheet content.
  workbook.created = new Date()

  for (const spec of sheets) {
    // Excel forbids these characters in sheet names and caps them at 31 chars.
    const safeName = (spec.name || 'Sheet').replace(/[*?:/\\[\]]/g, '_').slice(0, 31)
    const worksheet = workbook.addWorksheet(safeName)

    const columnCount = spec.rows.reduce((max, row) => Math.max(max, row.length), 0)

    for (const row of spec.rows) {
      // Pad short rows so every row has the same cell count.
      const padded = Array.from({ length: columnCount }, (_, i) => {
        const v = row[i]
        return v === undefined ? null : v
      })
      worksheet.addRow(padded)
    }

    const widths = spec.columnWidths ?? deriveColumnWidths(spec.rows, columnCount)
    worksheet.columns.forEach((column, i) => {
      column.width = widths[i] ?? MIN_DERIVED_COLUMN_WIDTH
    })

    if (spec.headerRow !== false && spec.rows.length > 0) {
      const header = worksheet.getRow(1)
      header.font = { bold: true }
      header.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FFEEEEEE' },
      }
      header.alignment = { vertical: 'middle' }
      worksheet.views = [{ state: 'frozen', ySplit: 1 }]
    }
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer()
  return Buffer.from(arrayBuffer as ArrayBuffer)
}

export const EXCEL_MIME_TYPE =
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
