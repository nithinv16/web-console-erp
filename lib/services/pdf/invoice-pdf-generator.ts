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

type InvoiceData = Database['public']['Tables']['invoices']['Row'] & {
  customer?: Database['public']['Tables']['customers']['Row']
  invoice_items?: Database['public']['Tables']['invoice_items']['Row'][]
  company?: Database['public']['Tables']['companies']['Row']
}

interface PDFOptions {
  template?: 'modern' | 'classic' | 'minimal'
  includeWatermark?: boolean
}

export class InvoicePDFGenerator {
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
    const companyAddress = company?.address
      ? typeof company.address === 'string'
        ? JSON.parse(company.address)
        : company.address
      : {}

    // Title
    doc
      .fontSize(24)
      .font('Helvetica-Bold')
      .text('INVOICE', { align: 'center' })
      .moveDown(0.5)

    // Company info
    doc
      .fontSize(12)
      .font('Helvetica-Bold')
      .text(companyName, { align: 'left' })
      .fontSize(10)
      .font('Helvetica')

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
    const startX = 400
    let currentY = doc.y

    doc
      .fontSize(10)
      .font('Helvetica-Bold')
      .text('Invoice Number:', startX, currentY)
      .font('Helvetica')
      .text(invoice.invoice_number || 'N/A', startX + 100, currentY)

    currentY += 20
    doc
      .font('Helvetica-Bold')
      .text('Invoice Date:', startX, currentY)
      .font('Helvetica')
      .text(
        invoice.invoice_date
          ? new Date(invoice.invoice_date).toLocaleDateString()
          : 'N/A',
        startX + 100,
        currentY
      )

    if (invoice.due_date) {
      currentY += 20
      doc
        .font('Helvetica-Bold')
        .text('Due Date:', startX, currentY)
        .font('Helvetica')
        .text(
          new Date(invoice.due_date).toLocaleDateString(),
          startX + 100,
          currentY
        )
    }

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

    doc
      .fontSize(12)
      .font('Helvetica-Bold')
      .text('Bill To:', { underline: true })
      .fontSize(10)
      .font('Helvetica')
      .text(customer.name || 'N/A')
      .moveDown(0.3)

    const customerAddress = customer.address
      ? typeof customer.address === 'string'
        ? JSON.parse(customer.address)
        : customer.address
      : {}

    if (customerAddress.street) {
      doc.text(customerAddress.street)
    }
    if (customerAddress.city || customerAddress.state || customerAddress.zip) {
      const addressParts = [
        customerAddress.city,
        customerAddress.state,
        customerAddress.zip,
      ]
        .filter(Boolean)
        .join(', ')
      doc.text(addressParts)
    }
    if (customer.email) {
      doc.text(`Email: ${customer.email}`)
    }
    if (customer.phone) {
      doc.text(`Phone: ${customer.phone}`)
    }

    doc.moveDown(1.5)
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

    // Table header
    const tableTop = doc.y
    const itemHeight = 25
    const pageWidth = doc.page.width - 100
    const colWidths = {
      description: pageWidth * 0.4,
      quantity: pageWidth * 0.15,
      price: pageWidth * 0.2,
      total: pageWidth * 0.25,
    }

    // Header row
    doc
      .fontSize(10)
      .font('Helvetica-Bold')
      .fillColor('#000000')
      .text('Description', 50, tableTop, { width: colWidths.description })
      .text('Qty', 50 + colWidths.description, tableTop, {
        width: colWidths.quantity,
        align: 'right',
      })
      .text('Price', 50 + colWidths.description + colWidths.quantity, tableTop, {
        width: colWidths.price,
        align: 'right',
      })
      .text('Total', 50 + colWidths.description + colWidths.quantity + colWidths.price, tableTop, {
        width: colWidths.total,
        align: 'right',
      })

    // Draw header line
    doc
      .moveTo(50, tableTop + 15)
      .lineTo(pageWidth + 50, tableTop + 15)
      .stroke()

