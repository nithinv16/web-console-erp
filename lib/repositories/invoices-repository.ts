/**
 * Invoices repository — the ONE way an invoice is created.
 *
 * Everything goes through `erp_create_invoice` (supabase/migrations/
 * 20260916000002_erp_create_invoice.sql), which writes the header, the lines, the stock
 * movement and the payment in a single transaction and dedupes replays through
 * `erp_operation_log`.
 *
 * WHY THIS REPLACES FOUR CODE PATHS
 *
 * The app had four independent invoice-creation paths and none of them worked against
 * the deployed schema:
 *
 *   app/erp/accounting/invoices/new/page.tsx:404  inserts company_id — no such column
 *   app/api/erp/invoices/route.ts:172             inserts company_id — no such column
 *   lib/services/invoice.ts:291                   company_id, sales_order_id (real name
 *                                                 is source_order_id), and
 *                                                 balance_amount which is GENERATED
 *   lib/services/pos-interface.ts:194             omits invoice_number (NOT NULL, no
 *                                                 default), inserts payment_method /
 *                                                 payment_status which do not exist,
 *                                                 uses invoice_type 'B2C' and status
 *                                                 'PAID' against CHECKs allowing
 *                                                 neither, then writes to
 *                                                 invoice_line_items and inventory —
 *                                                 neither relation exists
 *
 * None was transactional either: each wrote the header, then the lines, then sometimes
 * stock, as separate statements, so a failure between them left an orphaned invoice or
 * stock that moved without a bill.
 *
 * OFFLINE
 *
 * Online, the server allocates the invoice number atomically via
 * erp_next_document_number.
 *
 * Offline, the device allocates its own from a local per-device counter and passes it
 * in. Cross-device collisions are impossible because each device gets its own GST series
 * (`<DEVICE>/<FY>/<NNNNN>`, e.g. `AB12/2627/00042`, backed by doc_type `invoice:<device>`
 * — see ./invoice-numbering.ts), and on sync erp_reserve_document_number advances the
 * server counter with GREATEST so a number already on a printed bill can never be
 * reissued.
 *
 * Mirrors the shape of lib/repositories/products-repository.ts: optimistic local write,
 * enqueue only when the request never left the device, and let
 * components/common/GlobalSyncStatus.tsx drain the queue on reconnect.
 */

import { createClient } from '@/lib/supabase';
import { offlineStorage, STORES } from '@/lib/services/offline-storage';
import { requestBackgroundSync } from '@/lib/services/background-sync';
import { localDate } from '@/lib/services/print-document';
import { getCachedProducts } from './products-repository';
import {
  ComputedInvoiceLine,
  InvoiceLineInput,
  computeInvoiceTotals,
  isInterstateSupply,
  stateCodeFromGstin,
} from '@/lib/services/invoice-totals';
import {
  deviceSeriesKey,
  financialYearLabel,
  formatDeviceInvoiceNumber,
  getDeviceId,
} from './invoice-numbering';

/** Label for queue grouping and pending badges. Not a table name for `rpc` actions. */
const ENTITY = 'invoices';
const RPC = 'erp_create_invoice';

// New key family for the per-FY GST series; the old daily counters
// (`dukaaon-invoice-seq:<seller>:<device>:<YYYYMMDD>`) are deliberately not read.
const SEQUENCE_KEY_PREFIX = 'dukaaon-invoice-gst-seq';

/** Marks a locally cached invoice that has not reached the server yet. */
export const PENDING_FLAG = '__pendingSync';

