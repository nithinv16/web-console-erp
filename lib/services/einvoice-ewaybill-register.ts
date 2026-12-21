/**
 * E-Invoice and E-Waybill Register Service
 * 
 * Provides search, filter, and export capabilities
 * Maintains registers for audit purposes
 * 
 * Requirements: 7.10
 */

import { createClient } from '@/lib/supabase';
import { buildCsv } from '@/lib/utils/csv';
import { toISTDateString } from '@/lib/utils/date-ist';
import { escapeOrValue } from '@/lib/utils/postgrest';

// Register entry
interface RegisterEntry {
  id: string;
  invoiceNumber: string;
  invoiceDate: Date;
  customerName: string;
  customerGstin?: string;
  totalAmount: number;
  einvoiceIrn?: string;
  einvoiceAckNo?: string;
  einvoiceAckDate?: string;
  einvoiceGeneratedAt?: Date;
  einvoiceCancelledAt?: Date;
  einvoiceStatus: 'Generated' | 'Cancelled' | 'Pending';
  ewaybillNo?: string;
  ewaybillDate?: Date;
  ewaybillValidUpto?: Date;
  ewaybillVehicleNo?: string;
  ewaybillTransporterName?: string;
  ewaybillDistance?: number;
  ewaybillCancelledAt?: Date;
  ewaybillStatus: 'Active' | 'Expired' | 'Cancelled' | 'Pending';
}

// Filter options
interface RegisterFilter {
  startDate?: Date;
  endDate?: Date;
  customerName?: string;
  customerGstin?: string;
  einvoiceStatus?: 'Generated' | 'Cancelled' | 'Pending';
  ewaybillStatus?: 'Active' | 'Expired' | 'Cancelled' | 'Pending';
  minAmount?: number;
  maxAmount?: number;
  searchTerm?: string;
}

// Export format
type ExportFormat = 'csv' | 'excel' | 'pdf';

// Export options
interface ExportOptions {
  format: ExportFormat;
  includeEInvoice: boolean;
  includeEWaybill: boolean;
  filter?: RegisterFilter;
}

/**
 * E-Invoice and E-Waybill Register Service
 */
export class EInvoiceEWaybillRegisterService {
  private supabase = createClient();

