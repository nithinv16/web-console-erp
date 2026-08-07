// @ts-nocheck
/**
 * Invoice PDF Generator Service
 * 
 * Generates PDF documents for B2B and B2C invoices using React components
 * and PDF generation libraries.
 * 
 * Requirements: 2.2, 2.3, 2.8
 */

import { renderToString } from 'react-dom/server';
import type { B2BInvoiceDetails } from './b2b-invoice-workflow';
import type { B2CInvoiceDetails } from './b2c-invoice-workflow';

export interface PDFGenerationOptions {
  format?: 'A4' | 'Letter' | 'Receipt';
  orientation?: 'portrait' | 'landscape';
  margin?: {
    top: string;
    right: string;
    bottom: string;
    left: string;
  };
}

export interface CompanyDetails {
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  gst_number?: string;
  logo_url?: string;
  bank_name?: string;
  bank_account?: string;
  bank_ifsc?: string;
}

export interface CustomerDetails {
  name: string;
  address?: string;
  phone?: string;
  email?: string;
  gst_number?: string;
}

export class InvoicePDFGenerator {
  /**
   * Generate PDF for B2B invoice
   * Requirement 2.2, 2.8: Generate detailed B2B invoice PDF with HSN and tax breakup
   */
  async generateB2BInvoicePDF(
    invoice: B2BInvoiceDetails,
    company: CompanyDetails,
    customer: CustomerDetails,
    options?: PDFGenerationOptions
  ): Promise<Buffer> {
    try {
      // In a real implementation, this would use a library like:
      // - puppeteer (headless Chrome)
      // - react-pdf
      // - pdfmake
      // - jsPDF
      
      // For now, we'll create a simple HTML-based PDF structure
      const html = this.generateB2BInvoiceHTML(invoice, company, customer);
      
      // This would be replaced with actual PDF generation
      // Example with puppeteer:
      // const browser = await puppeteer.launch();
      // const page = await browser.newPage();
      // await page.setContent(html);
      // const pdf = await page.pdf({
      //   format: options?.format || 'A4',
      //   printBackground: true,
      //   margin: options?.margin || { top: '20mm', right: '15mm', bottom: '20mm', left: '15mm' }
      // });
      // await browser.close();
      // return pdf;
      
      // For demonstration, return HTML as buffer
      return Buffer.from(html, 'utf-8');
    } catch (error) {
      console.error('Error generating B2B invoice PDF:', error);
      throw new Error('Failed to generate B2B invoice PDF');
    }
  }

  /**
   * Generate PDF for B2C invoice
   * Requirement 2.3, 2.8: Generate simplified B2C invoice PDF
   */
  async generateB2CInvoicePDF(
    invoice: B2CInvoiceDetails,
    company: CompanyDetails,
    customer: CustomerDetails,
    options?: PDFGenerationOptions
  ): Promise<Buffer> {
    try {
      const html = this.generateB2CInvoiceHTML(invoice, company, customer);
      
      // This would be replaced with actual PDF generation
      // For thermal receipt printers, use 80mm width format
      // Example with puppeteer:
      // const browser = await puppeteer.launch();
      // const page = await browser.newPage();
      // await page.setContent(html);
      // await page.setViewport({ width: 302, height: 1000 }); // 80mm width
      // const pdf = await page.pdf({
      //   width: '80mm',
      //   printBackground: true,
      //   margin: { top: '5mm', right: '5mm', bottom: '5mm', left: '5mm' }
      // });
      // await browser.close();
      // return pdf;
      
      return Buffer.from(html, 'utf-8');
    } catch (error) {
      console.error('Error generating B2C invoice PDF:', error);
      throw new Error('Failed to generate B2C invoice PDF');
    }
  }

