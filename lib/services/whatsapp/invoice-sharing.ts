// @ts-nocheck
/**
 * WhatsApp Invoice Sharing Service
 * 
 * Handles sending invoices to customers via WhatsApp with payment links
 * and tracking delivery status.
 * 
 * Requirements: 15.2
 * - Send invoice PDF via WhatsApp
 * - Include payment link
 * - Track message delivery
 */

import { createClient } from '@/lib/supabase';
import { whatsappAPI, SendMessageResult } from './whatsapp-business-api';
import { invoiceTemplate } from './message-templates';

export interface InvoiceSharingRequest {
  invoiceId: string;
  customerId: string;
  phoneNumber: string;
  includePaymentLink?: boolean;
  language?: 'en' | 'hi';
}

export interface InvoiceSharingResult {
  success: boolean;
  messageId?: string;
  error?: string;
  deliveryStatus?: 'sent' | 'delivered' | 'read' | 'failed';
}

export class InvoiceSharing {
  /**
   * Share invoice via WhatsApp
   * 
   * Sends invoice PDF to customer's WhatsApp with optional payment link
   * and tracks delivery status
   */
  async shareInvoice(request: InvoiceSharingRequest): Promise<InvoiceSharingResult> {
    try {
      const supabase = createClient();

      // 1. Fetch invoice details
      const { data: invoice, error: invoiceError } = await supabase
        .from('invoices')
        .select(`
          *,
          customer:customers(name, phone, email),
          company:companies(name, phone, email, gst_number)
        `)
        .eq('id', request.invoiceId)
        .single();

      if (invoiceError || !invoice) {
        throw new Error('Invoice not found');
      }

      // 2. Generate invoice PDF URL
      const invoicePdfUrl = await this.getInvoicePdfUrl(request.invoiceId);

      // 3. Generate payment link if requested
      let paymentLink = '';
      if (request.includePaymentLink) {
        paymentLink = await this.generatePaymentLink(request.invoiceId, invoice.total_amount);
      }

      // 4. Format phone number
      const phoneNumber = this.formatPhoneNumber(request.phoneNumber);

      // 5. Prepare template parameters
      const customerName = invoice.customer?.name || 'Customer';
      const invoiceNumber = invoice.invoice_number;
      const amount = this.formatCurrency(invoice.total_amount);

      // 6. Send invoice via WhatsApp
      let result: SendMessageResult;

      // Try sending as template first (requires pre-approved template)
      const template = invoiceTemplate(
        customerName,
        invoiceNumber,
        amount,
        invoicePdfUrl
      );

      result = await whatsappAPI.sendTemplateMessage(phoneNumber, template);

      // If template fails, fall back to document + text message
      if (!result.success) {
        // Send document
        result = await whatsappAPI.sendDocument(
          phoneNumber,
          invoicePdfUrl,
          `Invoice_${invoiceNumber}.pdf`,
          `Invoice #${invoiceNumber} for ${amount}`
        );

        // Send payment link as separate message if requested
        if (result.success && paymentLink) {
          await whatsappAPI.sendTextMessage(
            phoneNumber,
            `Pay online: ${paymentLink}`
          );
        }
      }

      // 7. Log invoice sharing activity
      if (result.success) {
        await this.logInvoiceSharing({
          invoiceId: request.invoiceId,
          customerId: request.customerId,
          messageId: result.messageId!,
          phoneNumber,
          paymentLink,
          status: 'sent',
        });
      }

      return {
        success: result.success,
        messageId: result.messageId,
        error: result.error,
        deliveryStatus: result.success ? 'sent' : 'failed',
      };
    } catch (error) {
      console.error('Error sharing invoice:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
        deliveryStatus: 'failed',
      };
    }
  }

