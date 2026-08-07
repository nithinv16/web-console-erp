// @ts-nocheck
/**
 * E-Waybill Generator Service
 * 
 * Auto-generates e-waybill for invoices >₹50,000
 * Pre-fills transporter details and vehicle number
 * Supports Part-A and Part-B workflows
 * 
 * Requirements: 7.5, 7.6, 7.7
 */

import { createClient } from '@/lib/supabase';

// E-Waybill threshold (in INR)
const E_WAYBILL_THRESHOLD = 50000; // ₹50,000

// E-Waybill Part-A data (invoice details)
interface EWaybillPartA {
  supplyType: 'O' | 'I' | 'E'; // Outward, Inward, Export
  subSupplyType: string; // 1-Supply, 2-Import, 3-Export, etc.
  docType: 'INV' | 'CHL' | 'BIL' | 'BOE' | 'OTH';
  docNo: string;
  docDate: string; // DD/MM/YYYY
  fromGstin: string;
  fromTrdName: string;
  fromAddr1: string;
  fromAddr2?: string;
  fromPlace: string;
  fromPincode: number;
  fromStateCode: string;
  toGstin: string;
  toTrdName: string;
  toAddr1: string;
  toAddr2?: string;
  toPlace: string;
  toPincode: number;
  toStateCode: string;
  totalValue: number;
  cgstValue: number;
  sgstValue: number;
  igstValue: number;
  cessValue: number;
  transporterId?: string;
  transporterName?: string;
  transDocNo?: string;
  transMode: '1' | '2' | '3' | '4'; // 1-Road, 2-Rail, 3-Air, 4-Ship
  transDistance: number; // in KM
  vehicleNo?: string;
  vehicleType: 'R' | 'O'; // R-Regular, O-Over Dimensional Cargo
  itemList: Array<{
    productName: string;
    productDesc?: string;
    hsnCode: string;
    quantity: number;
    qtyUnit: string;
    taxableAmount: number;
    cgstRate: number;
    sgstRate: number;
    igstRate: number;
    cessRate: number;
  }>;
}

// E-Waybill Part-B data (transporter details)
interface EWaybillPartB {
  ewaybillNo: string;
  vehicleNo: string;
  fromPlace: string;
  fromState: string;
  reasonCode: '1' | '2' | '3' | '4' | '5'; // 1-Transshipment, 2-First Time, 3-Others, 4-Natural Calamity, 5-Trans-shipment within 8 hours
  reasonRem?: string;
  transDocNo?: string;
  transDocDate?: string;
  transporterId?: string;
  transporterName?: string;
  transMode: '1' | '2' | '3' | '4';
}

// E-Waybill generation response
interface EWaybillResponse {
  success: boolean;
  ewaybillNo?: string;
  ewaybillDate?: string;
  validUpto?: string;
  error?: {
    code: string;
    message: string;
    details?: string;
  };
  generatedAt?: Date;
  timeTaken?: number;
}

// Invoice data for e-waybill
interface InvoiceForEWaybill {
  id: string;
  invoice_number: string;
  invoice_date: Date;
  customer_type: 'B2B' | 'B2C';
  seller_gstin: string;
  seller_name: string;
  seller_address: string;
  seller_city: string;
  seller_state: string;
  seller_pincode: string;
  customer_gstin?: string;
  customer_name: string;
  customer_address: string;
  customer_city: string;
  customer_state: string;
  customer_pincode: string;
  line_items: Array<{
    product_name: string;
    hsn_code: string;
    quantity: number;
    unit: string;
    taxable_amount: number;
    cgst_rate: number;
    sgst_rate: number;
    igst_rate: number;
    cess_rate: number;
  }>;
  subtotal: number;
  total_cgst: number;
  total_sgst: number;
  total_igst: number;
  total_cess: number;
  total_amount: number;
  transporter_id?: string;
  transporter_name?: string;
  vehicle_no?: string;
  transport_mode?: string;
  distance?: number;
}

/**
 * E-Waybill Generator Service
 */
export class EWaybillGeneratorService {
  private supabase = createClient();

  /**
   * Check if invoice requires e-waybill generation
   */
  async requiresEWaybill(invoiceId: string): Promise<boolean> {
    try {
      const { data: invoice, error } = await this.supabase
        .from('invoices')
        .select('total_amount, seller_state, customer_state')
        .eq('id', invoiceId)
        .single();

      if (error || !invoice) {
        console.error('Failed to fetch invoice:', error);
        return false;
      }

      // E-waybill required for invoices above threshold when goods are transported
      // Especially for interstate transactions
      return invoice.total_amount >= E_WAYBILL_THRESHOLD;
    } catch (error) {
      console.error('Error checking e-waybill requirement:', error);
      return false;
    }
  }