  /**
   * Get register entries with filters
   */
  async getRegisterEntries(
    filter?: RegisterFilter,
    page: number = 1,
    pageSize: number = 50
  ): Promise<{
    entries: RegisterEntry[];
    total: number;
    page: number;
    pageSize: number;
    totalPages: number;
  }> {
    try {
      let query = this.supabase
        .from('einvoice_ewaybill_register')
        .select('*', { count: 'exact' });

      // Apply filters
      if (filter) {
        if (filter.startDate) {
          query = query.gte('invoice_date', toISTDateString(filter.startDate));
        }
        if (filter.endDate) {
          query = query.lte('invoice_date', toISTDateString(filter.endDate));
        }
        if (filter.customerName) {
          query = query.ilike('customer_name', `%${filter.customerName}%`);
        }
        if (filter.customerGstin) {
          query = query.eq('customer_gstin', filter.customerGstin);
        }
        if (filter.einvoiceStatus) {
          query = query.eq('einvoice_status', filter.einvoiceStatus);
        }
        if (filter.ewaybillStatus) {
          query = query.eq('ewaybill_status', filter.ewaybillStatus);
        }
        if (filter.minAmount) {
          query = query.gte('total_amount', filter.minAmount);
        }
        if (filter.maxAmount) {
          query = query.lte('total_amount', filter.maxAmount);
        }
        if (filter.searchTerm) {
          query = query.or(
            `invoice_number.ilike.%${escapeOrValue(filter.searchTerm)}%,customer_name.ilike.%${escapeOrValue(filter.searchTerm)}%,einvoice_irn.ilike.%${escapeOrValue(filter.searchTerm)}%,ewaybill_no.ilike.%${escapeOrValue(filter.searchTerm)}%`
          );
        }
      }

      // Apply pagination
      const offset = (page - 1) * pageSize;
      query = query.range(offset, offset + pageSize - 1).order('invoice_date', { ascending: false });

      const { data, error, count } = await query;

      if (error) {
        console.error('Failed to fetch register entries:', error);
        return {
          entries: [],
          total: 0,
          page,
          pageSize,
          totalPages: 0,
        };
      }

      const entries: RegisterEntry[] = (data || []).map((entry: any) => ({
        id: entry.id,
        invoiceNumber: entry.invoice_number,
        invoiceDate: new Date(entry.invoice_date),
        customerName: entry.customer_name,
        customerGstin: entry.customer_gstin,
        totalAmount: entry.total_amount,
        einvoiceIrn: entry.einvoice_irn,
        einvoiceAckNo: entry.einvoice_ack_no,
        einvoiceAckDate: entry.einvoice_ack_date,
        einvoiceGeneratedAt: entry.einvoice_generated_at ? new Date(entry.einvoice_generated_at) : undefined,
        einvoiceCancelledAt: entry.einvoice_cancelled_at ? new Date(entry.einvoice_cancelled_at) : undefined,
        einvoiceStatus: entry.einvoice_status,
        ewaybillNo: entry.ewaybill_no,
        ewaybillDate: entry.ewaybill_date ? new Date(entry.ewaybill_date) : undefined,
        ewaybillValidUpto: entry.ewaybill_valid_upto ? new Date(entry.ewaybill_valid_upto) : undefined,
        ewaybillVehicleNo: entry.ewaybill_vehicle_no,
        ewaybillTransporterName: entry.ewaybill_transporter_name,
        ewaybillDistance: entry.ewaybill_distance,
        ewaybillCancelledAt: entry.ewaybill_cancelled_at ? new Date(entry.ewaybill_cancelled_at) : undefined,
        ewaybillStatus: entry.ewaybill_status,
      }));

      const total = count || 0;
      const totalPages = Math.ceil(total / pageSize);

      return {
        entries,
        total,
        page,
        pageSize,
        totalPages,
      };
    } catch (error) {
      console.error('Error getting register entries:', error);
      return {
        entries: [],
        total: 0,
        page,
        pageSize,
        totalPages: 0,
      };
    }
  }

  /**
   * Get single register entry by invoice ID
   */
  async getRegisterEntry(invoiceId: string): Promise<RegisterEntry | null> {
    try {
      const { data, error } = await this.supabase
        .from('einvoice_ewaybill_register')
        .select('*')
        .eq('id', invoiceId)
        .single();

      if (error || !data) {
        return null;
      }

      return {
        id: data.id,
        invoiceNumber: data.invoice_number,
        invoiceDate: new Date(data.invoice_date),
        customerName: data.customer_name,
        customerGstin: data.customer_gstin,
        totalAmount: data.total_amount,
        einvoiceIrn: data.einvoice_irn,
        einvoiceAckNo: data.einvoice_ack_no,
        einvoiceAckDate: data.einvoice_ack_date,
        einvoiceGeneratedAt: data.einvoice_generated_at ? new Date(data.einvoice_generated_at) : undefined,
        einvoiceCancelledAt: data.einvoice_cancelled_at ? new Date(data.einvoice_cancelled_at) : undefined,
        einvoiceStatus: data.einvoice_status,
        ewaybillNo: data.ewaybill_no,
        ewaybillDate: data.ewaybill_date ? new Date(data.ewaybill_date) : undefined,
        ewaybillValidUpto: data.ewaybill_valid_upto ? new Date(data.ewaybill_valid_upto) : undefined,
        ewaybillVehicleNo: data.ewaybill_vehicle_no,
        ewaybillTransporterName: data.ewaybill_transporter_name,
        ewaybillDistance: data.ewaybill_distance,
        ewaybillCancelledAt: data.ewaybill_cancelled_at ? new Date(data.ewaybill_cancelled_at) : undefined,
        ewaybillStatus: data.ewaybill_status,
      };
    } catch (error) {
      console.error('Error getting register entry:', error);
      return null;
    }
  }