  /**
   * Get invoice PDF URL
   * 
   * Generates or retrieves the publicly accessible URL for the invoice PDF
   */
  private async getInvoicePdfUrl(invoiceId: string): Promise<string> {
    const supabase = createClient();

    // Check if PDF already exists in storage
    const { data: existingFile } = await supabase
      .storage
      .from('invoices')
      .list('', {
        search: `invoice_${invoiceId}.pdf`,
      });

    if (existingFile && existingFile.length > 0) {
      // Get public URL
      const { data } = supabase
        .storage
        .from('invoices')
        .getPublicUrl(`invoice_${invoiceId}.pdf`);

      return data.publicUrl;
    }

    // Generate PDF and upload to storage
    // This would call the invoice PDF generation service
    const pdfUrl = `${process.env.NEXT_PUBLIC_APP_URL}/api/invoices/${invoiceId}/pdf`;
    
    return pdfUrl;
  }

  /**
   * Generate payment link
   * 
   * Creates a payment link for the invoice using configured payment gateway
   */
  private async generatePaymentLink(invoiceId: string, amount: number): Promise<string> {
    const supabase = createClient();

    // Check if payment link already exists
    const { data: existingLink } = await supabase
      .from('payment_links')
      .select('link_url')
      .eq('invoice_id', invoiceId)
      .eq('status', 'active')
      .single();

    if (existingLink) {
      return existingLink.link_url;
    }

    // Generate new payment link
    // This would integrate with payment gateway (Razorpay, Paytm, etc.)
    const paymentLink = `${process.env.NEXT_PUBLIC_APP_URL}/pay/${invoiceId}`;

    // Store payment link
    await supabase.from('payment_links').insert({
      invoice_id: invoiceId,
      link_url: paymentLink,
      amount,
      status: 'active',
      expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(), // 30 days
    });

    return paymentLink;
  }

  /**
   * Log invoice sharing activity
   */
  private async logInvoiceSharing(data: {
    invoiceId: string;
    customerId: string;
    messageId: string;
    phoneNumber: string;
    paymentLink: string;
    status: string;
  }): Promise<void> {
    try {
      const supabase = createClient();

      await supabase.from('invoice_sharing_log').insert({
        invoice_id: data.invoiceId,
        customer_id: data.customerId,
        whatsapp_message_id: data.messageId,
        phone_number: data.phoneNumber,
        payment_link: data.paymentLink,
        status: data.status,
        shared_at: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Error logging invoice sharing:', error);
    }
  }

  /**
   * Update delivery status
   * 
   * Called by webhook when message status changes
   */
  async updateDeliveryStatus(
    messageId: string,
    status: 'delivered' | 'read' | 'failed'
  ): Promise<void> {
    try {
      const supabase = createClient();

      await supabase
        .from('invoice_sharing_log')
        .update({
          status,
          updated_at: new Date().toISOString(),
        })
        .eq('whatsapp_message_id', messageId);
    } catch (error) {
      console.error('Error updating delivery status:', error);
    }
  }

  /**
   * Get sharing history for an invoice
   */
  async getSharingHistory(invoiceId: string): Promise<any[]> {
    try {
      const supabase = createClient();

      const { data, error } = await supabase
        .from('invoice_sharing_log')
        .select('*')
        .eq('invoice_id', invoiceId)
        .order('shared_at', { ascending: false });

      if (error) throw error;

      return data || [];
    } catch (error) {
      console.error('Error fetching sharing history:', error);
      return [];
    }
  }

  /**
   * Format phone number to E.164 format
   */
  private formatPhoneNumber(phone: string): string {
    // Remove all non-numeric characters
    let cleaned = phone.replace(/\D/g, '');
    
    // Add country code if not present (assuming India +91)
    if (!cleaned.startsWith('91') && cleaned.length === 10) {
      cleaned = '91' + cleaned;
    }
    
    return cleaned;
  }

  /**
   * Format currency amount
   */
  private formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
    }).format(amount);
  }
}

// Export singleton instance
export const invoiceSharing = new InvoiceSharing();
