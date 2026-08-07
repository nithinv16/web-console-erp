// @ts-nocheck
/**
 * WhatsApp Payment Confirmation Service
 * 
 * Sends payment confirmation via WhatsApp:
 * - Thank you message
 * - Payment confirmation details
 * - Updates customer records
 * 
 * Requirements: 15.7
 */

import { createClient } from '@/lib/supabase';
import { whatsappAPI } from './whatsapp-business-api';
import { paymentConfirmationTemplate } from './message-templates';

export interface PaymentConfirmationRequest {
  paymentId: string;
  invoiceId: string;
  customerId: string;
  customerPhone: string;
  amount: number;
}

export interface PaymentConfirmationResult {
  success: boolean;
  messageId?: string;
  error?: string;
}

export class PaymentConfirmationService {
  private supabase = createClient();

  /**
   * Send payment confirmation via WhatsApp
   */
  async sendConfirmation(request: PaymentConfirmationRequest): Promise<PaymentConfirmationResult> {
    try {
      // 1. Get invoice details
      const { data: invoice, error: invoiceError } = await this.supabase
        .from('invoices')
        .select('invoice_number, customer:customers(name)')
        .eq('id', request.invoiceId)
        .single();

      if (invoiceError || !invoice) {
        throw new Error('Invoice not found');
      }

      // 2. Get customer name
      const customerName = invoice.customer?.name || 'Customer';

      // 3. Format amount
      const amount = new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
      }).format(request.amount);

      // 4. Format payment date
      const paymentDate = new Date().toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });

      // 5. Send confirmation message
      const template = paymentConfirmationTemplate(
        customerName,
        amount,
        invoice.invoice_number,
        paymentDate
      );

      const result = await whatsappAPI.sendTemplateMessage(request.customerPhone, template);

      if (result.success) {
        // Log confirmation sent
        await this.logConfirmationSent({
          paymentId: request.paymentId,
          invoiceId: request.invoiceId,
          customerId: request.customerId,
          messageId: result.messageId!,
          phoneNumber: request.customerPhone,
        });

        return {
          success: true,
          messageId: result.messageId,
        };
      }

      return {
        success: false,
        error: result.error || 'Failed to send confirmation',
      };
    } catch (error) {
      console.error('Error sending payment confirmation:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Send thank you message (simpler version)
   */
  async sendThankYouMessage(
    phoneNumber: string,
    customerName: string,
    amount: number
  ): Promise<PaymentConfirmationResult> {
    try {
      const amountFormatted = new Intl.NumberFormat('en-IN', {
        style: 'currency',
        currency: 'INR',
      }).format(amount);

      const message = `🙏 *Thank You!*\n\n` +
        `Dear ${customerName},\n\n` +
        `We have received your payment of ${amountFormatted}.\n\n` +
        `We appreciate your business! If you have any questions, please don't hesitate to contact us.\n\n` +
        `Thank you for choosing us!`;

      const result = await whatsappAPI.sendTextMessage(phoneNumber, message);

      return {
        success: result.success,
        messageId: result.messageId,
        error: result.error,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Unknown error',
      };
    }
  }

  /**
   * Log confirmation sent
   */
  private async logConfirmationSent(data: {
    paymentId: string;
    invoiceId: string;
    customerId: string;
    messageId: string;
    phoneNumber: string;
  }): Promise<void> {
    try {
      await this.supabase.from('payment_confirmations').insert({
        payment_id: data.paymentId,
        invoice_id: data.invoiceId,
        customer_id: data.customerId,
        whatsapp_message_id: data.messageId,
        phone_number: data.phoneNumber,
        sent_at: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Error logging payment confirmation:', error);
    }
  }

  /**
   * Auto-send confirmation when payment is recorded
   */
  async autoSendConfirmation(paymentId: string): Promise<void> {
    try {
      // Get payment details
      const { data: payment, error } = await this.supabase
        .from('payments')
        .select(`
          id,
          invoice_id,
          customer_id,
          amount,
          customers(phone, whatsapp_enabled, name)
        `)
        .eq('id', paymentId)
        .single();

      if (error || !payment) {
        console.error('Payment not found:', paymentId);
        return;
      }

      const customer = payment.customers;
      if (!customer?.phone || !customer?.whatsapp_enabled) {
        console.log('Customer WhatsApp not enabled or phone not available');
        return;
      }

      // Send confirmation
      await this.sendConfirmation({
        paymentId: payment.id,
        invoiceId: payment.invoice_id,
        customerId: payment.customer_id,
        customerPhone: customer.phone,
        amount: payment.amount,
      });
    } catch (error) {
      console.error('Error auto-sending payment confirmation:', error);
    }
  }
}

export const paymentConfirmationService = new PaymentConfirmationService();