  /**
   * Calculate e-waybill validity based on distance
   * Rules:
   * - Up to 100 km: 1 day
   * - 100-300 km: 3 days
   * - 300-500 km: 5 days
   * - 500-1000 km: 10 days
   * - Above 1000 km: 15 days
   */
  private calculateValidity(distanceKm: number): Date {
    const now = new Date();
    let validityDays = 1;

    if (distanceKm <= 100) {
      validityDays = 1;
    } else if (distanceKm <= 300) {
      validityDays = 3;
    } else if (distanceKm <= 500) {
      validityDays = 5;
    } else if (distanceKm <= 1000) {
      validityDays = 10;
    } else {
      validityDays = 15;
    }

    return new Date(now.getTime() + validityDays * 24 * 60 * 60 * 1000);
  }

  /**
   * Convert invoice data to e-waybill Part-A format
   */
  private convertToPartAFormat(invoice: InvoiceForEWaybill): EWaybillPartA {
    // Determine supply type
    const isInterstate = invoice.seller_state !== invoice.customer_state;
    const supplyType: 'O' | 'I' | 'E' = 'O'; // Outward supply

    // Format date as DD/MM/YYYY
    const formatDate = (date: Date): string => {
      const d = new Date(date);
      const day = String(d.getDate()).padStart(2, '0');
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const year = d.getFullYear();
      return `${day}/${month}/${year}`;
    };

    // Convert line items
    const itemList = invoice.line_items.map((item) => ({
      productName: item.product_name,
      hsnCode: item.hsn_code,
      quantity: item.quantity,
      qtyUnit: item.unit || 'PCS',
      taxableAmount: item.taxable_amount,
      cgstRate: item.cgst_rate,
      sgstRate: item.sgst_rate,
      igstRate: item.igst_rate,
      cessRate: item.cess_rate,
    }));

    // Build Part-A data
    const partA: EWaybillPartA = {
      supplyType,
      subSupplyType: '1', // Supply
      docType: 'INV',
      docNo: invoice.invoice_number,
      docDate: formatDate(invoice.invoice_date),
      fromGstin: invoice.seller_gstin,
      fromTrdName: invoice.seller_name,
      fromAddr1: invoice.seller_address,
      fromPlace: invoice.seller_city,
      fromPincode: parseInt(invoice.seller_pincode),
      fromStateCode: invoice.seller_state,
      toGstin: invoice.customer_gstin || 'URP', // URP for unregistered person
      toTrdName: invoice.customer_name,
      toAddr1: invoice.customer_address,
      toPlace: invoice.customer_city,
      toPincode: parseInt(invoice.customer_pincode),
      toStateCode: invoice.customer_state,
      totalValue: invoice.total_amount,
      cgstValue: invoice.total_cgst,
      sgstValue: invoice.total_sgst,
      igstValue: invoice.total_igst,
      cessValue: invoice.total_cess,
      transporterId: invoice.transporter_id,
      transporterName: invoice.transporter_name,
      transMode: (invoice.transport_mode as '1' | '2' | '3' | '4') || '1', // Default to Road
      transDistance: invoice.distance || 100, // Default 100 km if not specified
      vehicleNo: invoice.vehicle_no,
      vehicleType: 'R', // Regular
      itemList,
    };

    return partA;
  }