  /**
   * Export register to CSV
   */
  async exportToCSV(filter?: RegisterFilter): Promise<string> {
    try {
      // Get all entries (no pagination for export)
      const { entries } = await this.getRegisterEntries(filter, 1, 10000);

      // Build CSV header
      const headers = [
        'Invoice Number',
        'Invoice Date',
        'Customer Name',
        'Customer GSTIN',
        'Total Amount',
        'E-Invoice IRN',
        'E-Invoice Ack No',
        'E-Invoice Ack Date',
        'E-Invoice Status',
        'E-Waybill No',
        'E-Waybill Date',
        'E-Waybill Valid Upto',
        'E-Waybill Vehicle No',
        'E-Waybill Transporter',
        'E-Waybill Distance',
        'E-Waybill Status',
      ];

      // Build CSV rows
      const rows = entries.map((entry) => [
        entry.invoiceNumber,
        toISTDateString(entry.invoiceDate),
        entry.customerName,
        entry.customerGstin || '',
        entry.totalAmount.toFixed(2),
        entry.einvoiceIrn || '',
        entry.einvoiceAckNo || '',
        entry.einvoiceAckDate || '',
        entry.einvoiceStatus,
        entry.ewaybillNo || '',
        entry.ewaybillDate ? toISTDateString(entry.ewaybillDate) : '',
        entry.ewaybillValidUpto ? toISTDateString(entry.ewaybillValidUpto) : '',
        entry.ewaybillVehicleNo || '',
        entry.ewaybillTransporterName || '',
        entry.ewaybillDistance?.toString() || '',
        entry.ewaybillStatus,
      ]);

      // Combine headers and rows.
      // Uses the shared CSV builder: wrapping each cell in quotes (the previous
      // behaviour) does not stop a spreadsheet treating a leading = + - @ as a
      // formula, and this register includes customer/transporter supplied text.
      return buildCsv([headers, ...rows]);
    } catch (error) {
      console.error('Error exporting to CSV:', error);
      throw error;
    }
  }

  /**
   * Get register statistics
   */
  async getStatistics(startDate?: Date, endDate?: Date): Promise<{
    totalInvoices: number;
    einvoiceGenerated: number;
    einvoicePending: number;
    einvoiceCancelled: number;
    ewaybillGenerated: number;
    ewaybillPending: number;
    ewaybillActive: number;
    ewaybillExpired: number;
    ewaybillCancelled: number;
  }> {
    try {
      // Get e-invoice statistics
      const { data: einvoiceStats, error: einvoiceError } = await this.supabase.rpc(
        'get_einvoice_statistics',
        {
          p_start_date: (startDate ? toISTDateString(startDate) : undefined),
          p_end_date: (endDate ? toISTDateString(endDate) : undefined),
        }
      );

      // Get e-waybill statistics
      const { data: ewaybillStats, error: ewaybillError } = await this.supabase.rpc(
        'get_ewaybill_statistics',
        {
          p_start_date: (startDate ? toISTDateString(startDate) : undefined),
          p_end_date: (endDate ? toISTDateString(endDate) : undefined),
        }
      );

      if (einvoiceError || ewaybillError) {
        console.error('Failed to get statistics:', einvoiceError || ewaybillError);
        return {
          totalInvoices: 0,
          einvoiceGenerated: 0,
          einvoicePending: 0,
          einvoiceCancelled: 0,
          ewaybillGenerated: 0,
          ewaybillPending: 0,
          ewaybillActive: 0,
          ewaybillExpired: 0,
          ewaybillCancelled: 0,
        };
      }

      const einvoice = einvoiceStats?.[0] || {};
      const ewaybill = ewaybillStats?.[0] || {};

      return {
        totalInvoices: Number(einvoice.total_invoices) || 0,
        einvoiceGenerated: Number(einvoice.einvoices_generated) || 0,
        einvoicePending: Number(einvoice.einvoices_pending) || 0,
        einvoiceCancelled: Number(einvoice.einvoices_cancelled) || 0,
        ewaybillGenerated: Number(ewaybill.ewaybills_generated) || 0,
        ewaybillPending: Number(ewaybill.ewaybills_pending) || 0,
        ewaybillActive: Number(ewaybill.ewaybills_active) || 0,
        ewaybillExpired: Number(ewaybill.ewaybills_expired) || 0,
        ewaybillCancelled: Number(ewaybill.ewaybills_cancelled) || 0,
      };
    } catch (error) {
      console.error('Error getting statistics:', error);
      return {
        totalInvoices: 0,
        einvoiceGenerated: 0,
        einvoicePending: 0,
        einvoiceCancelled: 0,
        ewaybillGenerated: 0,
        ewaybillPending: 0,
        ewaybillActive: 0,
        ewaybillExpired: 0,
        ewaybillCancelled: 0,
      };
    }
  }