export interface CreateInvoiceInput {
  seller_id: string;
  lines: InvoiceLineInput[];
  customer_id?: string | null;
  supplier_id?: string | null;
  invoice_type?: 'sales' | 'purchase';
  supply_segment?: 'b2b' | 'b2c' | 'export' | 'sez' | null;
  /** Override only. Omit and the server derives it from GSTIN state vs place of supply. */
  is_interstate?: boolean | null;
  place_of_supply?: string | null;
  invoice_date?: string | null;
  due_date?: string | null;
  payment_terms?: string | null;
  notes?: string | null;
  warehouse_id?: string | null;
  source_order_id?: string | null;
  /** Omit to let the server decide: true unless source_order_id is set. */
  apply_stock_movement?: boolean | null;
  amount_paid?: number | null;
  payment_method?: string | null;
  created_by?: string | null;
  /**
   * Used ONLY for the offline optimistic copy and for print preview. The server
   * recomputes every figure and ignores these.
   */
  seller_gstin?: string | null;
  customer_state_code?: string | null;
  customer_gstin?: string | null;
  /**
   * Idempotency key for this submission. Generate one per form submission attempt
   * (lib/services/erp-rpc.ts newRequestId) and pass the SAME value when the user retries
   * the same unsaved form after an error, so a retry whose first attempt actually
   * committed returns that invoice instead of creating a second one. Omitted: a fresh
   * UUID per call.
   */
  request_id?: string | null;
}

export interface CachedInvoice {
  id: string;
  seller_id: string;
  invoice_number: string;
  invoice_type: string;
  customer_id?: string | null;
  supply_segment?: string | null;
  place_of_supply?: string | null;
  is_interstate: boolean;
  invoice_date: string;
  subtotal: number;
  discount_amount: number;
  taxable_amount: number;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  tax_amount: number;
  round_off: number;
  total_amount: number;
  paid_amount: number;
  status: string;
  device_id?: string | null;
  created_offline_at?: string | null;
  created_at: string;
  lines: ComputedInvoiceLine[];
  [PENDING_FLAG]?: boolean;
}

export interface CreateInvoiceResult {
  invoice: CachedInvoice;
  /** True when the invoice was queued locally instead of reaching the server. */
  queued: boolean;
  /** Shortfalls the server auto-covered on replay. Empty until synced. */
  stockAdjustments: any[];
}

/**
 * A rejection from Postgres, preserving the fields callers branch on.
 *
 * Supabase returns errors as plain objects rather than throwing, so flattening to
 * `new Error(message)` would lose the ERRCODE that distinguishes "insufficient stock"
 * (23514) from "seller has no GSTIN" (42501).
 */
export class InvoiceCommandError extends Error {
  code?: string;
  details?: string;
  hint?: string;

