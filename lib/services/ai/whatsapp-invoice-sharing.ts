// @ts-nocheck
/**
 * WhatsApp Invoice Sharing Service
 * 
 * Handles invoice PDF generation and sharing via WhatsApp
 * Tracks delivery and read receipts
 * 
 * Requirements: 22.3
 */

import { WhatsAppIntegration, WhatsAppMessage } from './whatsapp-integration';

// Invoice data structure
export interface Invoice {
  id: string;
  invoiceNumber: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string;
  customerGSTIN?: string;
  date: Date;
  dueDate: Date;
  items: InvoiceItem[];
  subtotal: number;
  taxAmount: number;
  totalAmount: number;
  currency: string;
  notes?: string;
  termsAndConditions?: string;
}

export interface InvoiceItem {
  productId: string;
  productName: string;
  description?: string;
  hsnCode?: string;
  quantity: number;
  unit: string;
  rate: number;
  discount: number;
  taxRate: number;
  amount: number;
}

// Invoice sharing options
export interface InvoiceShareOptions {
  includePaymentLink?: boolean;
  language?: 'en' | 'hi';
  message?: string;
  sendCopy?: boolean; // Send copy to business owner
}

// Invoice delivery tracking
export interface InvoiceDelivery {
  invoiceId: string;
  messageId: string;
  customerPhone: string;
  sentAt: Date;
  deliveredAt?: Date;
  readAt?: Date;
  status: 'sent' | 'delivered' | 'read' | 'failed';
  pdfUrl?: string;
}

/**
 * WhatsApp Invoice Sharing Service
 */
export class WhatsAppInvoiceSharing {
  private whatsappService: WhatsAppIntegration;
  private deliveryTracking: Map<string, InvoiceDelivery>;

  constructor() {
    this.whatsappService = new WhatsAppIntegration();
    this.deliveryTracking = new Map();
  }

  /**
   * Log message
   */
  protected log(message: string): void {
    console.log(`[WhatsAppInvoiceSharing] ${message}`);
  }

  /**
   * Handle error
   */
  protected handleError(error: any, context: string): void {
    console.error(`[WhatsAppInvoiceSharing] ${context}:`, error);
  }

  /**
   * Share invoice via WhatsApp
   */
  async shareInvoice(
    invoice: Invoice,
    options: InvoiceShareOptions = {}
  ): Promise<InvoiceDelivery> {
    try {
      // Validate phone number
      if (!this.whatsappService.isValidPhoneNumber(invoice.customerPhone)) {
        throw new Error(`Invalid phone number: ${invoice.customerPhone}`);
      }

      // Generate invoice PDF
      const pdfBuffer = await this.generateInvoicePDF(invoice, options.language || 'en');
      
      // Upload PDF to temporary storage and get URL
      const pdfUrl = await this.uploadPDF(pdfBuffer, invoice.invoiceNumber);

      // Format phone number
      const phoneNumber = this.whatsappService.formatPhoneNumber(invoice.customerPhone);

      // Prepare message
      const message = this.buildInvoiceMessage(invoice, options);

      // Send invoice via WhatsApp
      const messageId = await this.whatsappService.sendMessage({
        to: phoneNumber,
        type: 'document',
        content: pdfUrl,
        filename: `Invoice_${invoice.invoiceNumber}.pdf`,
        mimeType: 'application/pdf',
        caption: message,
      });

      // Track delivery
      const delivery: InvoiceDelivery = {
        invoiceId: invoice.id,
        messageId,
        customerPhone: phoneNumber,
        sentAt: new Date(),
        status: 'sent',
        pdfUrl,
      };

      this.deliveryTracking.set(invoice.id, delivery);

      // Send copy to business owner if requested
      if (options.sendCopy) {
        await this.sendCopyToOwner(invoice, pdfUrl);
      }

      this.log(`Invoice ${invoice.invoiceNumber} shared successfully via WhatsApp`);
      return delivery;
    } catch (error) {
      this.handleError(error, `Failed to share invoice ${invoice.invoiceNumber}`);
      throw error;
    }
  }

  /**
   * Generate invoice PDF
   */
  private async generateInvoicePDF(invoice: Invoice, language: 'en' | 'hi'): Promise<Buffer> {
    try {
      // In a real implementation, this would use a PDF generation library like PDFKit or Puppeteer
      // For now, we'll create a simple HTML-based PDF
      
      const html = this.generateInvoiceHTML(invoice, language);
      
      // Convert HTML to PDF (placeholder - would use actual PDF library)
      // Example: Using Puppeteer or PDFKit
      const pdfBuffer = await this.htmlToPDF(html);
      
      return pdfBuffer;
    } catch (error) {
      this.handleError(error, 'Failed to generate invoice PDF');
      throw error;
    }
  }

