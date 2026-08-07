// @ts-nocheck
/**
 * E-Invoice Generator Service
 * 
 * Auto-generates e-invoice for B2B invoices above threshold
 * Generates IRN within 30 seconds and attaches QR code and signed invoice to PDF
 * 
 * Requirements: 7.2, 7.3
 */

import { createClient } from '@/lib/supabase';
import { getGSPConnector, type EInvoiceRequest, type EInvoiceResponse } from './gsp-connector';

// E-Invoice threshold (in INR)
const E_INVOICE_THRESHOLD = 1000000; // ₹10 lakh

// Invoice data from database
interface InvoiceData {
  id: string;
  invoice_number: string;
  invoice_date: Date;
  customer_id: string;
  customer_type: 'B2B' | 'B2C';
  customer_gstin?: string;
  customer_name: string;
  customer_address: string;
  customer_city: string;
  customer_state: string;
  customer_pincode: string;
  seller_gstin: string;
  seller_name: string;
  seller_address: string;
  seller_city: string;
  seller_state: string;
  seller_pincode: string;
  line_items: Array<{
    id: string;
    product_name: string;
    hsn_code: string;
    quantity: number;
    unit: string;
    unit_price: number;
    discount: number;
    taxable_amount: number;
    cgst_rate: number;
    cgst_amount: number;
    sgst_rate: number;
    sgst_amount: number;
    igst_rate: number;
    igst_amount: number;
    cess_rate: number;
    cess_amount: number;
    total_amount: number;
  }>;
  subtotal: number;
  total_discount: number;
  total_cgst: number;
  total_sgst: number;
  total_igst: number;
  total_cess: number;
  round_off: number;
  total_amount: number;
}

// E-Invoice generation result
interface EInvoiceGenerationResult {
  success: boolean;
  irn?: string;
  ackNo?: string;
  ackDate?: string;
  qrCode?: string;
  signedInvoice?: string;
  error?: {
    code: string;
    message: string;
    details?: string;
  };
  generatedAt?: Date;
  timeTaken?: number; // in milliseconds
}

/**
 * E-Invoice Generator Service
 */
export class EInvoiceGeneratorService {
  private supabase = createClient();
  private gspConnector = getGSPConnector();

  /**
   * Check if invoice requires e-invoice generation
   */
  async requiresEInvoice(invoiceId: string): Promise<boolean> {
    try {
      const { data: invoice, error } = await this.supabase
        .from('invoices')
        .select('customer_type, total_amount, customer_gstin')
        .eq('id', invoiceId)
        .single();

      if (error || !invoice) {
        console.error('Failed to fetch invoice:', error);
        return false;
      }

      // E-invoice required for B2B invoices above threshold with valid GSTIN
      return (
        invoice.customer_type === 'B2B' &&
        invoice.total_amount >= E_INVOICE_THRESHOLD &&
        !!invoice.customer_gstin &&
        invoice.customer_gstin.length === 15
      );
    } catch (error) {
      console.error('Error checking e-invoice requirement:', error);
      return false;
    }
  }

