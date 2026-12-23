/**
 * CSV helpers with formula-injection protection.
 *
 * Quoting a value protects the CSV *grammar* but not the spreadsheet that opens
 * it. Excel, LibreOffice and Google Sheets treat a leading `=`, `+`, `-`, `@`,
 * TAB or CR as the start of a formula even inside quotes, so exported ERP data
 * containing a value such as `=HYPERLINK("http://evil","click")` or
 * `=cmd|'/c calc'!A1` executes in the reader's spreadsheet.
 *
 * Since ERP exports carry customer-supplied text (names, notes, addresses,
 * transporter names), every exported cell must be neutralized.
 */

/** Characters that make a spreadsheet treat a cell as a formula. */
const FORMULA_PREFIXES = ['=', '+', '-', '@', '\t', '\r']

/**
 * Neutralize a value so no spreadsheet interprets it as a formula.
 * A single quote prefix is the conventional, widely supported mitigation.
 */
export function neutralizeFormula(value: string): string {
  if (typeof value !== 'string' || value.length === 0) return value
  // A plain signed number ("-1250.50", "+5") is data, not a formula; keep it
  // numeric so exported amounts stay usable.
  if (PLAIN_NUMBER.test(value)) return value
  return FORMULA_PREFIXES.includes(value[0]) ? `'${value}` : value
}
const PLAIN_NUMBER = /^[-+]?\d+(\.\d+)?$/

/**
 * Convert any value to a CSV-safe, formula-safe, fully quoted field.
 */
export function escapeCsvValue(value: unknown): string {
  if (value === null || value === undefined) return '""'

  let stringValue: string
  if (value instanceof Date) {
    stringValue = value.toISOString()
  } else if (typeof value === 'object') {
    stringValue = JSON.stringify(value)
  } else {
    stringValue = String(value)
  }

  stringValue = neutralizeFormula(stringValue)

  // Escape embedded quotes, then always quote so delimiters and newlines are safe.
  return `"${stringValue.replace(/"/g, '""')}"`
}

/** Build one CSV record from a list of values. */
export function toCsvRow(values: unknown[]): string {
  return values.map(escapeCsvValue).join(',')
}

/**
 * Build a complete CSV document.
 * Emits CRLF and a UTF-8 BOM so Excel on Windows decodes `₹` and Indic text
 * correctly instead of showing mojibake.
 */
export function buildCsv(rows: unknown[][], options?: { bom?: boolean }): string {
  const body = rows.map(toCsvRow).join('\r\n')
  return options?.bom === false ? body : `\uFEFF${body}`
}

/**
 * Parse a CSV document (RFC 4180: quoted fields, "" escapes, CRLF/LF, newlines inside
 * quotes) into rows of trimmed string cells. Strips a leading UTF-8 BOM, so files
 * written by buildCsv round-trip. Blank lines are skipped.
 */
export function parseCsv(text: string): string[][] {
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false

  const endField = () => {
    row.push(field.trim())
    field = ''
  }
  const endRow = () => {
    endField()
    if (row.some(cell => cell !== '')) rows.push(row)
    row = []
  }

  for (let i = 0; i < input.length; i++) {
    const ch = input[i]
    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          field += '"'
          i++
        } else {
          inQuotes = false
        }
      } else {
        field += ch
      }
    } else if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      endField()
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++
      endRow()
    } else {
      field += ch
    }
  }
  if (field !== '' || row.length > 0) endRow()
  return rows
}

/**
 * Download rows as a CSV file in the browser (header row first). Uses buildCsv, so
 * every cell is formula-neutralised and the file opens correctly in Excel.
 */
export function downloadCsv(filename: string, rows: unknown[][]): void {
  if (typeof document === 'undefined') return
  const blob = new Blob([buildCsv(rows)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 0)
}