  /**
   * Generate invoice HTML
   */
  private generateInvoiceHTML(invoice: Invoice, language: 'en' | 'hi'): string {
    const labels = language === 'hi' ? {
      invoice: 'बिल',
      invoiceNumber: 'बिल नंबर',
      date: 'तारीख',
      dueDate: 'भुगतान तिथि',
      billTo: 'बिल प्राप्तकर्ता',
      item: 'वस्तु',
      quantity: 'मात्रा',
      rate: 'दर',
      amount: 'राशि',
      subtotal: 'उप-योग',
      tax: 'कर',
      total: 'कुल',
      notes: 'टिप्पणी',
    } : {
      invoice: 'INVOICE',
      invoiceNumber: 'Invoice Number',
      date: 'Date',
      dueDate: 'Due Date',
      billTo: 'Bill To',
      item: 'Item',
      quantity: 'Qty',
      rate: 'Rate',
      amount: 'Amount',
      subtotal: 'Subtotal',
      tax: 'Tax',
      total: 'Total',
      notes: 'Notes',
    };

    return `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="UTF-8">
        <style>
          body { font-family: Arial, sans-serif; margin: 20px; }
          .header { text-align: center; margin-bottom: 30px; }
          .invoice-title { font-size: 24px; font-weight: bold; }
          .invoice-details { margin-bottom: 20px; }
          .customer-details { margin-bottom: 20px; }
          table { width: 100%; border-collapse: collapse; margin-bottom: 20px; }
          th, td { border: 1px solid #ddd; padding: 8px; text-align: left; }
          th { background-color: #f2f2f2; }
          .totals { text-align: right; }
          .total-row { font-weight: bold; font-size: 16px; }
          .notes { margin-top: 20px; font-size: 12px; color: #666; }
        </style>
      </head>
      <body>
        <div class="header">
          <div class="invoice-title">${labels.invoice}</div>
        </div>
        
        <div class="invoice-details">
          <strong>${labels.invoiceNumber}:</strong> ${invoice.invoiceNumber}<br>
          <strong>${labels.date}:</strong> ${this.formatDate(invoice.date)}<br>
          <strong>${labels.dueDate}:</strong> ${this.formatDate(invoice.dueDate)}
        </div>
        
        <div class="customer-details">
          <strong>${labels.billTo}:</strong><br>
          ${invoice.customerName}<br>
          ${invoice.customerPhone}<br>
          ${invoice.customerGSTIN ? `GSTIN: ${invoice.customerGSTIN}` : ''}
        </div>
        
        <table>
          <thead>
            <tr>
              <th>${labels.item}</th>
              <th>${labels.quantity}</th>
              <th>${labels.rate}</th>
              <th>${labels.amount}</th>
            </tr>
          </thead>
          <tbody>
            ${invoice.items.map(item => `
              <tr>
                <td>${item.productName}${item.hsnCode ? ` (HSN: ${item.hsnCode})` : ''}</td>
                <td>${item.quantity} ${item.unit}</td>
                <td>${this.formatCurrency(item.rate, invoice.currency)}</td>
                <td>${this.formatCurrency(item.amount, invoice.currency)}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
        
        <div class="totals">
          <div>${labels.subtotal}: ${this.formatCurrency(invoice.subtotal, invoice.currency)}</div>
          <div>${labels.tax}: ${this.formatCurrency(invoice.taxAmount, invoice.currency)}</div>
          <div class="total-row">${labels.total}: ${this.formatCurrency(invoice.totalAmount, invoice.currency)}</div>
        </div>
        
        ${invoice.notes ? `<div class="notes">${labels.notes}: ${invoice.notes}</div>` : ''}
      </body>
      </html>
    `;
  }

  /**
   * Convert HTML to PDF (placeholder)
   */
  private async htmlToPDF(html: string): Promise<Buffer> {
    // In a real implementation, this would use Puppeteer or similar
    // For now, return a placeholder buffer
    return Buffer.from(html, 'utf-8');
  }

  /**
   * Upload PDF to temporary storage
   */
  private async uploadPDF(pdfBuffer: Buffer, invoiceNumber: string): Promise<string> {
    try {
      // In a real implementation, this would upload to S3, Cloudinary, or similar
      // For now, return a placeholder URL
      const filename = `invoice_${invoiceNumber}_${Date.now()}.pdf`;
      
      // Upload to storage service
      // const url = await storageService.upload(pdfBuffer, filename);
      
      // Placeholder URL
      const url = `https://storage.example.com/invoices/${filename}`;
      
      return url;
    } catch (error) {
      this.handleError(error, 'Failed to upload PDF');
      throw error;
    }
  }

  /**
   * Build invoice message
   */
  private buildInvoiceMessage(invoice: Invoice, options: InvoiceShareOptions): string {
    const language = options.language || 'en';
    
    if (options.message) {
      return options.message;
    }

    if (language === 'hi') {
      let message = `नमस्ते ${invoice.customerName},\n\n`;
      message += `आपका बिल संख्या ${invoice.invoiceNumber} संलग्न है।\n`;
      message += `कुल राशि: ${this.formatCurrency(invoice.totalAmount, invoice.currency)}\n`;
      message += `भुगतान तिथि: ${this.formatDate(invoice.dueDate)}\n\n`;
      
      if (options.includePaymentLink) {
        message += `भुगतान करने के लिए यहां क्लिक करें: [Payment Link]\n\n`;
      }
      
      message += `धन्यवाद!`;
      return message;
    } else {
      let message = `Hello ${invoice.customerName},\n\n`;
      message += `Please find attached your invoice ${invoice.invoiceNumber}.\n`;
      message += `Total Amount: ${this.formatCurrency(invoice.totalAmount, invoice.currency)}\n`;
      message += `Due Date: ${this.formatDate(invoice.dueDate)}\n\n`;
      
      if (options.includePaymentLink) {
        message += `Click here to pay: [Payment Link]\n\n`;
      }
      
      message += `Thank you for your business!`;
      return message;
    }
  }

  /**
   * Send copy to business owner
   */
  private async sendCopyToOwner(invoice: Invoice, pdfUrl: string): Promise<void> {
    try {
      // Get business owner's WhatsApp number from settings
      const ownerPhone = process.env.BUSINESS_OWNER_WHATSAPP || '';
      
      if (!ownerPhone) {
        this.log('Business owner WhatsApp number not configured');
        return;
      }

      await this.whatsappService.sendMessage({
        to: this.whatsappService.formatPhoneNumber(ownerPhone),
        type: 'document',
        content: pdfUrl,
        filename: `Invoice_${invoice.invoiceNumber}.pdf`,
        caption: `Copy of invoice ${invoice.invoiceNumber} sent to ${invoice.customerName}`,
      });
    } catch (error) {
      this.handleError(error, 'Failed to send copy to owner');
    }
  }

  /**
   * Update delivery status
   */
  async updateDeliveryStatus(
    invoiceId: string,
    status: 'delivered' | 'read',
    timestamp: Date
  ): Promise<void> {
    const delivery = this.deliveryTracking.get(invoiceId);
    if (delivery) {
      delivery.status = status;
      if (status === 'delivered') {
        delivery.deliveredAt = timestamp;
      } else if (status === 'read') {
        delivery.readAt = timestamp;
      }
      this.deliveryTracking.set(invoiceId, delivery);
      
      this.log(`Invoice ${invoiceId} status updated to ${status}`);
    }
  }

  /**
   * Get delivery status
   */
  getDeliveryStatus(invoiceId: string): InvoiceDelivery | null {
    return this.deliveryTracking.get(invoiceId) || null;
  }

  /**
   * Get all deliveries for a customer
   */
  getCustomerDeliveries(customerPhone: string): InvoiceDelivery[] {
    const formatted = this.whatsappService.formatPhoneNumber(customerPhone);
    return Array.from(this.deliveryTracking.values())
      .filter(d => d.customerPhone === formatted);
  }

  /**
   * Resend invoice
   */
  async resendInvoice(invoiceId: string): Promise<InvoiceDelivery> {
    const delivery = this.deliveryTracking.get(invoiceId);
    if (!delivery) {
      throw new Error(`Invoice delivery not found: ${invoiceId}`);
    }

    // Get invoice data (would come from database in real implementation)
    // For now, throw error as we need the full invoice object
    throw new Error('Resend functionality requires full invoice data');
  }

  /**
   * Format currency
   */
  private formatCurrency(amount: number, currency: string): string {
    if (currency === 'INR') {
      return `₹${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    }
    return `${currency} ${amount.toFixed(2)}`;
  }

  /**
   * Format date
   */
  private formatDate(date: Date): string {
    return date.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  }

  /**
   * Get delivery statistics
   */
  getDeliveryStats(): {
    total: number;
    sent: number;
    delivered: number;
    read: number;
    failed: number;
    readRate: number;
  } {
    const deliveries = Array.from(this.deliveryTracking.values());
    const total = deliveries.length;
    const sent = deliveries.filter(d => d.status === 'sent').length;
    const delivered = deliveries.filter(d => d.status === 'delivered').length;
    const read = deliveries.filter(d => d.status === 'read').length;
    const failed = deliveries.filter(d => d.status === 'failed').length;
    const readRate = total > 0 ? (read / total) * 100 : 0;

    return { total, sent, delivered, read, failed, readRate };
  }
}

// Export singleton instance
export const whatsappInvoiceSharing = new WhatsAppInvoiceSharing();