  constructor(error: any) {
    // Batch errors (LOT_UNSALEABLE, LOT_SHORT, ...) read as plain sentences without the code.
    super(String(error?.message || 'Invoice command failed').replace(/^LOT_[A-Z_]+:\s*/, ''));
    this.name = 'InvoiceCommandError';
    this.code = error?.code;
    this.details = error?.details;
    this.hint = error?.hint;
  }
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

function assumeOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/**
 * Distinguish "the request never made it out" from "the database rejected it".
 *
 * Only the former may be queued. A command Postgres refused — a constraint violation,
 * a missing GSTIN, an RLS denial — fails identically on every retry, so queueing it
 * would spin forever and hide the real error from the user.
 */
function isOfflineLikeFailure(error: unknown): boolean {
  if (assumeOffline()) return true;
  if (error instanceof InvoiceCommandError && error.code) return false;
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /failed to fetch|network|load failed|timeout|offline|err_internet|connection/i.test(
    message
  );
}

/* ------------------------------------------------------------------ *
 * Device identity and offline numbering
 * ------------------------------------------------------------------ */

export { getDeviceId };

/**
 * Allocate the next offline invoice number for this device: `<DEVICE>/<FY>/<NNNNN>`.
 *
 * One consecutive series per seller, per device, per financial year of the INVOICE DATE
 * (CGST Rule 46(b)), the shape erp_create_invoice validates. On sync the server reserves
 * the counter under doc_type `invoice:<device>`, period `FY<fy>`, with GREATEST, so a
 * number already on a printed bill can never be reissued. Counters of the old daily
 * `INV-<device>-<YYYYMMDD>-<NNNN>` scheme live under different keys and are ignored.
 *
 * localStorage rather than IndexedDB because the read-increment-write must be
 * synchronous: two rapid bills must not race on an await and draw the same number.
 */
async function allocateLocalInvoiceNumber(sellerId: string, dateIso: string): Promise<string> {
  const device = getDeviceId();
  const fy = financialYearLabel(dateIso);
  const key = deviceSeriesKey(SEQUENCE_KEY_PREFIX, sellerId, device, fy);

  // Synchronous read-increment-write: no await between the read and the write, so two
  // bills in the same tab cannot draw the same number.
  const bump = (): number => {
    const previous =
      typeof window === 'undefined' ? 0 : parseInt(window.localStorage.getItem(key) || '0', 10) || 0;
    const next = previous + 1;
    if (typeof window !== 'undefined') {
      window.localStorage.setItem(key, String(next));
    }
    return next;
  };

  // Two TABS share localStorage but not a JS thread, so they can interleave the read and
  // the write and both issue the same number. The Web Locks API serialises the critical
  // section across every tab of this origin. Where unsupported, fall back to the
  // single-tab-safe behaviour above.
  let next: number;
  const locks: any = typeof navigator !== 'undefined' ? (navigator as any).locks : undefined;
  if (locks && typeof locks.request === 'function') {
    try {
      next = await locks.request(`${SEQUENCE_KEY_PREFIX}:${sellerId}:${device}`, { mode: 'exclusive' }, () => bump());
    } catch (error) {
      console.warn('[invoices] Web Locks unavailable, allocating without a cross-tab lock:', error);
      next = bump();
    }
  } else {
    next = bump();
  }

  return formatDeviceInvoiceNumber(device, fy, next);
}

/* ------------------------------------------------------------------ *
 * Writes
 * ------------------------------------------------------------------ */

function buildArgs(input: CreateInvoiceInput, requestId: string): Record<string, any> {
  return {
    p_seller_id: input.seller_id,
    p_lines: input.lines.map((line) => ({
      product_id: line.product_id,
      quantity: line.quantity,
      unit_price: line.unit_price,
      description: line.description ?? null,
      discount_percentage: line.discount_percentage ?? 0,
      tax_rate: line.tax_rate ?? null,
      hsn_code: line.hsn_code ?? null,
      unit: line.unit ?? null,
      // Omitted as null so the server inherits products.tax_inclusive; only sent when the
      // caller is explicitly overriding it for this line.
      tax_inclusive: line.tax_inclusive ?? null,
      tax_rate_source: line.tax_rate_source ?? null,
      ...(line.scheme_id ? { scheme_id: line.scheme_id, scheme_role: line.scheme_role ?? 'qualifying' } : {}),
      ...(line.batch_number ? { batch_number: line.batch_number } : {}),
    })),
    p_customer_id: input.customer_id ?? null,
    p_supplier_id: input.supplier_id ?? null,
    p_invoice_type: input.invoice_type ?? 'sales',
    p_supply_segment: input.supply_segment ?? null,
    p_is_interstate: input.is_interstate ?? null,
    p_place_of_supply: input.place_of_supply ?? null,
    p_invoice_date: input.invoice_date ?? null,
    p_due_date: input.due_date ?? null,
    p_payment_terms: input.payment_terms ?? null,
    p_notes: input.notes ?? null,
    p_warehouse_id: input.warehouse_id ?? null,
    p_source_order_id: input.source_order_id ?? null,
    p_apply_stock_movement: input.apply_stock_movement ?? null,
    p_amount_paid: input.amount_paid ?? 0,
    p_payment_method: input.payment_method ?? null,
    p_created_by: input.created_by ?? null,
    p_request_id: requestId,
  };
}

/**
 * Lines for the OFFLINE copy's totals. A line sent with tax_inclusive null lets the server
 * inherit products.tax_inclusive; the local copy has to make the same choice or it bills
 * a GST-inclusive ₹118 product as ₹139.24. Read the flag from the cached product row
 * (FALSE when the product is not cached, which is what the server does for free text).
 * The queued command still carries null, so the server decides from the live row.
 */
async function linesForOfflineTotals(
  sellerId: string,
  lines: InvoiceLineInput[]
): Promise<InvoiceLineInput[]> {
  if (!lines.some((l) => l.tax_inclusive == null && l.product_id)) return lines;
  let byId = new Map<string, boolean>();
  try {
    const cached = await getCachedProducts(sellerId);
    byId = new Map(cached.map((p: any) => [String(p.id), Boolean(p.tax_inclusive)]));
  } catch {
    // No cache: fall through with FALSE, the server's own default.
  }
  return lines.map((l) =>
    l.tax_inclusive == null && l.product_id
      ? { ...l, tax_inclusive: byId.get(String(l.product_id)) ?? false }
      : l
  );
}

/**
 * Create an invoice.
 *
 * Online: one RPC round trip; the server allocates the number and returns the authoritative
 * totals.
 *
 * Offline: totals are computed locally by lib/services/invoice-totals.ts so the bill can be
 * printed immediately, a device-scoped number is allocated, and the identical RPC call is
 * queued. `p_request_id` is generated once and reused on every replay, so flushing the
 * queue twice returns the original invoice rather than creating a second one.
 */
export async function createInvoice(
  input: CreateInvoiceInput
): Promise<CreateInvoiceResult> {
  if (!input.lines || input.lines.length === 0) {
    throw new Error('An invoice needs at least one line');
  }

  const requestId = input.request_id || newId();
  // Local business date: toISOString() is UTC, the previous day in India before 05:30.
  const invoiceDate = input.invoice_date ?? localDate();
  const args = buildArgs({ ...input, invoice_date: invoiceDate }, requestId);

  if (!assumeOffline()) {
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc(RPC, args);
      if (error) throw new InvoiceCommandError(error);

      const result = (data || {}) as any;

      // Cache the server's own figures rather than the locally computed ones, so the
      // stored copy is the authoritative record.
      const cached: CachedInvoice = {
        id: result.invoice_id,
        seller_id: input.seller_id,
        invoice_number: result.invoice_number,
        invoice_type: result.invoice_type ?? 'sales',
        customer_id: input.customer_id ?? null,
        supply_segment: result.supply_segment ?? null,
        place_of_supply: result.place_of_supply ?? null,
        is_interstate: Boolean(result.is_interstate),
        invoice_date: invoiceDate,
        subtotal: Number(result.taxable_amount ?? 0),
        discount_amount: 0,
        taxable_amount: Number(result.taxable_amount ?? 0),
        cgst_amount: Number(result.cgst_amount ?? 0),
        sgst_amount: Number(result.sgst_amount ?? 0),
        igst_amount: Number(result.igst_amount ?? 0),
        tax_amount: Number(result.cgst_amount ?? 0) + Number(result.sgst_amount ?? 0) +
                    Number(result.igst_amount ?? 0),
        round_off: Number(result.round_off ?? 0),
        total_amount: Number(result.total_amount ?? 0),
        // The command never records more than the total; neither may the cached copy.
        paid_amount: Math.min(
          Math.max(Number(input.amount_paid ?? 0), 0),
          Number(result.total_amount ?? 0)
        ),
        status: result.status ?? 'sent',
        device_id: null,
        created_offline_at: null,
        created_at: new Date().toISOString(),
        // Same reason as createPosSale: the command returns header totals only, so line
        // detail is recomputed locally for the cached copy — and the comparison inside
        // catches drift between this math and the plpgsql it mirrors.
        lines: safeComputeLines(
          await linesForOfflineTotals(input.seller_id, input.lines),
          Boolean(result.is_interstate),
          result,
          input.seller_id
        ),
      };

      await offlineStorage.put(STORES.INVOICES, cached.id, cached);

      return {
        invoice: cached,
        queued: false,
        stockAdjustments: result.stock_adjustments ?? [],
      };
    } catch (error) {
      // A rejection from Postgres is not something a retry can fix — surface it.
      if (!isOfflineLikeFailure(error)) throw error;
    }
  }

