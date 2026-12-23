// @ts-nocheck
/**
 * Invoice PDF Generator Service
 * 
 * Server-side PDF generation for invoices using PDFKit
 * Generates professional PDF invoices with proper formatting
 */

import PDFDocument from 'pdfkit'
import { createClient } from '@/lib/supabase'
import { Database } from '@/types/database'
import { registerPdfFonts } from '@/lib/services/pdf/fonts'
import { amountInWords } from '@/lib/services/pdf/amount-in-words'
import { STATE_NAMES } from '@/lib/utils/gstin-validator'

type InvoiceData = Database['public']['Tables']['invoices']['Row'] & {
  customer?: Database['public']['Tables']['customers']['Row']
  invoice_items?: Database['public']['Tables']['invoice_items']['Row'][]
  company?: Database['public']['Tables']['companies']['Row']
}

interface PDFOptions {
  template?: 'modern' | 'classic' | 'minimal'
  includeWatermark?: boolean
}

/** Font names chosen for the current document, stashed so the static render helpers can reach them. */
type DocFonts = { regular: string; bold: string; embedded?: boolean }
const DOC_FONTS = new WeakMap<object, DocFonts>()

/**
 * Format an amount the way an Indian invoice should read: grouped thousands and
 * exactly two decimals. Previously totals were rendered with `toFixed(2)` on line
 * items but bare numbers for the summary, producing "₹1000.0" next to "₹500.00".
 */
const money = (value: unknown, rupeeSign = true): string =>
  `${rupeeSign ? '₹' : 'Rs. '}${Number(value ?? 0).toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`

/**
 * dd/mm/yyyy. `new Date('2027-01-06').toLocaleDateString('en-IN')` printed "6/1/2027" next
 * to "22/12/2026" (no zero padding), and a bare date string is parsed as UTC midnight,
 * which can shift the day. A yyyy-mm-dd value is formatted from its own parts.
 */
const fmtDate = (value: unknown): string => {
  if (!value) return ''
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value))
  if (m) return `${m[3]}/${m[2]}/${m[1]}`
  const d = new Date(String(value))
  return Number.isNaN(d.getTime())
    ? String(value)
    : `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`
}

const num = (value: unknown): number => {
  const n = Number(value)
  return Number.isFinite(n) ? n : 0
}
const has = (value: unknown): boolean => value !== null && value !== undefined && value !== ''
const round2 = (n: number): number => Math.round((n + Number.EPSILON) * 100) / 100
/** "18%", "0.25%": the GST rate as printed (CGST Rule 46 requires the rate on each line). */
const ratePct = (rate: unknown): string => `${Number(num(rate).toFixed(2))}%`
/** Registered seller: a tax invoice or credit note, which must show GST rates and amounts. */
const showsGst = (invoice: any): boolean => !!String(invoice?.company?.gst_number || '').trim()

/**
 * Per-line amounts as STORED by erp_create_invoice. Recomputing `quantity * unit_price`
 * ignored the line discount and tax-inclusive pricing, so the printed line total
 * disagreed with the invoice total on any discounted or MRP-priced line.
 */
interface LineAmounts {
  taxable: number
  tax: number
  cgst: number
  sgst: number
  igst: number
  total: number
}

function lineAmounts(item: any, invoice: any): LineAmounts {
  const qty = num(item.quantity)
  const price = num(item.unit_price)
  const rate = num(item.tax_rate)
  const discountPct = num(item.discount_percentage)

  const taxable = has(item.taxable_amount)
    ? num(item.taxable_amount)
    : round2(qty * price * (1 - discountPct / 100))
  const tax = has(item.tax_amount) ? num(item.tax_amount) : round2((taxable * rate) / 100)
  const total = has(item.total_amount) ? num(item.total_amount) : round2(taxable + tax)

  let cgst = num(item.cgst_amount)
  let sgst = num(item.sgst_amount)
  let igst = num(item.igst_amount)
  if (!has(item.cgst_amount) && !has(item.sgst_amount) && !has(item.igst_amount)) {
    // Older rows without a stored split: follow the invoice header's split.
    if (num(invoice.igst_amount) > 0 || invoice.is_interstate) {
      igst = tax
    } else {
      sgst = round2(tax / 2)
      cgst = round2(tax - sgst)
    }
  }
  return { taxable, tax, cgst, sgst, igst, total }
}