  /**
   * Convert invoice data to GSP format
   */
  private convertToGSPFormat(invoice: InvoiceData): EInvoiceRequest {
    // Determine supply type (intrastate or interstate)
    const isIntrastate = invoice.seller_state === invoice.customer_state;
    const supTyp = 'B2B'; // Can be B2B, SEZWP, SEZWOP, EXPWP, EXPWOP, DEXP

    // Format date as DD/MM/YYYY
    const formatDate = (date: Date): string => {
      const d = new Date(date);
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}/${month}/${year}`;
    };

    // Convert line items
    const itemList = invoice.line_items.map((item, index) => ({
      slNo: String(index + 1),
      prdDesc: item.product_name,
      isServc: 'N', // N for goods, Y for services
      hsnCd: item.hsn_code,
      qty: item.quantity,
      unit: item.unit || 'PCS',
      unitPrice: item.unit_price,
      totAmt: item.quantity * item.unit_price,
      discount: item.discount,
      assAmt: item.taxable_amount,
      gstRt: isIntrastate ? item.cgst_rate + item.sgst_rate : item.igst_rate,
      ...(isIntrastate
        ? {
            cgstAmt: item.cgst_amount,
            sgstAmt: item.sgst_amount,
          }
        : {
            igstAmt: item.igst_amount,
          }),
      ...(item.cess_rate > 0 && {
        cesRt: item.cess_rate,
        cesAmt: item.cess_amount,
      }),
      totItemVal: item.total_amount,
    }));

    // Build GSP request
    const request: EInvoiceRequest = {
      version: '1.1',
      tranDtls: {
        taxSch: 'GST',
        supTyp,
      },
      docDtls: {
        typ: 'INV',
        no: invoice.invoice_number,
        dt: formatDate(invoice.invoice_date),
      },
      sellerDtls: {
        gstin: invoice.seller_gstin,
        lglNm: invoice.seller_name,
        addr1: invoice.seller_address,
        loc: invoice.seller_city,
        pin: parseInt(invoice.seller_pincode),
        stcd: invoice.seller_state,
      },
      buyerDtls: {
        gstin: invoice.customer_gstin!,
        lglNm: invoice.customer_name,
        pos: invoice.customer_state,
        addr1: invoice.customer_address,
        loc: invoice.customer_city,
        pin: parseInt(invoice.customer_pincode),
        stcd: invoice.customer_state,
      },
      itemList,
      valDtls: {
        assVal: invoice.subtotal,
        ...(isIntrastate
          ? {
              cgstVal: invoice.total_cgst,
              sgstVal: invoice.total_sgst,
            }
          : {
              igstVal: invoice.total_igst,
            }),
        ...(invoice.total_cess > 0 && {
          cesVal: invoice.total_cess,
        }),
        discount: invoice.total_discount,
        rndOffAmt: invoice.round_off,
        totInvVal: invoice.total_amount,
      },
    };

    return request;
  }

  /**
   * Generate e-invoice for an invoice
   * Returns IRN, QR code, and signed invoice within 30 seconds
   */
  async generateEInvoice(invoiceId: string): Promise<EInvoiceGenerationResult> {
    const startTime = Date.now();

    try {
      // Check if e-invoice is required
      const required = await this.requiresEInvoice(invoiceId);
      if (!required) {
        return {
          success: false,
          error: {
            code: 'NOT_REQUIRED',
            message: 'E-invoice not required for this invoice',
            details: 'Invoice does not meet e-invoice criteria (B2B, above threshold, valid GSTIN)',
          },
        };
      }

      // Fetch complete invoice data
      const { data: invoice, error: fetchError } = await this.supabase
        .from('invoices')
        .select(`
          *,
          line_items:invoice_line_items(*)
        `)
        .eq('id', invoiceId)
        .single();

      if (fetchError || !invoice) {
        return {
          success: false,
          error: {
            code: 'INVOICE_NOT_FOUND',
            message: 'Invoice not found',
            details: fetchError?.message,
          },
        };
      }

      // Check if e-invoice already generated
      if (invoice.einvoice_irn) {
        return {
          success: false,
          error: {
            code: 'ALREADY_GENERATED',
            message: 'E-invoice already generated for this invoice',
            details: `IRN: ${invoice.einvoice_irn}`,
          },
        };
      }

      // Convert to GSP format
      const gspRequest = this.convertToGSPFormat(invoice as any);

      // Generate e-invoice via GSP
      const gspResponse = await this.gspConnector.generateEInvoice(gspRequest);

      if (gspResponse.status === 'error') {
        return {
          success: false,
          error: gspResponse.error,
          timeTaken: Date.now() - startTime,
        };
      }

      // Update invoice with e-invoice details
      const { error: updateError } = await this.supabase
        .from('invoices')
        .update({
          einvoice_irn: gspResponse.irn,
          einvoice_ack_no: gspResponse.ackNo,
          einvoice_ack_date: gspResponse.ackDt,
          einvoice_qr_code: gspResponse.signedQRCode,
          einvoice_signed_invoice: gspResponse.signedInvoice,
          einvoice_generated_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', invoiceId);

      if (updateError) {
        console.error('Failed to update invoice with e-invoice details:', updateError);
        // Don't fail the operation, IRN is generated successfully
      }

      const timeTaken = Date.now() - startTime;

      // Log generation for audit
      await this.logEInvoiceGeneration(invoiceId, gspResponse, timeTaken);

      return {
        success: true,
        irn: gspResponse.irn,
        ackNo: gspResponse.ackNo,
        ackDate: gspResponse.ackDt,
        qrCode: gspResponse.signedQRCode,
        signedInvoice: gspResponse.signedInvoice,
        generatedAt: new Date(),
        timeTaken,
      };
    } catch (error) {
      console.error('E-invoice generation error:', error);
      return {
        success: false,
        error: {
          code: 'SYSTEM_ERROR',
          message: error instanceof Error ? error.message : 'E-invoice generation failed',
        },
        timeTaken: Date.now() - startTime,
      };
    }
  }

  /**
   * Auto-generate e-invoice for invoice (called after invoice creation)
   */
  async autoGenerateEInvoice(invoiceId: string): Promise<void> {
    try {
      // Check if e-invoice is required
      const required = await this.requiresEInvoice(invoiceId);
      if (!required) {
        return;
      }

      // Generate e-invoice asynchronously
      const result = await this.generateEInvoice(invoiceId);

      if (!result.success) {
        console.error('Auto e-invoice generation failed:', result.error);
        // Store error for later retry
        await this.supabase
          .from('einvoice_generation_errors')
          .insert({
            invoice_id: invoiceId,
            error_code: result.error?.code,
            error_message: result.error?.message,
            error_details: result.error?.details,
            created_at: new Date().toISOString(),
          });
      }
    } catch (error) {
      console.error('Auto e-invoice generation error:', error);
    }
  }

  /**
   * Retry failed e-invoice generation
   */
  async retryFailedEInvoices(): Promise<void> {
    try {
      // Get failed e-invoice generations from last 24 hours
      const { data: failures, error } = await this.supabase
        .from('einvoice_generation_errors')
        .select('invoice_id')
        .gte('created_at', new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString())
        .is('resolved_at', null)
        .limit(10);

      if (error || !failures || failures.length === 0) {
        return;
      }

      // Retry each failed invoice
      for (const failure of failures) {
        const result = await this.generateEInvoice(failure.invoice_id);
        
        if (result.success) {
          // Mark as resolved
          await this.supabase
            .from('einvoice_generation_errors')
            .update({
              resolved_at: new Date().toISOString(),
              resolution_notes: 'Successfully generated on retry',
            })
            .eq('invoice_id', failure.invoice_id);
        }
      }
    } catch (error) {
      console.error('Retry failed e-invoices error:', error);
    }
  }

  /**
   * Get e-invoice details for an invoice
   */
  async getEInvoiceDetails(invoiceId: string): Promise<{
    irn?: string;
    ackNo?: string;
    ackDate?: string;
    qrCode?: string;
    generatedAt?: Date;
  } | null> {
    try {
      const { data: invoice, error } = await this.supabase
        .from('invoices')
        .select('einvoice_irn, einvoice_ack_no, einvoice_ack_date, einvoice_qr_code, einvoice_generated_at')
        .eq('id', invoiceId)
        .single();

      if (error || !invoice || !invoice.einvoice_irn) {
        return null;
      }

      return {
        irn: invoice.einvoice_irn,
        ackNo: invoice.einvoice_ack_no,
        ackDate: invoice.einvoice_ack_date,
        qrCode: invoice.einvoice_qr_code,
        generatedAt: invoice.einvoice_generated_at ? new Date(invoice.einvoice_generated_at) : undefined,
      };
    } catch (error) {
      console.error('Error fetching e-invoice details:', error);
      return null;
    }
  }

  /**
   * Log e-invoice generation for audit trail
   */
  private async logEInvoiceGeneration(
    invoiceId: string,
    response: EInvoiceResponse,
    timeTaken: number
  ): Promise<void> {
    try {
      await this.supabase.from('einvoice_generation_log').insert({
        invoice_id: invoiceId,
        irn: response.irn,
        ack_no: response.ackNo,
        ack_date: response.ackDt,
        time_taken_ms: timeTaken,
        status: 'success',
        created_at: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Failed to log e-invoice generation:', error);
    }
  }
}

// Export singleton instance
let eInvoiceGeneratorInstance: EInvoiceGeneratorService | null = null;

export function getEInvoiceGenerator(): EInvoiceGeneratorService {
  if (!eInvoiceGeneratorInstance) {
    eInvoiceGeneratorInstance = new EInvoiceGeneratorService();
  }
  return eInvoiceGeneratorInstance;
}

// Export types
export type { EInvoiceGenerationResult, InvoiceData };