  /* ---- Offline path ---- */

  // The server derives interstate authoritatively and ignores this unless the caller
  // passed an explicit override; it is used here only so the printed bill is right.
  const sellerState = stateCodeFromGstin(input.seller_gstin);
  const placeOfSupply =
    input.place_of_supply ??
    input.customer_state_code ??
    stateCodeFromGstin(input.customer_gstin) ??
    sellerState;

  const interstate =
    input.is_interstate ?? isInterstateSupply(sellerState, placeOfSupply);

  const totals = computeInvoiceTotals(
    await linesForOfflineTotals(input.seller_id, input.lines),
    interstate
  );

  const invoiceNumber = await allocateLocalInvoiceNumber(input.seller_id, invoiceDate);
  const createdOfflineAt = new Date().toISOString();
  const localId = newId();

  const paid = Math.min(Number(input.amount_paid ?? 0), totals.total_amount);

  const optimistic: CachedInvoice = {
    id: localId,
    seller_id: input.seller_id,
    invoice_number: invoiceNumber,
    invoice_type: input.invoice_type ?? 'sales',
    customer_id: input.customer_id ?? null,
    supply_segment:
      input.supply_segment ??
      (input.customer_gstin && input.customer_gstin.trim() ? 'b2b' : 'b2c'),
    place_of_supply: placeOfSupply,
    is_interstate: interstate,
    invoice_date: invoiceDate,
    subtotal: totals.subtotal,
    discount_amount: totals.discount_amount,
    taxable_amount: totals.taxable_amount,
    cgst_amount: totals.cgst_amount,
    sgst_amount: totals.sgst_amount,
    igst_amount: totals.igst_amount,
    tax_amount: totals.tax_amount,
    round_off: totals.round_off,
    total_amount: totals.total_amount,
    paid_amount: paid,
    status: paid >= totals.total_amount ? 'paid' : paid > 0 ? 'partial' : 'sent',
    device_id: getDeviceId(),
    created_offline_at: createdOfflineAt,
    created_at: createdOfflineAt,
    lines: totals.lines,
    [PENDING_FLAG]: true,
  };