type AddressParts = {
  street?: string
  city?: string
  state?: string
  zip?: string
  pincode?: string
  country?: string
}

/**
 * Addresses arrive in three shapes across this schema: a JSON object (seller_details),
 * a JSON string, or plain text (warehouses.address). The previous code called
 * `JSON.parse` on any string, so a plain-text address threw a SyntaxError and the
 * caller reported the generic "Failed to generate PDF".
 */
/** Addresses saved from the map start with a Google plus code ("9RVR+X37, ..."); not for print. */
const stripPlusCode = (s: unknown): string | undefined =>
  typeof s === 'string' ? s.replace(/^\s*[23456789CFGHJMPQRVWX]{4,8}\+[23456789CFGHJMPQRVWX]{2,3}\s*,?\s*/i, '') : (s as undefined)

const parseAddress = (value: unknown): AddressParts => {
  const parts = parseAddressRaw(value)
  return parts.street ? { ...parts, street: stripPlusCode(parts.street) } : parts
}

const parseAddressRaw = (value: unknown): AddressParts => {
  if (!value) return {}
  if (typeof value === 'object') return value as AddressParts

  if (typeof value === 'string') {
    const trimmed = value.trim()
    if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed)
        if (parsed && typeof parsed === 'object') return parsed as AddressParts
      } catch {
        // fall through and treat it as a single line
      }
    }
    return trimmed ? { street: trimmed } : {}
  }

  return {}
}

