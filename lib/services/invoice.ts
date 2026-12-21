/**
 * Invoice Service
 * 
 * Comprehensive invoice management including creation, PDF generation,
 * email sending, credit notes, and payment tracking.
 * 
 * Requirements: 5.7, 8.1, 8.2
 */

import { createClient as createSessionClient } from '@/lib/supabase';
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs';
import { ApiError, ErrorCode } from '@/lib/utils/errors';
import type { Database } from '@/types/database';
import { callErpCommand, newRequestId } from './erp-rpc';

/**
 * Module-level client for READS.
 *
 * Constructed from the anon key with no session, so `auth.uid()` is NULL in anything it
 * issues. That is why it must never be used for the transactional commands:
 * `erp_assert_seller_owner` raises 28000 without a session, and every `erp_*` function is
 * REVOKEd from the anon role. Writes go through `resolveClient()` instead.
 */
const supabase = createSessionClient();

/**
 * A Supabase client that actually carries the caller's identity.
 *
 * In the browser this is the session-aware client from `@/lib/supabase`. On the server
 * there is no ambient session, so the caller must pass its own route-handler client —
 * failing loudly here beats a confusing 28000 from deep inside plpgsql.
 */
function resolveClient(client?: any): any {
  if (client) return client;

  if (typeof window === 'undefined') {
    throw new ApiError(
      ErrorCode.AUTHENTICATION_ERROR,
      'A session-aware Supabase client must be passed when calling invoiceService from ' +
        'the server. Create one with createRouteHandlerClient({ cookies }) and pass it in.'
    );
  }

  // createClientComponentClient is imported directly rather than through
  // `@/lib/supabase`, whose module scope runs an IIFE to build a shared instance. Calling
  // it here keeps construction lazy and side-effect free for server importers.
  return createClientComponentClient<Database>();
}

type DBInvoice = Database['public']['Tables']['invoices']['Row'];
type DBInvoiceItem = Database['public']['Tables']['invoice_items']['Row'];

export interface Invoice extends Omit<DBInvoice, 'items'> {
  items?: InvoiceItem[];
  customer_name?: string;
  supplier_name?: string;
}

export interface InvoiceItem extends DBInvoiceItem {
  product_name?: string;
}

export interface InvoiceItemInput {
  product_id?: string;
  description?: string;
  quantity: number;
  unit_price: number;
  tax_rate?: number;
  tax_amount?: number;
  total_amount?: number;
}

export interface InvoiceCreateRequest {
  company_id: string;
  invoice_type: 'sales' | 'purchase';
  customer_id?: string;
  supplier_id?: string;
  sales_order_id?: string;
  purchase_order_id?: string;
  invoice_date: string;
  due_date?: string;
  items: InvoiceItemInput[];
  notes?: string;
  payment_terms?: string;
  created_by: string;
  /**
   * Idempotency key for THIS submission. A UI should generate one per form
   * submission attempt (see newRequestId) and reuse it when the user retries the
   * same unsaved form, so a retry after a network error cannot create a second
   * invoice. When absent a fresh UUID is used (no deduplication across calls).
   */
  request_id?: string;
}

/**
 * Credit-note line, per the erp_create_credit_note contract: the line being
 * credited and how much of it. Price, tax and discount come from the ORIGINAL
 * invoice line on the server; quantity is capped at invoiced minus already
 * credited. `product_id` may be given instead of `invoice_item_id` only when that
 * product appears on exactly one line of the invoice.
 */
export interface CreditNoteLineInput {
  invoice_item_id?: string;
  product_id?: string;
  quantity: number;
}

export interface CreditNoteRequest {
  invoice_id: string;
  credit_date: string;
  reason: string;
  items: CreditNoteLineInput[];
  created_by: string;
  /** Restock returned goods (default true). Pass false for damaged goods. */
  restock?: boolean;
  warehouse_id?: string;
  /** Idempotency key for this credit-note submission (see InvoiceCreateRequest). */
  request_id?: string;
}

export interface InvoiceFilters {
  invoice_type?: 'sales' | 'purchase';
  status?: string;
  customer_id?: string;
  supplier_id?: string;
  from_date?: string;
  to_date?: string;
  overdue?: boolean;
}