  /**
   * Search register entries
   */
  async searchEntries(searchTerm: string, limit: number = 20): Promise<RegisterEntry[]> {
    try {
      const { data, error } = await this.supabase
        .from('einvoice_ewaybill_register')
        .select('*')
        .or(
          `invoice_number.ilike.%${escapeOrValue(searchTerm)}%,customer_name.ilike.%${escapeOrValue(searchTerm)}%,einvoice_irn.ilike.%${escapeOrValue(searchTerm)}%,ewaybill_no.ilike.%${escapeOrValue(searchTerm)}%`
        )
        .order('invoice_date', { ascending: false })
        .limit(limit);

      if (error || !data) {
        return [];
      }

      return data.map((entry: any) => ({
        id: entry.id,
        invoiceNumber: entry.invoice_number,
        invoiceDate: new Date(entry.invoice_date),
        customerName: entry.customer_name,
        customerGstin: entry.customer_gstin,
        totalAmount: entry.total_amount,
        einvoiceIrn: entry.einvoice_irn,
        einvoiceAckNo: entry.einvoice_ack_no,
        einvoiceAckDate: entry.einvoice_ack_date,
        einvoiceGeneratedAt: entry.einvoice_generated_at ? new Date(entry.einvoice_generated_at) : undefined,
        einvoiceCancelledAt: entry.einvoice_cancelled_at ? new Date(entry.einvoice_cancelled_at) : undefined,
        einvoiceStatus: entry.einvoice_status,
        ewaybillNo: entry.ewaybill_no,
        ewaybillDate: entry.ewaybill_date ? new Date(entry.ewaybill_date) : undefined,
        ewaybillValidUpto: entry.ewaybill_valid_upto ? new Date(entry.ewaybill_valid_upto) : undefined,
        ewaybillVehicleNo: entry.ewaybill_vehicle_no,
        ewaybillTransporterName: entry.ewaybill_transporter_name,
        ewaybillDistance: entry.ewaybill_distance,
        ewaybillCancelledAt: entry.ewaybill_cancelled_at ? new Date(entry.ewaybill_cancelled_at) : undefined,
        ewaybillStatus: entry.ewaybill_status,
      }));
    } catch (error) {
      console.error('Error searching entries:', error);
      return [];
    }
  }