  await offlineStorage.put(STORES.INVOICES, localId, optimistic);

  // The queued call carries the number this device already printed, plus the device id
  // and the true time of sale. Same request_id, so a double flush is a no-op.
  await offlineStorage.addPendingAction({
    type: 'rpc',
    entity: ENTITY,
    data: {
      fn: RPC,
      // Lets lib/services/offline-sync.ts swap this optimistic copy for the server's record
      // once the replay succeeds.
      localId,
      args: {
        ...args,
        p_invoice_number: invoiceNumber,
        p_device_id: getDeviceId(),
        p_created_offline_at: createdOfflineAt,
      },
    },
  });

  // Wake a backgrounded tab to drain via Background Sync where supported.
  void requestBackgroundSync();

  return { invoice: optimistic, queued: true, stockAdjustments: [] };
}

/* ------------------------------------------------------------------ *
 * Counter sale
 * ------------------------------------------------------------------ */

/** Customer details for a POS sale. Omit entirely for an anonymous walk-in. */
export interface PosCustomerInput {
  /** Client-generated. Required whenever a customer is supplied. */
  id: string;
  /** Supply to create or update. Omit to bill an existing customer by id alone. */
  business_name?: string | null;
  phone_number?: string | null;
  owner_name?: string | null;
  email?: string | null;
  gst_number?: string | null;
  state_code?: string | null;
  address?: Record<string, any> | null;
}

