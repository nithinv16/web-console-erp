// @ts-nocheck
/**
 * Quick Payment Service
 * Cash/UPI payment support with automatic change calculation and receipt printing
 * 
 * Requirements: 8.3
 */

import { createClient } from '@/lib/supabase';
import { newRequestId } from '@/lib/services/erp-rpc';

export interface QuickPaymentRequest {
  invoiceId: string;
  paymentMethod: 'CASH' | 'UPI' | 'CARD';
  amountReceived: number;
  upiReference?: string;
  cardReference?: string;
  notes?: string;
  /** Idempotency key for this payment attempt; reuse it when retrying the same tap. */
  requestId?: string;
}

export interface QuickPaymentResult {
  success: boolean;
  paymentId?: string;
  invoiceNumber?: string;
  totalAmount: number;
  amountReceived: number;
  changeAmount: number;
  paymentMethod: string;
  timestamp: Date;
  receiptData?: ReceiptData;
  error?: string;
}

export interface ReceiptData {
  invoiceNumber: string;
  date: Date;
  items: ReceiptItem[];
  subtotal: number;
  discount: number;
  tax: number;
  total: number;
  paymentMethod: string;
  amountReceived: number;
  change: number;
  storeName?: string;
  storeAddress?: string;
  storePhone?: string;
  storeGSTIN?: string;
}

export interface ReceiptItem {
  name: string;
  quantity: number;
  rate: number;
  amount: number;
}

export interface ChangeCalculation {
  totalAmount: number;
  amountReceived: number;
  changeAmount: number;
  denominations?: DenominationBreakdown;
}

export interface DenominationBreakdown {
  notes: { value: number; count: number }[];
  coins: { value: number; count: number }[];
}

export class QuickPaymentService {
  private supabase = createClient();

  // Indian currency denominations
  private readonly NOTE_DENOMINATIONS = [2000, 500, 200, 100, 50, 20, 10];
  private readonly COIN_DENOMINATIONS = [10, 5, 2, 1];

  /**
   * Process quick payment
   */
  async processPayment(request: QuickPaymentRequest): Promise<QuickPaymentResult> {
    try {
      // Get invoice details
      const { data: invoice, error: invoiceError } = await this.supabase
        .from('invoices')
        .select(`
          id,
          invoice_number,
          total_amount,
          customer_id,
          customers (name, phone, email)
        `)
        .eq('id', request.invoiceId)
        .single();

      if (invoiceError || !invoice) {
        return {
          success: false,
          totalAmount: 0,
          amountReceived: request.amountReceived,
          changeAmount: 0,
          paymentMethod: request.paymentMethod,
          timestamp: new Date(),
          error: 'Invoice not found'
        };
      }

      // What is still owed (a part-paid or credited invoice owes less than its total).
      const outstanding = Math.max(
        0,
        Number(invoice.total_amount || 0) - Number(invoice.paid_amount || 0) -
          Number(invoice.credited_amount || 0)
      );

      if (outstanding <= 0) {
        return {
          success: false,
          totalAmount: invoice.total_amount,
          amountReceived: request.amountReceived,
          changeAmount: 0,
          paymentMethod: request.paymentMethod,
          timestamp: new Date(),
          error: 'This invoice has nothing left to pay'
        };
      }

      if (request.amountReceived < outstanding) {
        return {
          success: false,
          totalAmount: outstanding,
          amountReceived: request.amountReceived,
          changeAmount: 0,
          paymentMethod: request.paymentMethod,
          timestamp: new Date(),
          error: 'Insufficient payment amount'
        };
      }

      const changeAmount = Math.round((request.amountReceived - outstanding) * 100) / 100;

      // One transaction through the ERP command: it locks the invoice, inserts the payment,
      // recomputes paid_amount and status, and is idempotent by request id. Writing
      // payments / invoices directly is refused by the database (and set statuses such as
      // 'COMPLETED' that the invoices CHECK does not allow).
      const user = await this.supabase.auth.getUser();
      const { data: result, error: paymentError } = await this.supabase.rpc('erp_record_payment', {
        p_seller_id: invoice.seller_id,
        p_invoice_id: request.invoiceId,
        p_amount: outstanding,
        p_payment_method: request.paymentMethod.toLowerCase(),
        p_payment_date: null,
        p_reference_number: request.upiReference || request.cardReference || null,
        p_notes: request.notes ?? null,
        p_created_by: user.data.user?.id ?? null,
        p_request_id: request.requestId ?? newRequestId(),
      });

      if (paymentError || !result) {
        return {
          success: false,
          totalAmount: outstanding,
          amountReceived: request.amountReceived,
          changeAmount,
          paymentMethod: request.paymentMethod,
          timestamp: new Date(),
          error: paymentError?.message
            ? String(paymentError.message).split('\nCONTEXT:')[0]
            : 'Failed to record payment'
        };
      }
      const payment = { id: (result as any).payment_id };

      // Generate receipt data
      const receiptData = await this.generateReceiptData(request.invoiceId);

      return {
        success: true,
        paymentId: payment.id,
        invoiceNumber: invoice.invoice_number,
        totalAmount: invoice.total_amount,
        amountReceived: request.amountReceived,
        changeAmount,
        paymentMethod: request.paymentMethod,
        timestamp: new Date(),
        receiptData
      };
    } catch (error) {
      console.error('Error processing payment:', error);
      return {
        success: false,
        totalAmount: 0,
        amountReceived: request.amountReceived,
        changeAmount: 0,
        paymentMethod: request.paymentMethod,
        timestamp: new Date(),
        error: 'Payment processing failed'
      };
    }
  }