export interface InvoicePDFData {
  invoice: Invoice;
  company: {
    name: string;
    address?: string;
    phone?: string;
    email?: string;
    gst_number?: string;
    logo_url?: string;
  };
  party: {
    name: string;
    address?: string;
    phone?: string;
    email?: string;
    gst_number?: string;
  };
}

export class InvoiceService {
  /**
   * Get all invoices with filters
   * Requirement 8.1, 8.2: View invoices
   */
  async getInvoices(companyId: string, filters?: InvoiceFilters): Promise<Invoice[]> {
    try {
      let query = supabase
        .from('invoices')
        .select(`
          *,
          items:invoice_items(*)
        `)
        .eq('company_id', companyId)
        .order('invoice_date', { ascending: false });

      if (filters?.invoice_type) {
        query = query.eq('invoice_type', filters.invoice_type);
      }

      if (filters?.status) {
        query = query.eq('status', filters.status);
      }

      if (filters?.customer_id) {
        query = query.eq('customer_id', filters.customer_id);
      }

      if (filters?.supplier_id) {
        query = query.eq('supplier_id', filters.supplier_id);
      }

      if (filters?.from_date) {
        query = query.gte('invoice_date', filters.from_date);
      }

      if (filters?.to_date) {
        query = query.lte('invoice_date', filters.to_date);
      }

      if (filters?.overdue) {
        const today = new Date().toISOString().split('T')[0];
        query = query.lt('due_date', today).neq('status', 'paid').neq('status', 'cancelled');
      }

      const { data, error } = await query;
      if (error) throw error;

      return data as Invoice[];
    } catch (error) {
      console.error('Error fetching invoices:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch invoices', { error });
    }
  }

  /**
   * Get invoice by ID.
   *
   * @param client Session-aware client. Without one this falls back to the module-level
   *   anon client, which CANNOT see invoices: the table's RLS policy is
   *   `FOR ALL TO authenticated USING (seller_id = auth.uid())` and there is no anon
   *   policy, so anon reads return zero rows rather than an error. Callers that have a
   *   session must pass it.
   */
  async getInvoiceById(id: string, client?: any): Promise<Invoice | null> {
    try {
      const db = client ?? supabase;
      const { data, error } = await db
        .from('invoices')
        .select(`
          *,
          items:invoice_items(*)
        `)
        .eq('id', id)
        .single();

      if (error) {
        if (error.code === 'PGRST116') return null;
        throw error;
      }

      return data as Invoice;
    } catch (error) {
      console.error('Error fetching invoice:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to fetch invoice', { error });
    }
  }


  // createInvoiceFromSalesOrder() was removed.
  //
  // It had no callers, and it read from `sales_orders` / `sales_order_items` — the
  // company-scoped design that migration 20260901000000 abandoned, dropping
  // erp_confirm_sales_order, erp_cancel_sales_order and erp_ship_sales_order at lines
  // 795-799. The seller-scoped ERP drives fulfilment from the shared `orders` table via
  // erp_order_lines() instead.
  //
  // It also carried the same three fatal inserts as the old createInvoice: company_id
  // (no such column), sales_order_id (the real column is source_order_id) and
  // balance_amount (GENERATED ALWAYS). So it could not have succeeded either.
  //
  // To bill an existing order, call createInvoice() with source_order_id set; the
  // command then skips the stock movement because erp_ship_order already made it.