export interface CreatePosSaleInput {
  seller_id: string;
  lines: InvoiceLineInput[];
  customer?: PosCustomerInput | null;
  amount_paid?: number | null;
  payment_method?: string | null;
  warehouse_id?: string | null;
  invoice_date?: string | null;
  notes?: string | null;
  created_by?: string | null;
  /** Used only for the offline optimistic copy; the server recomputes everything. */
  seller_gstin?: string | null;
  /** Idempotency key for this checkout attempt. See CreateInvoiceInput.request_id. */
  request_id?: string | null;
}

/**
 * Ring up a counter sale.
 *
 * Calls `erp_create_pos_sale`, which upserts the customer and raises the invoice in ONE
 * transaction. That matters offline: a customer added at the counter and billed
 * immediately would otherwise be two queued writes, and because
 * lib/services/offline-sync.ts executes each batch with Promise.allSettled the invoice
 * could reach Postgres before the customer and fail with P0002. One command, one
 * transaction, no ordering to get wrong.
 *
 * The customer id is generated on the device. If the server matches an existing customer
 * by phone it uses that row instead and returns the canonical id — see
 * `customer.resolved_by_phone` in the result.
 */
export async function createPosSale(
  input: CreatePosSaleInput
): Promise<CreateInvoiceResult> {
  if (!input.lines || input.lines.length === 0) {
    throw new Error('A sale needs at least one line');
  }

  const requestId = input.request_id || newId();
  // Local business date: toISOString() is UTC, the previous day in India before 05:30.
  const invoiceDate = input.invoice_date ?? localDate();

  const customerPayload = input.customer
    ? {
        id: input.customer.id,
        business_name: input.customer.business_name ?? null,
        phone_number: input.customer.phone_number ?? null,
        owner_name: input.customer.owner_name ?? null,
        email: input.customer.email ?? null,
        gst_number: input.customer.gst_number ?? null,
        state_code: input.customer.state_code ?? null,
        address: input.customer.address ?? null,
      }
    : null;

  const args: Record<string, any> = {
    p_seller_id: input.seller_id,
    p_lines: input.lines.map((line) => ({
      product_id: line.product_id,
      quantity: line.quantity,
      unit_price: line.unit_price,
      description: line.description ?? null,
      discount_percentage: line.discount_percentage ?? 0,
      tax_rate: line.tax_rate ?? null,
      hsn_code: line.hsn_code ?? null,
      unit: line.unit ?? null,
      // Omitted as null so the server inherits products.tax_inclusive; only sent when the
      // caller is explicitly overriding it for this line.
      tax_inclusive: line.tax_inclusive ?? null,
      tax_rate_source: line.tax_rate_source ?? null,
    })),
    p_customer: customerPayload,
    p_amount_paid: input.amount_paid ?? 0,
    p_payment_method: input.payment_method ?? null,
    p_warehouse_id: input.warehouse_id ?? null,
    p_invoice_date: invoiceDate,
    p_notes: input.notes ?? null,
    p_created_by: input.created_by ?? null,
    p_request_id: requestId,
    // The register this bill was rung up on, online too, so the register's day end
    // (erp_pos_session_summary) counts it. Online it is a label only: the offline number
    // checks run only with p_invoice_number / p_created_offline_at.
    p_device_id: getDeviceId(),
  };

  if (!assumeOffline()) {
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc('erp_create_pos_sale', args);
      if (error) throw new InvoiceCommandError(error);

      const result = (data || {}) as any;

      // Recompute locally so the cached copy carries line detail. erp_create_pos_sale
      // returns header totals only, and without lines a receipt printed straight after
      // an online sale would have no items on it.
      //
      // This doubles as the reconciliation check: the server is authoritative, so its
      // totals are stored, but if the two disagree the local math in
      // lib/services/invoice-totals.ts has drifted from the plpgsql it mirrors — which
      // would silently corrupt every OFFLINE bill, where local math is all there is.
      const localLines = safeComputeLines(
        await linesForOfflineTotals(input.seller_id, input.lines),
        Boolean(result.is_interstate),
        result,
        input.seller_id
      );

      const cached = cacheFromServerResult(result, input, invoiceDate, localLines);
      await offlineStorage.put(STORES.INVOICES, cached.id, cached);

      return {
        invoice: cached,
        queued: false,
        stockAdjustments: result.stock_adjustments ?? [],
      };
    } catch (error) {
      if (!isOfflineLikeFailure(error)) throw error;
    }
  }

  /* ---- Offline path ---- */

  const sellerState = stateCodeFromGstin(input.seller_gstin);
  const placeOfSupply =
    input.customer?.state_code ??
    stateCodeFromGstin(input.customer?.gst_number) ??
    sellerState;

  const interstate = isInterstateSupply(sellerState, placeOfSupply);
  const totals = computeInvoiceTotals(
    await linesForOfflineTotals(input.seller_id, input.lines),
    interstate
  );

  const invoiceNumber = await allocateLocalInvoiceNumber(input.seller_id, invoiceDate);
  const createdOfflineAt = new Date().toISOString();
  const localId = newId();
  const paid = Math.min(Number(input.amount_paid ?? 0), totals.total_amount);

  const optimistic: CachedInvoice = {
    id: localId,
    seller_id: input.seller_id,
    invoice_number: invoiceNumber,
    invoice_type: 'sales',
    customer_id: input.customer?.id ?? null,
    supply_segment: input.customer?.gst_number?.trim() ? 'b2b' : 'b2c',
    place_of_supply: placeOfSupply,
    is_interstate: interstate,
    invoice_date: invoiceDate,
    subtotal: totals.subtotal,
    discount_amount: totals.discount_amount,
    taxable_amount: totals.taxable_amount,
    cgst_amount: totals.cgst_amount,
    sgst_amount: totals.sgst_amount,
    igst_amount: totals.igst_amount,
    tax_amount: totals.tax_amount,
    round_off: totals.round_off,
    total_amount: totals.total_amount,
    paid_amount: paid,
    status: paid >= totals.total_amount ? 'paid' : paid > 0 ? 'partial' : 'sent',
    device_id: getDeviceId(),
    created_offline_at: createdOfflineAt,
    created_at: createdOfflineAt,
    lines: totals.lines,
    [PENDING_FLAG]: true,
  };

  await offlineStorage.put(STORES.INVOICES, localId, optimistic);

  await offlineStorage.addPendingAction({
    type: 'rpc',
    entity: ENTITY,
    data: {
      fn: 'erp_create_pos_sale',
      localId,
      args: {
        ...args,
        p_invoice_number: invoiceNumber,
        p_device_id: getDeviceId(),
        p_created_offline_at: createdOfflineAt,
      },
    },
  });

  // Wake a backgrounded tab to drain via Background Sync where supported.
  void requestBackgroundSync();

  return { invoice: optimistic, queued: true, stockAdjustments: [] };
}