  /**
   * Calculate change with denomination breakdown
   */
  calculateChange(totalAmount: number, amountReceived: number): ChangeCalculation {
    const changeAmount = amountReceived - totalAmount;

    if (changeAmount <= 0) {
      return {
        totalAmount,
        amountReceived,
        changeAmount: 0
      };
    }

    const denominations = this.calculateDenominations(changeAmount);

    return {
      totalAmount,
      amountReceived,
      changeAmount,
      denominations
    };
  }

  /**
   * Calculate denomination breakdown for change
   */
  private calculateDenominations(amount: number): DenominationBreakdown {
    let remaining = Math.round(amount);
    const notes: { value: number; count: number }[] = [];
    const coins: { value: number; count: number }[] = [];

    // Calculate notes
    for (const denomination of this.NOTE_DENOMINATIONS) {
      if (remaining >= denomination) {
        const count = Math.floor(remaining / denomination);
        notes.push({ value: denomination, count });
        remaining -= count * denomination;
      }
    }

    // Calculate coins
    for (const denomination of this.COIN_DENOMINATIONS) {
      if (remaining >= denomination) {
        const count = Math.floor(remaining / denomination);
        coins.push({ value: denomination, count });
        remaining -= count * denomination;
      }
    }

    return { notes, coins };
  }

  /**
   * Generate receipt data
   */
  private async generateReceiptData(invoiceId: string): Promise<ReceiptData> {
    try {
      // Get invoice with line items
      const { data: invoice, error } = await this.supabase
        .from('invoices')
        .select(`
          invoice_number,
          created_at,
          subtotal,
          discount_amount,
          tax_amount,
          total_amount,
          payment_method,
          invoice_line_items (
            description,
            quantity,
            rate,
            amount
          )
        `)
        .eq('id', invoiceId)
        .single();

      if (error || !invoice) {
        throw new Error('Failed to fetch invoice data');
      }

      // Get store details
      const { data: company } = await this.supabase
        .from('companies')
        .select('name, address, phone, gstin')
        .single();

      const items: ReceiptItem[] = invoice.invoice_line_items.map((item: any) => ({
        name: item.description,
        quantity: item.quantity,
        rate: item.rate,
        amount: item.amount
      }));

      return {
        invoiceNumber: invoice.invoice_number,
        date: new Date(invoice.created_at),
        items,
        subtotal: invoice.subtotal,
        discount: invoice.discount_amount || 0,
        tax: invoice.tax_amount || 0,
        total: invoice.total_amount,
        paymentMethod: invoice.payment_method,
        amountReceived: invoice.total_amount,
        change: 0,
        storeName: company?.name,
        storeAddress: company?.address,
        storePhone: company?.phone,
        storeGSTIN: company?.gstin
      };
    } catch (error) {
      console.error('Error generating receipt data:', error);
      throw error;
    }
  }