  /**
   * Create an invoice.
   *
   * Delegates entirely to `erp_create_invoice`, which writes the header, the lines, the
   * stock movement and any payment in ONE transaction.
   *
   * WHAT THIS REPLACED, AND WHY IT COULD NEVER HAVE WORKED
   *
   * The previous implementation inserted `company_id`, `sales_order_id` and
   * `balance_amount` into `invoices`. Against the deployed schema:
   *   - there is no `company_id` column; the table is keyed on `seller_id`
   *   - the order link column is `source_order_id`, not `sales_order_id`
   *   - `balance_amount` is GENERATED ALWAYS, so any write to it is rejected
   * So every call failed with 42703 or 428C9. It also numbered invoices with a
   * `count(*)` read-then-write, which races between two concurrent bills, and fell back
   * to `INV${Date.now()}` on error — producing a number outside any GST series.
   *
   * Numbering now comes from `erp_next_document_number`, an atomic upsert on
   * `erp_document_sequences`. Tax is computed in the command from the product or line
   * rate with a real CGST/SGST vs IGST split derived from place of supply, rather than
   * being summed from caller-supplied `tax_amount` values with no split at all.
   *
   * `company_id` on the request is treated as the SELLER id. That is what it already
   * holds everywhere in this app: `profiles` has no `company_id` column, so every caller
   * resolves it as `profile?.company_id || user.id`, which is always `user.id`. The field
   * name is kept because four call sites pass it.
   *
   * @param client Session-aware Supabase client. Required on the server, where there is
   *   no browser session to fall back on. `erp_assert_seller_owner` reads `auth.uid()`,
   *   so a client without a session raises 28000 and the anon role cannot execute the
   *   command at all.
   */
  async createInvoice(request: InvoiceCreateRequest, client?: any): Promise<Invoice> {
    const db = resolveClient(client);

    const lines = request.items.map((item) => ({
      // Null for a service or ad-hoc charge line. Those carry their own description and
      // tax_rate and move no stock.
      product_id: item.product_id ?? null,
      quantity: item.quantity,
      unit_price: item.unit_price,
      description: item.description ?? null,
      tax_rate: item.tax_rate ?? null,
    }));

    const { available, data } = await callErpCommand<any>(db, 'erp_create_invoice', {
      p_seller_id: request.company_id,
      p_lines: lines,
      p_customer_id: request.customer_id ?? null,
      p_supplier_id: request.supplier_id ?? null,
      p_invoice_type: request.invoice_type,
      p_invoice_date: request.invoice_date,
      p_due_date: request.due_date ?? this.calculateDueDate(request.invoice_date, 30),
      p_payment_terms: request.payment_terms ?? null,
      p_notes: request.notes ?? null,
      p_created_by: request.created_by ?? null,
      // Idempotency key, so a retried request cannot produce a second invoice. It must
      // be unique per user intent: a constant here made every invoice after a seller's
      // first silently return that first invoice.
      p_request_id: request.request_id || newRequestId('create_invoice'),
    });

    // No silent fallback. The previous multi-statement path is gone precisely because it
    // could not succeed, so re-running it would only turn a clear error into a confusing
    // one.
    if (!available) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'erp_create_invoice is not installed. Apply the invoicing migrations ' +
          '(supabase/migrations/20260916000000 through 20260916000005).'
      );
    }

    // Read back the stored row so callers keep receiving a full Invoice, including the
    // server-computed totals and the generated balance_amount.
    //
    // MUST use `db`, not the module-level anon client. `invoices` RLS grants SELECT only
    // to `authenticated`, so an anon read returns zero rows — which would make this throw
    // AFTER the invoice was successfully written. The caller would then retry with a fresh
    // request_id and create a duplicate.
    const invoice = await this.getInvoiceById(data.invoice_id, db);

    if (!invoice) {
      // The command succeeded, so report the invoice rather than failing outright — a
      // read-back problem must not look like a creation failure and provoke a retry.
      console.error(
        `[invoice] ${data.invoice_number} was created but could not be read back. ` +
          'Check that the client passed to createInvoice carries a session.'
      );

      return {
        id: data.invoice_id,
        invoice_number: data.invoice_number,
        seller_id: request.company_id,
        invoice_type: request.invoice_type,
        customer_id: request.customer_id ?? null,
        invoice_date: request.invoice_date,
        taxable_amount: Number(data.taxable_amount ?? 0),
        cgst_amount: Number(data.cgst_amount ?? 0),
        sgst_amount: Number(data.sgst_amount ?? 0),
        igst_amount: Number(data.igst_amount ?? 0),
        total_amount: Number(data.total_amount ?? 0),
        status: data.status,
        items: [],
      } as unknown as Invoice;
    }

    return invoice;
  }

  /**
   * Update invoice
   */
  async updateInvoice(
    id: string,
    updates: Partial<Invoice>,
    userId: string,
    client?: any
  ): Promise<Invoice> {
    try {
      // Session-aware: the module-level anon client matches zero rows under RLS, so the
      // update "succeeded" without changing anything.
      const db = resolveClient(client);
      // Check if invoice can be updated
      const existing = await this.getInvoiceById(id, db);
      if (!existing) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Invoice not found');
      }

      if (existing.status === 'paid' || existing.status === 'cancelled') {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Cannot update paid or cancelled invoice'
        );
      }

      const { data, error } = await db
        .from('invoices')
        .update({
          ...updates,
          updated_at: new Date().toISOString(),
        })
        .eq('id', id)
        .select()
        .single();

      if (error) throw error;

      return data as Invoice;
    } catch (error) {
      console.error('Error updating invoice:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to update invoice', { error });
    }
  }

  /**
   * Send invoice via email
   * Requirement 5.7: Email invoice to customer
   */
  async sendInvoice(id: string, userId: string, client?: any): Promise<void> {
    try {
      const db = resolveClient(client);
      const invoice = await this.getInvoiceById(id, db);
      if (!invoice) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Invoice not found');
      }

      // Update status to sent
      const { error } = await db
        .from('invoices')
        .update({
          status: 'sent',
          updated_at: new Date().toISOString(),
        })
        .eq('id', id);
      if (error) throw error;

      // TODO: Implement actual email sending
      // This would integrate with an email service like SendGrid, AWS SES, etc.
      // For now, we just update the status
      console.log(`Invoice ${invoice.invoice_number} marked as sent`);
    } catch (error) {
      console.error('Error sending invoice:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to send invoice', { error });
    }
  }

  /**
   * Generate invoice PDF
   * Requirement 5.7: Generate PDF with company branding
   */
  async generateInvoicePDF(id: string): Promise<InvoicePDFData> {
    try {
      const invoice = await this.getInvoiceById(id);
      if (!invoice) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Invoice not found');
      }

      // Get company details
      const { data: company, error: companyError } = await supabase
        .from('companies')
        .select('name, address, phone, email, gst_number, logo_url')
        .eq('id', invoice.company_id)
        .single();

      if (companyError) throw companyError;

      // Get party details (customer or supplier)
      let party: any = {};
      if (invoice.customer_id) {
        const { data: customer } = await supabase
          .from('customers')
          .select('name, address, phone, email, gst_number')
          .eq('id', invoice.customer_id)
          .single();
        party = customer || {};
      } else if (invoice.supplier_id) {
        const { data: supplier } = await supabase
          .from('suppliers')
          .select('name, address, phone, email, gst_number')
          .eq('id', invoice.supplier_id)
          .single();
        party = supplier || {};
      }

      return {
        invoice,
        company: company || { name: '', address: '', phone: '', email: '', gst_number: '' },
        party,
      };
    } catch (error) {
      console.error('Error generating invoice PDF data:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to generate PDF data', { error });
    }
  }

  /**
   * Create credit note
   * Requirement 5.7: Create credit notes for returns/adjustments
   */
  /**
   * Create a credit note against an invoice.
   *
   * Delegates to erp_create_credit_note, which numbers it atomically (CN series via
   * erp_next_document_number), stores it as a negative-amount invoice carrying the SAME
   * GST split as the original, and optionally restocks returned goods — all in one
   * transaction.
   *
   * WHAT THIS REPLACED
   *
   * The old body inserted company_id (no such column) and balance_amount (GENERATED), so
   * it always failed; numbered via a racy count(*) that filtered on the missing company_id
   * (always 0, so every note tried to be number 1); and zeroed all tax, understating the
   * GSTR-1 credit-note table.
   *
   * Each line names the original line (`invoice_item_id`, or `product_id` when that
   * product is on exactly one line) and a POSITIVE quantity. Price, tax and discount
   * are taken from the original line by the command; the client no longer sends them.
   *
   * @param client Session-aware client, required on the server (see createInvoice).
   */
  async createCreditNote(request: CreditNoteRequest, client?: any): Promise<Invoice> {
    const db = resolveClient(client);

    const original = await this.getInvoiceById(request.invoice_id, db);
    if (!original) {
      throw new ApiError(ErrorCode.NOT_FOUND, 'Original invoice not found');
    }

    const { available, data } = await callErpCommand<any>(db, 'erp_create_credit_note', {
      p_seller_id: (original as any).seller_id,
      p_invoice_id: request.invoice_id,
      p_lines: request.items.map((item) => {
        if (!item.invoice_item_id && !item.product_id) {
          throw new ApiError(
            ErrorCode.VALIDATION_ERROR,
            'Each credit-note line needs invoice_item_id (or product_id)'
          );
        }
        if (!(Number(item.quantity) > 0)) {
          throw new ApiError(ErrorCode.VALIDATION_ERROR, 'Credit quantity must be greater than 0');
        }
        return item.invoice_item_id
          ? { invoice_item_id: item.invoice_item_id, quantity: Number(item.quantity) }
          : { product_id: item.product_id, quantity: Number(item.quantity) };
      }),
      p_reason: request.reason ?? null,
      p_credit_date: request.credit_date ?? null,
      // Default to restocking; a caller crediting damaged goods passes restock: false.
      p_restock: request.restock ?? true,
      p_warehouse_id: request.warehouse_id ?? null,
      p_created_by: request.created_by ?? null,
      p_request_id: request.request_id || newRequestId('create_credit_note'),
    });

    if (!available) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'erp_create_credit_note is not installed. Apply migration 20260916000011.'
      );
    }

    const creditNote = await this.getInvoiceById(data.credit_note_id, db);
    if (!creditNote) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        `Credit note ${data.credit_note_number} was created but could not be read back`
      );
    }

    return creditNote;
  }

  /**
   * Record payment against invoice
   * Requirement 8.1, 8.2: Track invoice payments
   */
  async recordPayment(
    invoiceId: string,
    amount: number,
    paymentDate: string,
    paymentMethod: string,
    referenceNumber?: string,
    userId?: string,
    /**
     * Idempotency key. Passing the same value twice records the payment once, so a
     * client retry or double submit cannot double-charge the customer. Generate it
     * once per user submission. When omitted a fresh UUID is used: deriving it from
     * invoice/date/amount would collapse two genuine equal payments into one.
     */
    requestId?: string,
    /** Session-aware client; required on the server (see createInvoice). */
    client?: any
  ): Promise<void> {
    try {
      // erp_record_payment is REVOKEd from anon, and anon reads of invoices return zero
      // rows, so this must run with the caller's session.
      const db = resolveClient(client);
      const invoice = await this.getInvoiceById(invoiceId, db);
      if (!invoice) {
        throw new ApiError(ErrorCode.NOT_FOUND, 'Invoice not found');
      }

      // Preferred path: one transaction that locks the invoice, inserts the payment
      // and derives paid_amount from the payment rows. The previous implementation
      // updated the invoice first, inserted the payment second, and ignored BOTH
      // errors - so an invoice could be marked paid with no payment recorded.
      const rpc = await callErpCommand(db, 'erp_record_payment', {
        p_seller_id: (invoice as any).seller_id ?? invoice.company_id,
        p_invoice_id: invoiceId,
        p_amount: amount,
        p_payment_method: paymentMethod,
        p_payment_date: paymentDate,
        p_reference_number: referenceNumber ?? null,
        p_notes: null,
        p_created_by: userId ?? null,
        p_request_id: requestId || newRequestId('payment'),
      });

      if (rpc.available) return;

      // Fallback when the transactional migration is not applied.
      if (amount > invoice.balance_amount) {
        throw new ApiError(
          ErrorCode.VALIDATION_ERROR,
          'Payment amount exceeds invoice balance'
        );
      }

      const newPaidAmount = invoice.paid_amount + amount;
      const newBalance = (invoice.total_amount || 0) - newPaidAmount;
      const newStatus = newBalance <= 0.01 ? 'paid' : 'partial';

      // Insert the payment FIRST so a failure cannot leave an invoice marked paid
      // with no corresponding payment row.
      const { error: paymentError } = await db
        .from('payments')
        .insert({
          company_id: invoice.company_id,
          invoice_id: invoiceId,
          customer_id: invoice.customer_id,
          supplier_id: invoice.supplier_id,
          payment_date: paymentDate,
          amount,
          payment_method: paymentMethod,
          reference_number: referenceNumber,
          created_by: userId,
        });

      if (paymentError) {
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Failed to record payment',
          { originalError: paymentError }
        );
      }

      const { error: invoiceError } = await db
        .from('invoices')
        .update({
          paid_amount: newPaidAmount,
          balance_amount: newBalance,
          status: newStatus,
          updated_at: new Date().toISOString(),
        })
        .eq('id', invoiceId);

      if (invoiceError) {
        // The payment is recorded but the invoice total is now stale. Surface this
        // instead of reporting success: it needs reconciliation.
        throw new ApiError(
          ErrorCode.DATABASE_ERROR,
          'Payment was recorded but the invoice balance could not be updated; please reconcile this invoice',
          { originalError: invoiceError, invoiceId }
        );
      }
    } catch (error) {
      if (error instanceof ApiError) throw error;
      console.error('Error recording payment:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to record payment', { error });
    }
  }

  /**
   * Cancel an invoice through erp_cancel_invoice, which refuses an invoice with payments
   * or credit notes (23514), reverses the stock it moved and sets status 'cancelled' in one
   * transaction. A direct status update is rejected by the invoices write trigger, and the
   * old anon-client update matched zero rows under RLS while reporting success.
   */
  async cancelInvoice(
    id: string,
    reason: string,
    userId: string,
    client?: any,
    /** Idempotency key for this cancellation; a fresh one when omitted. */
    requestId?: string
  ): Promise<void> {
    const db = resolveClient(client);
    const invoice = await this.getInvoiceById(id, db);
    if (!invoice) {
      throw new ApiError(ErrorCode.NOT_FOUND, 'Invoice not found');
    }

    const { available } = await callErpCommand(db, 'erp_cancel_invoice', {
      p_seller_id: (invoice as any).seller_id ?? invoice.company_id,
      p_invoice_id: id,
      p_reason: reason ?? null,
      p_created_by: userId ?? null,
      p_request_id: requestId || newRequestId('cancel_invoice'),
    });

    if (!available) {
      throw new ApiError(
        ErrorCode.DATABASE_ERROR,
        'erp_cancel_invoice is not installed. Apply the 20261031000000+ migrations.'
      );
    }
  }

  /**
   * Get invoice statistics
   */
  async getInvoiceStats(companyId: string, invoiceType: 'sales' | 'purchase'): Promise<{
    total_invoices: number;
    total_amount: number;
    paid_amount: number;
    outstanding_amount: number;
    overdue_amount: number;
  }> {
    try {
      const { data: invoices, error } = await supabase
        .from('invoices')
        .select('total_amount, paid_amount, balance_amount, due_date, status')
        .eq('company_id', companyId)
        .eq('invoice_type', invoiceType)
        .neq('status', 'cancelled');

      if (error) throw error;

      const today = new Date().toISOString().split('T')[0];
      const stats = {
        total_invoices: invoices?.length || 0,
        total_amount: 0,
        paid_amount: 0,
        outstanding_amount: 0,
        overdue_amount: 0,
      };

      invoices?.forEach((inv: any) => {
        const totalAmount = inv.total_amount || 0;
        const paidAmount = inv.paid_amount || 0;
        const balanceAmount = inv.balance_amount || 0;
        
        stats.total_amount += totalAmount;
        stats.paid_amount += paidAmount;
        stats.outstanding_amount += balanceAmount;

        if (inv.due_date && inv.due_date < today && inv.status !== 'paid') {
          stats.overdue_amount += balanceAmount;
        }
      });

      return stats;
    } catch (error) {
      console.error('Error getting invoice stats:', error);
      throw new ApiError(ErrorCode.DATABASE_ERROR, 'Failed to get invoice stats', { error });
    }
  }

  // generateInvoiceNumber() was removed.
  //
  // It read `count(*) WHERE company_id = ...` and then wrote the next value — a
  // read-then-write with no lock, so two concurrent bills produce the same number, and
  // the unique constraint invoices_seller_number_unique then fails the second one. It also
  // filtered on `company_id`, a column `invoices` does not have, so the count was always
  // 0 and every invoice tried to be number 1. On error it fell back to `INV${Date.now()}`,
  // a number belonging to no GST series at all.
  //
  // Numbering is now erp_next_document_number: an atomic INSERT ... ON CONFLICT DO UPDATE
  // on erp_document_sequences, keyed (seller_id, doc_type, period), with a per-device
  // doc_type so offline counters cannot collide.

  // generateCreditNoteNumber() was removed: erp_create_credit_note now allocates the CN
  // number atomically via erp_next_document_number, the same way invoices are numbered.

  /**
   * Calculate due date
   */
  private calculateDueDate(invoiceDate: string, daysToAdd: number): string {
    const date = new Date(invoiceDate);
    date.setDate(date.getDate() + daysToAdd);
    return date.toISOString().split('T')[0];
  }
}

// Export singleton instance
export const invoiceService = new InvoiceService();