/**
 * Recompute lines locally and warn if the totals disagree with the server's.
 *
 * Never throws: the invoice already exists server-side and is correct, so a local math
 * problem must not fail the caller's sale. It is logged loudly instead, because the same
 * drift would silently produce wrong OFFLINE bills where nothing recomputes them.
 */
function safeComputeLines(
  lines: InvoiceLineInput[],
  isInterstate: boolean,
  serverResult: any,
  sellerId: string
): ComputedInvoiceLine[] {
  try {
    const totals = computeInvoiceTotals(lines, isInterstate);
    const serverTotal = Number(serverResult.total_amount ?? 0);

    if (Math.abs(totals.total_amount - serverTotal) > 0.005) {
      console.error(
        '[invoices] Local invoice math disagrees with the server. ' +
          'lib/services/invoice-totals.ts has drifted from erp_create_invoice and ' +
          'offline bills will be wrong.',
        {
          seller_id: sellerId,
          invoice_number: serverResult.invoice_number,
          local_total: totals.total_amount,
          server_total: serverTotal,
        }
      );
    }

    return totals.lines;
  } catch (error) {
    console.error('[invoices] Could not compute line detail for the cached copy:', error);
    return [];
  }
}

/** Build the cached copy from whichever command returned it. */
function cacheFromServerResult(
  result: any,
  input: { seller_id: string; customer?: { id: string } | null; amount_paid?: number | null },
  invoiceDate: string,
  lines: ComputedInvoiceLine[] = []
): CachedInvoice {
  const cgst = Number(result.cgst_amount ?? 0);
  const sgst = Number(result.sgst_amount ?? 0);
  const igst = Number(result.igst_amount ?? 0);

  return {
    id: result.invoice_id,
    seller_id: input.seller_id,
    invoice_number: result.invoice_number,
    invoice_type: result.invoice_type ?? 'sales',
    // The canonical id, which differs from the one sent if the server matched an
    // existing customer by phone.
    customer_id: result.customer?.customer_id ?? input.customer?.id ?? null,
    supply_segment: result.supply_segment ?? null,
    place_of_supply: result.place_of_supply ?? null,
    is_interstate: Boolean(result.is_interstate),
    invoice_date: invoiceDate,
    subtotal: Number(result.taxable_amount ?? 0),
    discount_amount: 0,
    taxable_amount: Number(result.taxable_amount ?? 0),
    cgst_amount: cgst,
    sgst_amount: sgst,
    igst_amount: igst,
    tax_amount: cgst + sgst + igst,
    round_off: Number(result.round_off ?? 0),
    total_amount: Number(result.total_amount ?? 0),
    // Cash tendered can exceed the bill (change given); only the bill amount is paid.
    paid_amount: Math.min(
      Math.max(Number(input.amount_paid ?? 0), 0),
      Number(result.total_amount ?? 0)
    ),
    status: result.status ?? 'sent',
    device_id: null,
    created_offline_at: null,
    created_at: new Date().toISOString(),
    lines,
  };
}