    // Items rows
    let currentY = tableTop + itemHeight
    doc.font('Helvetica').fontSize(9)

    items.forEach((item) => {
      const description = item.description || item.product_name || 'Item'
      const quantity = item.quantity || 0
      const price = item.unit_price || 0
      const total = quantity * price

      // Check if we need a new page
      if (currentY > doc.page.height - 150) {
        doc.addPage()
        currentY = 50
      }

      doc
        .text(description, 50, currentY, { width: colWidths.description })
        .text(quantity.toString(), 50 + colWidths.description, currentY, {
          width: colWidths.quantity,
          align: 'right',
        })
        .text(`₹${price.toFixed(2)}`, 50 + colWidths.description + colWidths.quantity, currentY, {
          width: colWidths.price,
          align: 'right',
        })
        .text(`₹${total.toFixed(2)}`, 50 + colWidths.description + colWidths.quantity + colWidths.price, currentY, {
          width: colWidths.total,
          align: 'right',
        })

      currentY += itemHeight
    })

    doc.y = currentY + 10
  }

  /**
   * Generate totals section
   */
  private static generateTotals(
    doc: PDFDocument,
    invoice: InvoiceData,
    template: string
  ): void {
    const items = invoice.invoice_items || []
    const subtotal = items.reduce(
      (sum, item) => sum + (item.quantity || 0) * (item.unit_price || 0),
      0
    )
    const tax = invoice.tax_amount || 0
    const discount = invoice.discount_amount || 0
    const total = invoice.total_amount || subtotal + tax - discount

    const startX = 400
    let currentY = doc.y

    doc.fontSize(10).font('Helvetica')

    // Subtotal
    doc
      .text('Subtotal:', startX, currentY, { width: 100, align: 'right' })
      .text(`₹${subtotal.toFixed(2)}`, startX + 100, currentY, {
        width: 100,
        align: 'right',
      })

    // Tax
    if (tax > 0) {
      currentY += 20
      doc
        .text('Tax:', startX, currentY, { width: 100, align: 'right' })
        .text(`₹${tax.toFixed(2)}`, startX + 100, currentY, {
          width: 100,
          align: 'right',
        })
    }

    // Discount
    if (discount > 0) {
      currentY += 20
      doc
        .text('Discount:', startX, currentY, { width: 100, align: 'right' })
        .text(`-₹${discount.toFixed(2)}`, startX + 100, currentY, {
          width: 100,
          align: 'right',
        })
    }

    // Total
    currentY += 30
    doc
      .fontSize(14)
      .font('Helvetica-Bold')
      .text('Total:', startX, currentY, { width: 100, align: 'right' })
      .text(`₹${total.toFixed(2)}`, startX + 100, currentY, {
        width: 100,
        align: 'right',
      })

    doc.moveDown(2)
  }

  /**
   * Generate footer
   */
  private static generateFooter(
    doc: PDFDocument,
    invoice: InvoiceData,
    template: string
  ): void {
    const footerY = doc.page.height - 50

    doc
      .fontSize(8)
      .font('Helvetica')
      .fillColor('#666666')
      .text(
        'Thank you for your business!',
        doc.page.width / 2,
        footerY,
        { align: 'center' }
      )

    if (invoice.notes) {
      doc
        .fontSize(9)
        .fillColor('#000000')
        .text('Notes:', 50, doc.y, { width: 500 })
        .fontSize(8)
        .fillColor('#666666')
        .text(invoice.notes, 50, doc.y + 5, { width: 500 })
    }
  }

  /**
   * Add watermark
   */
  private static addWatermark(doc: PDFDocument): void {
    doc
      .opacity(0.1)
      .fontSize(60)
      .font('Helvetica-Bold')
      .fillColor('#000000')
      .text('DRAFT', doc.page.width / 2, doc.page.height / 2, {
        align: 'center',
        rotate: 45,
      })
      .opacity(1)
  }
}