  /**
   * Generate e-waybill Part-A (invoice details)
   */
  async generatePartA(invoiceId: string): Promise<EWaybillResponse> {
    const startTime = Date.now();

    try {
      // Check if e-waybill is required
      const required = await this.requiresEWaybill(invoiceId);
      if (!required) {
        return {
          success: false,
          error: {
            code: 'NOT_REQUIRED',
            message: 'E-waybill not required for this invoice',
            details: 'Invoice amount is below ₹50,000 threshold',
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

      // Check if e-waybill already generated
      if (invoice.ewaybill_no) {
        return {
          success: false,
          error: {
            code: 'ALREADY_GENERATED',
            message: 'E-waybill already generated for this invoice',
            details: `E-Waybill No: ${invoice.ewaybill_no}`,
          },
        };
      }

      // Convert to Part-A format
      const partAData = this.convertToPartAFormat(invoice as any);

      // In production, call actual GSP API for e-waybill generation
      // For now, simulate generation
      const ewaybillNo = this.generateEWaybillNumber();
      const ewaybillDate = new Date();
      const validUpto = this.calculateValidity(partAData.transDistance);

      // Update invoice with e-waybill details
      const { error: updateError } = await this.supabase
        .from('invoices')
        .update({
          ewaybill_no: ewaybillNo,
          ewaybill_date: ewaybillDate.toISOString(),
          ewaybill_valid_upto: validUpto.toISOString(),
          ewaybill_vehicle_no: partAData.vehicleNo,
          ewaybill_transporter_id: partAData.transporterId,
          ewaybill_transporter_name: partAData.transporterName,
          ewaybill_distance: partAData.transDistance,
          updated_at: new Date().toISOString(),
        })
        .eq('id', invoiceId);

      if (updateError) {
        console.error('Failed to update invoice with e-waybill details:', updateError);
      }

      const timeTaken = Date.now() - startTime;

      // Log generation for audit
      await this.logEWaybillGeneration(invoiceId, ewaybillNo, timeTaken);

      return {
        success: true,
        ewaybillNo,
        ewaybillDate: ewaybillDate.toISOString(),
        validUpto: validUpto.toISOString(),
        generatedAt: new Date(),
        timeTaken,
      };
    } catch (error) {
      console.error('E-waybill generation error:', error);
      return {
        success: false,
        error: {
          code: 'SYSTEM_ERROR',
          message: error instanceof Error ? error.message : 'E-waybill generation failed',
        },
        timeTaken: Date.now() - startTime,
      };
    }
  }

  /**
   * Update e-waybill Part-B (transporter details)
   * Used when vehicle changes during transit
   */
  async updatePartB(
    invoiceId: string,
    partBData: Omit<EWaybillPartB, 'ewaybillNo'>,
    gpsLocation?: string,
    updatedBy?: string
  ): Promise<EWaybillResponse> {
    try {
      // Get current e-waybill details
      const { data: invoice, error: fetchError } = await this.supabase
        .from('invoices')
        .select('ewaybill_no, ewaybill_valid_upto, ewaybill_cancelled_at')
        .eq('id', invoiceId)
        .single();

      if (fetchError || !invoice) {
        return {
          success: false,
          error: {
            code: 'INVOICE_NOT_FOUND',
            message: 'Invoice not found',
          },
        };
      }

      if (!invoice.ewaybill_no) {
        return {
          success: false,
          error: {
            code: 'NO_EWAYBILL',
            message: 'No e-waybill found for this invoice',
          },
        };
      }

      if (invoice.ewaybill_cancelled_at) {
        return {
          success: false,
          error: {
            code: 'EWAYBILL_CANCELLED',
            message: 'E-waybill has been cancelled',
          },
        };
      }

      if (new Date(invoice.ewaybill_valid_upto) < new Date()) {
        return {
          success: false,
          error: {
            code: 'EWAYBILL_EXPIRED',
            message: 'E-waybill has expired',
          },
        };
      }

      // Update invoice with new vehicle details
      const { error: updateError } = await this.supabase
        .from('invoices')
        .update({
          ewaybill_vehicle_no: partBData.vehicleNo,
          ewaybill_transporter_id: partBData.transporterId,
          ewaybill_transporter_name: partBData.transporterName,
          ewaybill_part_b_updated_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', invoiceId);

      if (updateError) {
        console.error('Failed to update Part-B:', updateError);
        return {
          success: false,
          error: {
            code: 'UPDATE_FAILED',
            message: 'Failed to update Part-B details',
          },
        };
      }

      // Log Part-B update
      await this.supabase.from('ewaybill_part_b_updates').insert({
        invoice_id: invoiceId,
        ewaybill_no: invoice.ewaybill_no,
        vehicle_no: partBData.vehicleNo,
        transporter_id: partBData.transporterId,
        transporter_name: partBData.transporterName,
        update_reason: partBData.reasonRem,
        gps_location: gpsLocation,
        updated_by: updatedBy,
        created_at: new Date().toISOString(),
      });

      return {
        success: true,
        ewaybillNo: invoice.ewaybill_no,
        generatedAt: new Date(),
      };
    } catch (error) {
      console.error('Part-B update error:', error);
      return {
        success: false,
        error: {
          code: 'SYSTEM_ERROR',
          message: error instanceof Error ? error.message : 'Part-B update failed',
        },
      };
    }
  }

  /**
   * Auto-generate e-waybill for invoice (called after invoice creation)
   */
  async autoGenerateEWaybill(invoiceId: string): Promise<void> {
    try {
      // Check if e-waybill is required
      const required = await this.requiresEWaybill(invoiceId);
      if (!required) {
        return;
      }

      // Generate e-waybill asynchronously
      const result = await this.generatePartA(invoiceId);

      if (!result.success) {
        console.error('Auto e-waybill generation failed:', result.error);
        // Store error for later retry
        await this.supabase
          .from('ewaybill_generation_errors')
          .insert({
            invoice_id: invoiceId,
            error_code: result.error?.code,
            error_message: result.error?.message,
            error_details: result.error?.details,
            created_at: new Date().toISOString(),
          });
      }
    } catch (error) {
      console.error('Auto e-waybill generation error:', error);
    }
  }

  /**
   * Cancel e-waybill
   */
  async cancelEWaybill(invoiceId: string, reason: string): Promise<EWaybillResponse> {
    try {
      const { data: invoice, error: fetchError } = await this.supabase
        .from('invoices')
        .select('ewaybill_no')
        .eq('id', invoiceId)
        .single();

      if (fetchError || !invoice || !invoice.ewaybill_no) {
        return {
          success: false,
          error: {
            code: 'NO_EWAYBILL',
            message: 'No e-waybill found for this invoice',
          },
        };
      }

      // Update invoice
      const { error: updateError } = await this.supabase
        .from('invoices')
        .update({
          ewaybill_cancelled_at: new Date().toISOString(),
          ewaybill_cancel_reason: reason,
          updated_at: new Date().toISOString(),
        })
        .eq('id', invoiceId);

      if (updateError) {
        return {
          success: false,
          error: {
            code: 'CANCELLATION_FAILED',
            message: 'Failed to cancel e-waybill',
          },
        };
      }

      return {
        success: true,
        ewaybillNo: invoice.ewaybill_no,
        generatedAt: new Date(),
      };
    } catch (error) {
      console.error('E-waybill cancellation error:', error);
      return {
        success: false,
        error: {
          code: 'SYSTEM_ERROR',
          message: error instanceof Error ? error.message : 'E-waybill cancellation failed',
        },
      };
    }
  }

  /**
   * Get e-waybill details for an invoice
   */
  async getEWaybillDetails(invoiceId: string): Promise<{
    ewaybillNo?: string;
    ewaybillDate?: Date;
    validUpto?: Date;
    vehicleNo?: string;
    transporterName?: string;
    distance?: number;
    status: 'active' | 'expired' | 'cancelled' | 'none';
  }> {
    try {
      const { data: invoice, error } = await this.supabase
        .from('invoices')
        .select(
          'ewaybill_no, ewaybill_date, ewaybill_valid_upto, ewaybill_vehicle_no, ewaybill_transporter_name, ewaybill_distance, ewaybill_cancelled_at'
        )
        .eq('id', invoiceId)
        .single();

      if (error || !invoice || !invoice.ewaybill_no) {
        return { status: 'none' };
      }

      let status: 'active' | 'expired' | 'cancelled' | 'none' = 'active';
      if (invoice.ewaybill_cancelled_at) {
        status = 'cancelled';
      } else if (new Date(invoice.ewaybill_valid_upto) < new Date()) {
        status = 'expired';
      }

      return {
        ewaybillNo: invoice.ewaybill_no,
        ewaybillDate: invoice.ewaybill_date ? new Date(invoice.ewaybill_date) : undefined,
        validUpto: invoice.ewaybill_valid_upto ? new Date(invoice.ewaybill_valid_upto) : undefined,
        vehicleNo: invoice.ewaybill_vehicle_no,
        transporterName: invoice.ewaybill_transporter_name,
        distance: invoice.ewaybill_distance,
        status,
      };
    } catch (error) {
      console.error('Error fetching e-waybill details:', error);
      return { status: 'none' };
    }
  }

  /**
   * Generate e-waybill number (simulation)
   * In production, this would come from GSP API
   */
  private generateEWaybillNumber(): string {
    const timestamp = Date.now().toString();
    const random = Math.floor(Math.random() * 1000000).toString().padStart(6, '0');
    return `EWB${timestamp.slice(-6)}${random}`;
  }

  /**
   * Log e-waybill generation for audit trail
   */
  private async logEWaybillGeneration(
    invoiceId: string,
    ewaybillNo: string,
    timeTaken: number
  ): Promise<void> {
    try {
      await this.supabase.from('ewaybill_generation_log').insert({
        invoice_id: invoiceId,
        ewaybill_no: ewaybillNo,
        time_taken_ms: timeTaken,
        status: 'success',
        created_at: new Date().toISOString(),
      });
    } catch (error) {
      console.error('Failed to log e-waybill generation:', error);
    }
  }
}

// Export singleton instance
let eWaybillGeneratorInstance: EWaybillGeneratorService | null = null;

export function getEWaybillGenerator(): EWaybillGeneratorService {
  if (!eWaybillGeneratorInstance) {
    eWaybillGeneratorInstance = new EWaybillGeneratorService();
  }
  return eWaybillGeneratorInstance;
}

// Export types
export type { EWaybillPartA, EWaybillPartB, EWaybillResponse, InvoiceForEWaybill };