/* ------------------------------------------------------------------ *
 * Reads
 * ------------------------------------------------------------------ */

/** Locally cached invoices for a seller, newest first. */
export async function getCachedInvoices(sellerId: string): Promise<CachedInvoice[]> {
  const cached = await offlineStorage.getAll<CachedInvoice>(STORES.INVOICES);
  return cached
    .map((entry) => entry.data)
    .filter((row) => row && row.seller_id === sellerId)
    .sort((a, b) => String(b.created_at ?? '').localeCompare(String(a.created_at ?? '')));
}

/** A single cached invoice, for reprinting without a network round trip. */
export async function getCachedInvoice(id: string): Promise<CachedInvoice | null> {
  const entry = await offlineStorage.get<CachedInvoice>(STORES.INVOICES, id);
  return entry?.data ?? null;
}

/** Number of invoices still waiting to reach the server. */
export async function getPendingInvoiceCount(): Promise<number> {
  const queue = await offlineStorage.getSyncQueue();
  return queue.filter(
    (item) =>
      (item.status === 'pending' || item.status === 'failed') &&
      item.action.entity === ENTITY &&
      item.action.type === 'rpc'
  ).length;
}

/** Fetch this seller's invoices from Supabase, newest first. */
export async function fetchInvoicesOnline(sellerId: string): Promise<any[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('invoices')
    .select('*, invoice_items(*)')
    .eq('seller_id', sellerId)
    .order('created_at', { ascending: false });

  if (error) throw new InvoiceCommandError(error);
  return data || [];
}