  /**
   * Get entries by customer
   */
  async getEntriesByCustomer(customerGstin: string): Promise<RegisterEntry[]> {
    try {
      const { data, error } = await this.supabase
        .from('einvoice_ewaybill_register')
        .select('*')
        .eq('customer_gstin', customerGstin)
        .order('invoice_date', { ascending: false });

      if (error || !data) {
        return [];
      }

      return data.map((entry: any) => ({
        id: entry.id,
        invoiceNumber: entry.invoice_number,
        invoiceDate: new Date(entry.invoice_date),
        customerName: entry.customer_name,
        customerGstin: entry.customer_gstin,
        totalAmount: entry.total_amount,
        einvoiceIrn: entry.einvoice_irn,
        einvoiceAckNo: entry.einvoice_ack_no,
        einvoiceAckDate: entry.einvoice_ack_date,
        einvoiceGeneratedAt: entry.einvoice_generated_at ? new Date(entry.einvoice_generated_at) : undefined,
        einvoiceCancelledAt: entry.einvoice_cancelled_at ? new Date(entry.einvoice_cancelled_at) : undefined,
        einvoiceStatus: entry.einvoice_status,
        ewaybillNo: entry.ewaybill_no,
        ewaybillDate: entry.ewaybill_date ? new Date(entry.ewaybill_date) : undefined,
        ewaybillValidUpto: entry.ewaybill_valid_upto ? new Date(entry.ewaybill_valid_upto) : undefined,
        ewaybillVehicleNo: entry.ewaybill_vehicle_no,
        ewaybillTransporterName: entry.ewaybill_transporter_name,
        ewaybillDistance: entry.ewaybill_distance,
        ewaybillCancelledAt: entry.ewaybill_cancelled_at ? new Date(entry.ewaybill_cancelled_at) : undefined,
        ewaybillStatus: entry.ewaybill_status,
      }));
    } catch (error) {
      console.error('Error getting entries by customer:', error);
      return [];
    }
  }

  /**
   * Get entries by date range
   */
  async getEntriesByDateRange(startDate: Date, endDate: Date): Promise<RegisterEntry[]> {
    try {
      const { data, error } = await this.supabase
        .from('einvoice_ewaybill_register')
        .select('*')
        .gte('invoice_date', toISTDateString(startDate))
        .lte('invoice_date', toISTDateString(endDate))
        .order('invoice_date', { ascending: false });

      if (error || !data) {
        return [];
      }

      return data.map((entry: any) => ({
        id: entry.id,
        invoiceNumber: entry.invoice_number,
        invoiceDate: new Date(entry.invoice_date),
        customerName: entry.customer_name,
        customerGstin: entry.customer_gstin,
        totalAmount: entry.total_amount,
        einvoiceIrn: entry.einvoice_irn,
        einvoiceAckNo: entry.einvoice_ack_no,
        einvoiceAckDate: entry.einvoice_ack_date,
        einvoiceGeneratedAt: entry.einvoice_generated_at ? new Date(entry.einvoice_generated_at) : undefined,
        einvoiceCancelledAt: entry.einvoice_cancelled_at ? new Date(entry.einvoice_cancelled_at) : undefined,
        einvoiceStatus: entry.einvoice_status,
        ewaybillNo: entry.ewaybill_no,
        ewaybillDate: entry.ewaybill_date ? new Date(entry.ewaybill_date) : undefined,
        ewaybillValidUpto: entry.ewaybill_valid_upto ? new Date(entry.ewaybill_valid_upto) : undefined,
        ewaybillVehicleNo: entry.ewaybill_vehicle_no,
        ewaybillTransporterName: entry.ewaybill_transporter_name,
        ewaybillDistance: entry.ewaybill_distance,
        ewaybillCancelledAt: entry.ewaybill_cancelled_at ? new Date(entry.ewaybill_cancelled_at) : undefined,
        ewaybillStatus: entry.ewaybill_status,
      }));
    } catch (error) {
      console.error('Error getting entries by date range:', error);
      return [];
    }
  }
}

// Export singleton instance
let registerInstance: EInvoiceEWaybillRegisterService | null = null;

export function getEInvoiceEWaybillRegister(): EInvoiceEWaybillRegisterService {
  if (!registerInstance) {
    registerInstance = new EInvoiceEWaybillRegisterService();
  }
  return registerInstance;
}

// Export types
export type { RegisterEntry, RegisterFilter, ExportFormat, ExportOptions };