  /**
   * Format receipt for printing
   */
  formatReceiptForPrinting(receipt: ReceiptData): string {
    const lines: string[] = [];
    const width = 40; // Character width for thermal printer

    // Header
    lines.push(this.centerText(receipt.storeName || 'Store Name', width));
    if (receipt.storeAddress) {
      lines.push(this.centerText(receipt.storeAddress, width));
    }
    if (receipt.storePhone) {
      lines.push(this.centerText(`Tel: ${receipt.storePhone}`, width));
    }
    if (receipt.storeGSTIN) {
      lines.push(this.centerText(`GSTIN: ${receipt.storeGSTIN}`, width));
    }
    lines.push(this.repeatChar('=', width));

    // Invoice details
    lines.push(`Invoice: ${receipt.invoiceNumber}`);
    lines.push(`Date: ${receipt.date.toLocaleString()}`);
    lines.push(this.repeatChar('-', width));

    // Items
    lines.push(this.padRight('Item', 20) + this.padLeft('Qty', 5) + this.padLeft('Rate', 7) + this.padLeft('Amt', 8));
    lines.push(this.repeatChar('-', width));

    receipt.items.forEach(item => {
      lines.push(this.padRight(item.name, 20) + this.padLeft(item.quantity.toString(), 5) + 
                 this.padLeft(item.rate.toFixed(2), 7) + this.padLeft(item.amount.toFixed(2), 8));
    });

    lines.push(this.repeatChar('-', width));

    // Totals
    lines.push(this.padRight('Subtotal:', 32) + this.padLeft(receipt.subtotal.toFixed(2), 8));
    if (receipt.discount > 0) {
      lines.push(this.padRight('Discount:', 32) + this.padLeft(`-${receipt.discount.toFixed(2)}`, 8));
    }
    lines.push(this.padRight('Tax:', 32) + this.padLeft(receipt.tax.toFixed(2), 8));
    lines.push(this.repeatChar('=', width));
    lines.push(this.padRight('TOTAL:', 32) + this.padLeft(receipt.total.toFixed(2), 8));
    lines.push(this.repeatChar('=', width));

    // Payment details
    lines.push(`Payment Method: ${receipt.paymentMethod}`);
    lines.push(this.padRight('Amount Received:', 32) + this.padLeft(receipt.amountReceived.toFixed(2), 8));
    if (receipt.change > 0) {
      lines.push(this.padRight('Change:', 32) + this.padLeft(receipt.change.toFixed(2), 8));
    }

    // Footer
    lines.push(this.repeatChar('=', width));
    lines.push(this.centerText('Thank You! Visit Again', width));
    lines.push('');
    lines.push('');

    return lines.join('\n');
  }

  // Helper methods for receipt formatting
  private centerText(text: string, width: number): string {
    const padding = Math.max(0, Math.floor((width - text.length) / 2));
    return ' '.repeat(padding) + text;
  }

  private padRight(text: string, width: number): string {
    return text.substring(0, width).padEnd(width, ' ');
  }

  private padLeft(text: string, width: number): string {
    return text.substring(0, width).padStart(width, ' ');
  }

  private repeatChar(char: string, count: number): string {
    return char.repeat(count);
  }

  /**
   * Get payment summary for the day
   */
  async getDailyPaymentSummary(): Promise<{
    totalSales: number;
    cashPayments: number;
    upiPayments: number;
    cardPayments: number;
    transactionCount: number;
  }> {
    try {
      const today = new Date();
      today.setHours(0, 0, 0, 0);

      const { data, error } = await this.supabase
        .from('payments')
        .select('amount, payment_method')
        .gte('payment_date', today.toISOString());

      if (error || !data) {
        return {
          totalSales: 0,
          cashPayments: 0,
          upiPayments: 0,
          cardPayments: 0,
          transactionCount: 0
        };
      }

      const summary = data.reduce(
        (acc, payment) => {
          acc.totalSales += payment.amount;
          acc.transactionCount++;

          switch (payment.payment_method) {
            case 'CASH':
              acc.cashPayments += payment.amount;
              break;
            case 'UPI':
              acc.upiPayments += payment.amount;
              break;
            case 'CARD':
              acc.cardPayments += payment.amount;
              break;
          }

          return acc;
        },
        {
          totalSales: 0,
          cashPayments: 0,
          upiPayments: 0,
          cardPayments: 0,
          transactionCount: 0
        }
      );

      return summary;
    } catch (error) {
      console.error('Error getting daily payment summary:', error);
      throw error;
    }
  }
}

export const quickPaymentService = new QuickPaymentService();