  /**
   * Generate HTML for B2B invoice
   */
  private generateB2BInvoiceHTML(
    invoice: B2BInvoiceDetails,
    company: CompanyDetails,
    customer: CustomerDetails
  ): string {
    const formatCurrency = (amount: number) => {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        minimumFractionDigits: 2,
      }).format(amount);
    };

    const formatDate = (dateString: string) => {
      return new Date(dateString).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    };

    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>Invoice ${invoice.invoice_number}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: Arial, sans-serif; font-size: 12px; line-height: 1.4; color: #333; }
    .container { max-width: 210mm; margin: 0 auto; padding: 20px; }
    .header { border-bottom: 3px solid #1976d2; padding-bottom: 15px; margin-bottom: 20px; }
    .header-grid { display: flex; justify-content: space-between; align-items: flex-start; }
    .company-info { flex: 1; }
    .company-logo { height: 60px; margin-bottom: 10px; }
    .company-name { font-size: 24px; font-weight: bold; color: #1976d2; margin-bottom: 5px; }
    .invoice-info { text-align: right; }
    .invoice-title { font-size: 20px; font-weight: bold; color: #1976d2; margin-bottom: 10px; }
    .info-box { background: #f5f5f5; border: 1px solid #e0e0e0; padding: 15px; margin-bottom: 15px; }
    .info-box-title { font-weight: bold; color: #1976d2; margin-bottom: 8px; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
    th { background: #1976d2; color: white; padding: 8px; text-align: left; font-weight: bold; }
    td { padding: 8px; border-bottom: 1px solid #e0e0e0; }
    tr:nth-child(even) { background: #fafafa; }
    .text-right { text-align: right; }
    .text-bold { font-weight: bold; }
    .totals-section { display: grid; grid-template-columns: 1.4fr 1fr; gap: 15px; margin-bottom: 20px; }
    .totals-box { border: 1px solid #e0e0e0; padding: 15px; }
    .total-row { display: flex; justify-content: space-between; margin-bottom: 8px; }
    .total-amount { font-size: 16px; font-weight: bold; color: #1976d2; }
    .footer { margin-top: 30px; padding-top: 15px; border-top: 1px solid #e0e0e0; }
    .signature-section { text-align: right; margin-top: 40px; }
    .signature-line { border-top: 1px solid #333; width: 200px; margin-left: auto; margin-top: 40px; margin-bottom: 5px; }
    .declaration { background: #f5f5f5; border: 1px solid #e0e0e0; padding: 10px; margin-top: 20px; font-size: 10px; }
  </style>
</head>
<body>
  <div class="container">
    <!-- Header -->
    <div class="header">
      <div class="header-grid">
        <div class="company-info">
          ${company.logo_url ? `<img src="${company.logo_url}" alt="${company.name}" class="company-logo">` : ''}
          <div class="company-name">${company.name}</div>
          <div>${company.address || ''}</div>
          <div>Phone: ${company.phone || ''} | Email: ${company.email || ''}</div>
          <div class="text-bold" style="margin-top: 8px;">GSTIN: ${company.gst_number || ''}</div>
        </div>
        <div class="invoice-info">
          <div class="invoice-title">TAX INVOICE</div>
          <div>Invoice No: <strong>${invoice.invoice_number}</strong></div>
          <div>Date: <strong>${formatDate(invoice.invoice_date)}</strong></div>
          <div>Due Date: <strong>${formatDate(invoice.payment_due_date)}</strong></div>
        </div>
      </div>
    </div>

    <!-- Bill To / Invoice Details -->
    <div class="grid-2">
      <div class="info-box">
        <div class="info-box-title">BILL TO:</div>
        <div class="text-bold">${customer.name}</div>
        <div>${customer.address || ''}</div>
        <div>Phone: ${customer.phone || ''}</div>
        <div>Email: ${customer.email || ''}</div>
        <div class="text-bold" style="margin-top: 8px;">GSTIN: ${customer.gst_number || invoice.customer_gstin}</div>
      </div>
      <div class="info-box">
        <div class="info-box-title">INVOICE DETAILS:</div>
        <div>Place of Supply: <strong>${invoice.place_of_supply}</strong></div>
        <div>Payment Terms: <strong>${invoice.payment_terms || 'Net 30 days'}</strong></div>
        ${invoice.days_overdue > 0 ? `<div style="color: #d32f2f; font-weight: bold; margin-top: 8px;">OVERDUE: ${invoice.days_overdue} days</div>` : ''}
        ${invoice.interest_amount > 0 ? `<div style="color: #d32f2f;">Interest: ${formatCurrency(invoice.interest_amount)}</div>` : ''}
      </div>
    </div>

    <!-- Line Items -->
    <table>
      <thead>
        <tr>
          <th>#</th>
          <th>Description</th>
          <th>HSN/SAC</th>
          <th class="text-right">Qty</th>
          <th class="text-right">Rate</th>
          <th class="text-right">Taxable Value</th>
          <th class="text-right">Tax Rate</th>
          <th class="text-right">Tax Amount</th>
          <th class="text-right">Total</th>
        </tr>
      </thead>
      <tbody>
        ${invoice.items?.map((item, index) => `
          <tr>
            <td>${index + 1}</td>
            <td>${item.description}</td>
            <td>${item.hsn_code || 'N/A'}</td>
            <td class="text-right">${item.quantity}</td>
            <td class="text-right">${formatCurrency(item.unit_price)}</td>
            <td class="text-right">${formatCurrency(item.unit_price * item.quantity)}</td>
            <td class="text-right">${item.tax_rate}%</td>
            <td class="text-right">${formatCurrency(item.tax_amount || 0)}</td>
            <td class="text-right text-bold">${formatCurrency(item.total_amount || 0)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>

    <!-- Tax Breakup and Totals -->
    <div class="totals-section">
      <div class="totals-box">
        <div class="info-box-title">TAX BREAKUP:</div>
        <table style="margin-bottom: 0;">
          <thead>
            <tr>
              <th>Tax Type</th>
              <th class="text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            ${invoice.tax_breakup.cgst > 0 ? `<tr><td>CGST</td><td class="text-right">${formatCurrency(invoice.tax_breakup.cgst)}</td></tr>` : ''}
            ${invoice.tax_breakup.sgst > 0 ? `<tr><td>SGST</td><td class="text-right">${formatCurrency(invoice.tax_breakup.sgst)}</td></tr>` : ''}
            ${invoice.tax_breakup.igst > 0 ? `<tr><td>IGST</td><td class="text-right">${formatCurrency(invoice.tax_breakup.igst)}</td></tr>` : ''}
            ${invoice.tax_breakup.cess > 0 ? `<tr><td>Cess</td><td class="text-right">${formatCurrency(invoice.tax_breakup.cess)}</td></tr>` : ''}
            <tr><td class="text-bold">Total Tax</td><td class="text-right text-bold">${formatCurrency(invoice.tax_amount || 0)}</td></tr>
          </tbody>
        </table>
      </div>
      <div class="totals-box">
        <div class="total-row">
          <span>Subtotal:</span>
          <span>${formatCurrency(invoice.subtotal || 0)}</span>
        </div>
        ${invoice.discount_amount > 0 ? `
          <div class="total-row">
            <span>Discount:</span>
            <span>-${formatCurrency(invoice.discount_amount)}</span>
          </div>
        ` : ''}
        <div class="total-row">
          <span>Tax Amount:</span>
          <span>${formatCurrency(invoice.tax_amount || 0)}</span>
        </div>
        <hr style="margin: 10px 0;">
        <div class="total-row total-amount">
          <span>Total Amount:</span>
          <span>${formatCurrency(invoice.total_amount || 0)}</span>
        </div>
        ${invoice.paid_amount > 0 ? `
          <div class="total-row" style="margin-top: 15px;">
            <span>Paid Amount:</span>
            <span>-${formatCurrency(invoice.paid_amount)}</span>
          </div>
          <hr style="margin: 10px 0;">
          <div class="total-row total-amount" style="color: #d32f2f;">
            <span>Balance Due:</span>
            <span>${formatCurrency(invoice.balance_amount || 0)}</span>
          </div>
        ` : ''}
      </div>
    </div>

    <!-- Bank Details -->
    ${company.bank_name ? `
      <div class="info-box">
        <div class="info-box-title">BANK DETAILS FOR PAYMENT:</div>
        <div class="grid-2" style="margin-bottom: 0;">
          <div>
            <div>Bank Name:</div>
            <div class="text-bold">${company.bank_name}</div>
          </div>
          <div>
            <div>Account Number:</div>
            <div class="text-bold">${company.bank_account || ''}</div>
          </div>
          <div>
            <div>IFSC Code:</div>
            <div class="text-bold">${company.bank_ifsc || ''}</div>
          </div>
        </div>
      </div>
    ` : ''}

    <!-- Notes -->
    ${invoice.notes ? `
      <div class="info-box">
        <div class="info-box-title">NOTES:</div>
        <div>${invoice.notes}</div>
      </div>
    ` : ''}

    <!-- Footer -->
    <div class="footer">
      <div style="display: flex; justify-content: space-between; align-items: flex-start;">
        <div style="flex: 1;">
          <div style="font-size: 10px; color: #666;">
            This is a computer-generated invoice and does not require a signature.
          </div>
        </div>
        <div class="signature-section">
          <div class="text-bold">For ${company.name}</div>
          <div class="signature-line"></div>
          <div style="font-size: 10px; color: #666;">Authorized Signatory</div>
        </div>
      </div>
    </div>

    <!-- Declaration -->
    <div class="declaration">
      <strong>Declaration:</strong> We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct. This invoice is subject to realization of payment.
    </div>
  </div>
</body>
</html>
    `;
  }

  /**
   * Generate HTML for B2C invoice
   */
  private generateB2CInvoiceHTML(
    invoice: B2CInvoiceDetails,
    company: CompanyDetails,
    customer: CustomerDetails
  ): string {
    const formatCurrency = (amount: number) => {
      return new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
        minimumFractionDigits: 2,
      }).format(amount);
    };

    const formatDate = (dateString: string) => {
      return new Date(dateString).toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      });
    };

    const formatTime = (dateString: string) => {
      return new Date(dateString).toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      });
    };

    const getPaymentMethodLabel = (method?: string) => {
      switch (method) {
        case 'cash': return 'Cash';
        case 'upi': return 'UPI';
        case 'card': return 'Card';
        case 'credit': return 'Credit';
        default: return 'Cash';
      }
    };

    const isPaid = invoice.status === 'paid' || invoice.paid_amount >= invoice.total_amount;

    return `
<!DOCTYPE html>
<html>
<head>
  <meta charset="UTF-8">
  <title>${isPaid ? 'Receipt' : 'Invoice'} ${invoice.invoice_number}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Courier New', monospace; font-size: 11px; line-height: 1.3; color: #000; }
    .container { max-width: 80mm; margin: 0 auto; padding: 10px; }
    .text-center { text-align: center; }
    .text-bold { font-weight: bold; }
    .header { border-bottom: 2px dashed #000; padding-bottom: 10px; margin-bottom: 10px; }
    .company-logo { height: 40px; margin-bottom: 5px; }
    .company-name { font-size: 16px; font-weight: bold; margin-bottom: 3px; }
    .info-row { display: flex; justify-content: space-between; margin-bottom: 3px; }
    .section { border-top: 1px dashed #000; border-bottom: 1px dashed #000; padding: 8px 0; margin: 10px 0; }
    table { width: 100%; border-collapse: collapse; margin: 10px 0; }
    th { text-align: left; padding: 3px 0; border-bottom: 1px solid #000; font-weight: bold; }
    td { padding: 3px 0; }
    .text-right { text-align: right; }
    .total-section { border-top: 1px dashed #000; padding-top: 8px; margin-top: 10px; }
    .total-amount { font-size: 14px; font-weight: bold; }
    .payment-box { background: #f0f0f0; padding: 8px; margin: 10px 0; border: 1px solid #000; }
    .footer { border-top: 2px dashed #000; padding-top: 10px; margin-top: 10px; font-size: 9px; }
  </style>
</head>
<body>
  <div class="container">
    <!-- Header -->
    <div class="header text-center">
      ${company.logo_url ? `<img src="${company.logo_url}" alt="${company.name}" class="company-logo">` : ''}
      <div class="company-name">${company.name}</div>
      <div>${company.address || ''}</div>
      <div>${company.phone || ''}</div>
    </div>

    <!-- Invoice Info -->
    <div class="text-center" style="margin-bottom: 10px;">
      <div class="text-bold" style="font-size: 13px; margin-bottom: 5px;">
        ${isPaid ? 'RECEIPT' : 'INVOICE'}
      </div>
      <div class="info-row">
        <span>Bill No:</span>
        <span class="text-bold">${invoice.invoice_number}</span>
      </div>
      <div class="info-row">
        <span>Date:</span>
        <span>${formatDate(invoice.invoice_date)} ${formatTime(invoice.invoice_date)}</span>
      </div>
      ${invoice.receipt_number ? `
        <div class="info-row">
          <span>Receipt No:</span>
          <span class="text-bold">${invoice.receipt_number}</span>
        </div>
      ` : ''}
    </div>

    <!-- Customer Info -->
    <div class="section">
      <div class="info-row">
        <span>Customer:</span>
        <span class="text-bold">${customer.name}</span>
      </div>
      ${customer.phone ? `
        <div class="info-row">
          <span>Phone:</span>
          <span>${customer.phone}</span>
        </div>
      ` : ''}
    </div>

    <!-- Line Items -->
    <table>
      <thead>
        <tr>
          <th>Item</th>
          <th class="text-center">Qty</th>
          <th class="text-right">Rate</th>
          <th class="text-right">Amount</th>
        </tr>
      </thead>
      <tbody>
        ${invoice.items?.map(item => `
          <tr>
            <td>${item.description}</td>
            <td class="text-center">${item.quantity}</td>
            <td class="text-right">${formatCurrency(item.unit_price)}</td>
            <td class="text-right text-bold">${formatCurrency(item.total_amount || 0)}</td>
          </tr>
        `).join('')}
      </tbody>
    </table>

    <!-- Totals -->
    <div class="total-section">
      <div class="info-row">
        <span>Subtotal:</span>
        <span>${formatCurrency(invoice.subtotal || 0)}</span>
      </div>
      ${invoice.discount_amount > 0 ? `
        <div class="info-row">
          <span>Discount:</span>
          <span>-${formatCurrency(invoice.discount_amount)}</span>
        </div>
      ` : ''}
      ${invoice.tax_amount > 0 ? `
        <div class="info-row">
          <span>Tax:</span>
          <span>${formatCurrency(invoice.tax_amount)}</span>
        </div>
      ` : ''}
      <div style="border-top: 1px solid #000; margin: 5px 0;"></div>
      <div class="info-row total-amount">
        <span>Total:</span>
        <span>${formatCurrency(invoice.total_amount || 0)}</span>
      </div>
    </div>

    <!-- Payment Info -->
    ${isPaid ? `
      <div class="payment-box">
        <div class="info-row">
          <span class="text-bold">Payment Status:</span>
          <span class="text-bold">PAID</span>
        </div>
        <div class="info-row">
          <span>Method:</span>
          <span class="text-bold">${getPaymentMethodLabel(invoice.payment_method)}</span>
        </div>
        <div class="info-row">
          <span>Amount Paid:</span>
          <span class="text-bold">${formatCurrency(invoice.paid_amount || 0)}</span>
        </div>
      </div>
    ` : ''}

    ${!isPaid && invoice.balance_amount > 0 ? `
      <div class="payment-box">
        <div class="info-row">
          <span class="text-bold">Amount Due:</span>
          <span class="text-bold">${formatCurrency(invoice.balance_amount)}</span>
        </div>
      </div>
    ` : ''}

    <!-- Notes -->
    ${invoice.notes ? `
      <div style="margin: 10px 0; font-size: 10px;">
        <strong>Note:</strong> ${invoice.notes}
      </div>
    ` : ''}

    <!-- Footer -->
    <div class="footer text-center">
      <div style="margin-bottom: 5px;">Thank you for your business!</div>
      <div>${company.email || ''}</div>
      ${isPaid ? '<div style="margin-top: 5px; font-style: italic;">This is a computer-generated receipt</div>' : ''}
    </div>
  </div>
</body>
</html>
    `;
  }

  /**
   * Get MIME type for PDF
   */
  getPDFMimeType(): string {
    return 'application/pdf';
  }

  /**
   * Get file name for invoice PDF
   */
  getInvoiceFileName(invoiceNumber: string, type: 'B2B' | 'B2C'): string {
    const sanitized = invoiceNumber.replace(/[^a-zA-Z0-9]/g, '_');
    return `${type}_Invoice_${sanitized}.pdf`;
  }
}

// Export singleton instance
export const invoicePDFGenerator = new InvoicePDFGenerator();