export class InvoicePDFGenerator {
  /**
   * Fonts for this document. `registerPdfFonts` embeds NotoSans when the TTFs are
   * present, which is what makes the Rupee sign (U+20B9) render — the built-in
   * Helvetica is WinAnsi-encoded and silently degrades ₹ to "¹".
   */
  private static fonts(doc: PDFKit.PDFDocument): DocFonts {
    return DOC_FONTS.get(doc as unknown as object) ?? { regular: 'Helvetica', bold: 'Helvetica-Bold' }
  }
  /**
   * Generate PDF buffer from invoice data
   */
  static async generatePDF(
    invoiceData: InvoiceData,
    options: PDFOptions = {}
  ): Promise<Buffer> {
    const { template = 'modern', includeWatermark = false } = options

    return new Promise((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          margins: { top: 50, bottom: 50, left: 50, right: 50 },
        })

        // Embed Rupee-capable fonts before any text is written.
        const fonts = registerPdfFonts(doc)
        DOC_FONTS.set(doc as unknown as object, {
          regular: fonts.regular,
          bold: fonts.bold,
          embedded: fonts.embedded,
        })

        const buffers: Buffer[] = []
        doc.on('data', buffers.push.bind(buffers))
        doc.on('end', () => {
          const pdfBuffer = Buffer.concat(buffers)
          resolve(pdfBuffer)
        })
        doc.on('error', reject)

        // Apply template-specific styling
        this.applyTemplate(doc, template)

        // Generate PDF content
        this.generateHeader(doc, invoiceData, template)
        this.generateCompanyInfo(doc, invoiceData, template)
        this.generateInvoiceDetails(doc, invoiceData, template)
        this.generateCustomerInfo(doc, invoiceData, template)
        this.generateItemsTable(doc, invoiceData, template)
        this.generateTotals(doc, invoiceData, template)
        this.generateHsnSummary(doc, invoiceData)
        this.generateFooter(doc, invoiceData, template)

        if (includeWatermark) {
          this.addWatermark(doc)
        }

        doc.end()
      } catch (error) {
        reject(error)
      }
    })
  }

  /**
   * Apply template-specific styling
   */
  private static applyTemplate(
    doc: PDFDocument,
    template: string
  ): void {
    switch (template) {
      case 'classic':
        // Classic template uses serif fonts
        break
      case 'minimal':
        // Minimal template uses clean lines
        break
      default: // modern
        // Modern template uses sans-serif
        break
    }
  }

  /**
   * Generate invoice header
   */
  private static generateHeader(
    doc: PDFDocument,
    invoice: InvoiceData,
    template: string
  ): void {
    const company = invoice.company
    const companyName = company?.name || 'Company Name'
    const companyAddress = parseAddress(company?.address)

    // Title. A GST-registered seller issues a TAX INVOICE (CGST Rule 46); an unregistered
    // one (no GSTIN, no tax charged) issues a BILL OF SUPPLY. A credit note is its own type.
    const inv: any = invoice
    const sellerGstin = String((company as any)?.gst_number || '').trim().toUpperCase()
    const title = inv.reverses_invoice_id || num(inv.total_amount) < 0
      ? 'CREDIT NOTE'
      : sellerGstin
        ? 'TAX INVOICE'
        : 'BILL OF SUPPLY'
    doc
      .fontSize(22)
      .font(this.fonts(doc).bold)
      .text(title, { align: 'center' })
      .moveDown(0.5)

    // Company info
    doc
      .fontSize(12)
      .font(this.fonts(doc).bold)
      .text(companyName, { align: 'left' })
      .fontSize(10)
      .font(this.fonts(doc).regular)
    if (sellerGstin) {
      doc.font(this.fonts(doc).bold).text(`GSTIN: ${sellerGstin}`).font(this.fonts(doc).regular)
    }

    if (companyAddress.street) {
      doc.text(companyAddress.street)
    }
    if (companyAddress.city || companyAddress.state || companyAddress.zip) {
      const addressParts = [
        companyAddress.city,
        companyAddress.state,
        companyAddress.zip,
      ]
        .filter(Boolean)
        .join(', ')
      doc.text(addressParts)
    }
    if (companyAddress.country) {
      doc.text(companyAddress.country)
    }

    doc.moveDown(1)
  }

  /**
   * Generate company information
   */
  private static generateCompanyInfo(
    doc: PDFDocument,
    invoice: InvoiceData,
    template: string
  ): void {
    // This can be expanded with logo, contact info, etc.
  }

  /**
   * Generate invoice details (invoice number, date, etc.)
   */
  private static generateInvoiceDetails(
    doc: PDFDocument,
    invoice: InvoiceData,
    template: string
  ): void {
    // Values used to be written at x=500 with no width. On A4 that leaves only ~45pt
    // before the right margin, so pdfkit wrapped them mid-word ("E2E-" / "FIX-001").
    // The two columns are now sized to fit inside the printable area.
    const rightEdge = doc.page.width - doc.page.margins.right
    const valueWidth = 95
    const labelWidth = 100
    const valueX = rightEdge - valueWidth
    const startX = valueX - labelWidth
    let currentY = doc.y

    const row = (label: string, value: string) => {
      doc
        .font(this.fonts(doc).bold)
        .text(label, startX, currentY, { width: labelWidth })
        .font(this.fonts(doc).regular)
        .text(value, valueX, currentY, { width: valueWidth, lineBreak: false, ellipsis: true })
      currentY += 20
    }

    doc.fontSize(10)
    const inv: any = invoice
    row('Invoice Number:', invoice.invoice_number || 'N/A')
    row('Invoice Date:', fmtDate(invoice.invoice_date) || 'N/A')
    if (invoice.due_date) {
      row('Due Date:', fmtDate(invoice.due_date))
    }
    // Place of supply (state name and code) is mandatory on a tax invoice.
    if (inv.place_of_supply) {
      const code = String(inv.place_of_supply)
      row('Place of Supply:', STATE_NAMES[code] ? `${STATE_NAMES[code]} (${code})` : code)
    }

    // Return the cursor to the left margin; the customer block that follows uses the
    // flowing layout and would otherwise inherit x=valueX and wrap in a 95pt column.
    doc.x = doc.page.margins.left
    doc.y = currentY
    doc.moveDown(1.5)
  }

  /**
   * Generate customer information
   */
  private static generateCustomerInfo(
    doc: PDFDocument,
    invoice: InvoiceData,
    template: string
  ): void {
    const customer = invoice.customer
    if (!customer) return

    // Pin the block to the left margin with a generous width so long business names
    // and email addresses wrap on word boundaries instead of mid-word.
    const blockX = doc.page.margins.left
    const blockWidth = 280
    doc.x = blockX

    doc
      .fontSize(12)
      .font(this.fonts(doc).bold)
      .text('Bill To:', blockX, doc.y, { width: blockWidth, underline: true })
      .fontSize(10)
      .font(this.fonts(doc).regular)
      // The deployed `customers` table has business_name / owner_name / phone_number.
      // Reading only `customer.name` and `customer.phone` printed "Bill To: N/A" with
      // no phone on every real invoice.
      .text((customer as any).business_name || (customer as any).name || (customer as any).owner_name || 'N/A')
      .moveDown(0.3)

    const customerAddress = parseAddress(customer.address)

    if (customerAddress.street) {
      doc.text(customerAddress.street)
    }
    const localityParts = [
      customerAddress.city,
      customerAddress.state,
      customerAddress.zip || customerAddress.pincode,
    ].filter(Boolean)
    if (localityParts.length > 0) {
      doc.text(localityParts.join(', '))
    }
    if (customer.email) {
      doc.text(`Email: ${customer.email}`)
    }
    const customerPhone = (customer as any).phone_number || (customer as any).phone
    if (customerPhone) {
      doc.text(`Phone: ${customerPhone}`)
    }

    doc.moveDown(1.5)
  }

  /** Money in this document's font: ₹ needs the embedded font, else "Rs.". */
  private static fmt(doc: PDFKit.PDFDocument, value: unknown): string {
    return money(value, this.fonts(doc).embedded !== false && this.fonts(doc).regular !== 'Helvetica')
  }

  /**
   * Generate items table
   */
  private static generateItemsTable(
    doc: PDFDocument,
    invoice: InvoiceData,
    template: string
  ): void {
    const items = invoice.invoice_items || []
    if (items.length === 0) return

    const left = doc.page.margins.left
    const tableTop = doc.y
    const itemHeight = 25
    const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right
    // A tax invoice shows each line's GST rate and amount next to its taxable value; a
    // bill of supply (no GSTIN, no tax) keeps the shorter table.
    const gst = showsGst(invoice)
    type Col = { key: string; label: string; width: number; align: 'left' | 'right' }
    const cols: Col[] = gst
      ? [
          { key: 'description', label: 'Description', width: pageWidth * 0.25, align: 'left' },
          { key: 'hsn', label: 'HSN', width: pageWidth * 0.09, align: 'left' },
          { key: 'quantity', label: 'Qty', width: pageWidth * 0.07, align: 'right' },
          { key: 'price', label: 'Rate', width: pageWidth * 0.12, align: 'right' },
          { key: 'taxable', label: 'Taxable', width: pageWidth * 0.13, align: 'right' },
          { key: 'gstRate', label: 'GST %', width: pageWidth * 0.08, align: 'right' },
          { key: 'gstAmount', label: 'GST', width: pageWidth * 0.12, align: 'right' },
          { key: 'total', label: 'Amount', width: pageWidth * 0.14, align: 'right' },
        ]
      : [
          { key: 'description', label: 'Description', width: pageWidth * 0.3, align: 'left' },
          { key: 'hsn', label: 'HSN', width: pageWidth * 0.11, align: 'left' },
          { key: 'quantity', label: 'Qty', width: pageWidth * 0.09, align: 'right' },
          { key: 'price', label: 'Rate', width: pageWidth * 0.14, align: 'right' },
          { key: 'taxable', label: 'Taxable', width: pageWidth * 0.18, align: 'right' },
          { key: 'total', label: 'Amount', width: pageWidth * 0.18, align: 'right' },
        ]

    const drawRow = (values: Record<string, string>, y: number) => {
      let x = left
      for (const col of cols) {
        doc.text(values[col.key] ?? '', x, y, { width: col.width, align: col.align })
        x += col.width
      }
    }

    doc.fontSize(10).font(this.fonts(doc).bold).fillColor('#000000')
    drawRow(Object.fromEntries(cols.map((c) => [c.key, c.label])), tableTop)

    doc
      .moveTo(left, tableTop + 15)
      .lineTo(left + pageWidth, tableTop + 15)
      .stroke()

    // When only some lines' rates contain GST, those rates carry a * and a note explains it.
    const inclusiveLines = items.filter((item: any) => item.price_includes_tax).length
    const mixedInclusive = gst && inclusiveLines > 0 && inclusiveLines < items.length
    let currentY = tableTop + itemHeight
    doc.font(this.fonts(doc).regular).fontSize(9)

    items.forEach((item: any) => {
      const amounts = lineAmounts(item, invoice)

      if (currentY > doc.page.height - 150) {
        doc.addPage()
        currentY = doc.page.margins.top
      }

      const discount = num(item.discount_percentage)
      drawRow(
        {
          description:
            String(item.description || item.product_name || 'Item') +
            (discount > 0 ? ` (-${discount}%)` : ''),
          hsn: String(item.hsn_code || ''),
          quantity: String(num(item.quantity)),
          price: this.fmt(doc, item.unit_price) + (mixedInclusive && (item as any).price_includes_tax ? ' *' : ''),
          taxable: this.fmt(doc, amounts.taxable),
          gstRate: ratePct(item.tax_rate),
          gstAmount: this.fmt(doc, amounts.tax),
          total: this.fmt(doc, amounts.total),
        },
        currentY
      )

      currentY += itemHeight
    })

    // Say when the Rate column already contains the GST, so Rate x Qty = Amount reads right.
    if (gst && inclusiveLines > 0) {
      doc
        .fontSize(8)
        .font(this.fonts(doc).regular)
        .fillColor('#555555')
        .text(
          mixedInclusive ? '* Rate includes GST.' : 'Rates include GST.',
          left,
          currentY - 6,
          { width: pageWidth }
        )
        .fillColor('#000000')
      currentY += 8
    }

    doc.x = left
    doc.y = currentY + 10
  }

  /**
   * Generate totals section, from the stored header figures.
   */
  private static generateTotals(
    doc: PDFDocument,
    invoice: InvoiceData,
    template: string
  ): void {
    const inv: any = invoice
    const items = invoice.invoice_items || []
    const lines = items.map((item: any) => lineAmounts(item, inv))
    const sum = (k: keyof LineAmounts) => round2(lines.reduce((acc, l) => acc + l[k], 0))

    const taxable = has(inv.taxable_amount) ? num(inv.taxable_amount) : sum('taxable')
    const cgst = has(inv.cgst_amount) ? num(inv.cgst_amount) : sum('cgst')
    const sgst = has(inv.sgst_amount) ? num(inv.sgst_amount) : sum('sgst')
    const igst = has(inv.igst_amount) ? num(inv.igst_amount) : sum('igst')
    const roundOff = num(inv.round_off)
    const total = has(inv.total_amount) ? num(inv.total_amount) : round2(taxable + cgst + sgst + igst + roundOff)

    const startX = doc.page.width - doc.page.margins.right - 200
    let currentY = doc.y

    doc.fontSize(10).font(this.fonts(doc).regular)

    const row = (label: string, value: string) => {
      doc
        .text(label, startX, currentY, { width: 100, align: 'right' })
        .text(value, startX + 100, currentY, { width: 100, align: 'right' })
      currentY += 18
    }

    row('Taxable value:', this.fmt(doc, taxable))
    if (cgst > 0) row('CGST:', this.fmt(doc, cgst))
    if (sgst > 0) row('SGST:', this.fmt(doc, sgst))
    if (igst > 0) row('IGST:', this.fmt(doc, igst))
    if (roundOff !== 0) row('Round off:', this.fmt(doc, roundOff))

    currentY += 8
    doc
      .fontSize(14)
      .font(this.fonts(doc).bold)
      .text('Total:', startX, currentY, { width: 100, align: 'right' })
      .text(this.fmt(doc, total), startX + 100, currentY, { width: 100, align: 'right' })

    currentY += 24
    const left = doc.page.margins.left
    const width = doc.page.width - doc.page.margins.left - doc.page.margins.right
    // What has been paid and what is still due, so a part-paid bill is not mistaken for unpaid.
    const paid = num(inv.paid_amount)
    if (paid > 0 && total > 0) {
      doc.fontSize(10).font(this.fonts(doc).regular)
      const due = Math.max(0, round2(total - paid - num(inv.credited_amount)))
      doc
        .text('Paid:', startX, currentY, { width: 100, align: 'right' })
        .text(this.fmt(doc, paid), startX + 100, currentY, { width: 100, align: 'right' })
      currentY += 16
      doc
        .font(this.fonts(doc).bold)
        .text('Balance due:', startX, currentY, { width: 100, align: 'right' })
        .text(this.fmt(doc, due), startX + 100, currentY, { width: 100, align: 'right' })
      currentY += 22
    }
    doc
      .fontSize(9)
      .font(this.fonts(doc).bold)
      .text('Amount in words: ', left, currentY, { width, continued: true })
      .font(this.fonts(doc).regular)
      .text(amountInWords(total))

    doc.x = left
    doc.moveDown(1.5)
  }

  /**
   * HSN-wise tax summary (HSN, taxable value, CGST, SGST, IGST), as GST invoices and
   * GSTR-1 table 12 expect.
   */
  private static generateHsnSummary(doc: PDFDocument, invoice: InvoiceData): void {
    const items = invoice.invoice_items || []
    if (items.length === 0) return

    // One row per HSN and GST rate: the same HSN can carry two rates on one bill.
    const groups = new Map<string, { hsn: string; rate: string; taxable: number; cgst: number; sgst: number; igst: number }>()
    for (const item of items as any[]) {
      const hsn = String(item.hsn_code || '—')
      const rate = ratePct(item.tax_rate)
      const key = `${hsn}|${rate}`
      const a = lineAmounts(item, invoice)
      const g = groups.get(key) ?? { hsn, rate, taxable: 0, cgst: 0, sgst: 0, igst: 0 }
      g.taxable = round2(g.taxable + a.taxable)
      g.cgst = round2(g.cgst + a.cgst)
      g.sgst = round2(g.sgst + a.sgst)
      g.igst = round2(g.igst + a.igst)
      groups.set(key, g)
    }

    const left = doc.page.margins.left
    const width = doc.page.width - doc.page.margins.left - doc.page.margins.right
    const colW = [width * 0.16, width * 0.12, width * 0.18, width * 0.18, width * 0.18, width * 0.18]
    const headers = ['HSN', 'GST rate', 'Taxable value', 'CGST', 'SGST', 'IGST']

    if (doc.y > doc.page.height - 160) doc.addPage()

    let y = doc.y
    doc.fontSize(10).font(this.fonts(doc).bold).fillColor('#000000')
    doc.text('HSN-wise tax summary', left, y, { width })
    y += 16

    doc.fontSize(9)
    let x = left
    headers.forEach((h, i) => {
      doc.text(h, x, y, { width: colW[i], align: i === 0 ? 'left' : 'right' })
      x += colW[i]
    })
    doc.moveTo(left, y + 12).lineTo(left + width, y + 12).stroke()
    y += 18

    doc.font(this.fonts(doc).regular)
    for (const g of groups.values()) {
      if (y > doc.page.height - 80) {
        doc.addPage()
        y = doc.page.margins.top
      }
      const values = [g.hsn, g.rate, this.fmt(doc, g.taxable), this.fmt(doc, g.cgst), this.fmt(doc, g.sgst), this.fmt(doc, g.igst)]
      x = left
      values.forEach((v, i) => {
        doc.text(v, x, y, { width: colW[i], align: i === 0 ? 'left' : 'right' })
        x += colW[i]
      })
      y += 16
    }

    doc.x = left
    doc.y = y + 10
  }

  /**
   * Generate footer
   */
  private static generateFooter(
    doc: PDFDocument,
    invoice: InvoiceData,
    template: string
  ): void {
    // Notes belong in the flow, above the footer strip. They were previously written
    // after the footer had already pushed the cursor past the page bottom.
    if (invoice.notes) {
      doc
        .fontSize(9)
        .font(this.fonts(doc).bold)
        .fillColor('#000000')
        .text('Notes:', 50, doc.y, { width: 500 })
        .fontSize(8)
        .font(this.fonts(doc).regular)
        .fillColor('#666666')
        .text(invoice.notes, 50, doc.y + 2, { width: 500 })
    }

    // Sit just inside the bottom margin. `page.height - 50` was exactly the margin
    // boundary, so an 8pt line written there overflowed and pdfkit opened a second
    // page containing nothing but this one sentence. `lineBreak: false` stops a long
    // string from wrapping into another overflow.
    const left = doc.page.margins.left
    const printableWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right
    const footerY = doc.page.height - doc.page.margins.bottom - 12

    doc
      .fontSize(8)
      .font(this.fonts(doc).regular)
      .fillColor('#666666')
      .text('Thank you for your business!', left, footerY, {
        width: printableWidth,
        align: 'center',
        lineBreak: false,
      })
  }

  /**
   * Add watermark
   */
  private static addWatermark(doc: PDFDocument): void {
    doc
      .opacity(0.1)
      .fontSize(60)
      .font(this.fonts(doc).bold)
      .fillColor('#000000')
      .text('DRAFT', doc.page.width / 2, doc.page.height / 2, {
        align: 'center',
        rotate: 45,
      })
      .opacity(1)
  }
}

