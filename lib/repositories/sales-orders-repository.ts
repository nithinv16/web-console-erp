/**
 * Sales-orders repository — the ONE way a sales order is created.
 *
 * Everything goes through `erp_create_sales_order` (supabase/migrations/
 * 20260916000013_erp_create_sales_order.sql), which writes the header and the lines
 * in a single transaction and dedupes replays through `erp_operation_log`.
 *
 * WHY THIS EXISTS
 *
 * The ERP sales-order screen was scaffolding: the "New Order" save was a stub that
 * console.logged and navigated away, and the list page read a `sales_orders` table
 * that was never deployed, filtered by a `company_id` column that does not exist in
 * the seller-scoped tenancy model. This repository is the real persistence layer,
 * matching lib/repositories/invoices-repository.ts.
 *
 * A SALES ORDER IS A PRE-INVOICE DOCUMENT
 *
 * Creating one does not move stock, split GST, or take payment — see the command's
 * header. The repository reflects that: there is no local totals engine like
 * lib/services/invoice-totals.ts, because the authoritative order value is computed
 * server-side and a sales order does not have to be printed and handed over the way
 * an offline bill does.
 *
 * OFFLINE
 *
 * Online is the common path: one RPC round trip, and the server allocates the
 * so_number. When the request never leaves the device it is queued as an `rpc` action
 * carrying a device-allocated so_number, and drained by
 * components/common/GlobalSyncStatus.tsx on reconnect. `p_request_id` is generated
 * once and reused on every replay, so a double flush returns the original order.
 */

import { createClient } from '@/lib/supabase';
import { offlineStorage, STORES } from '@/lib/services/offline-storage';
import { requestBackgroundSync } from '@/lib/services/background-sync';
import { getDeviceId } from './invoice-numbering';
import { callErpApi } from './erp-api-client';
import { localDate } from '@/lib/services/print-document';

export { ErpApiError } from './erp-api-client';

/** Label for queue grouping and pending badges. Not a table name for `rpc` actions. */
const ENTITY = 'sales_orders';
const RPC = 'erp_create_sales_order';

const SEQUENCE_KEY_PREFIX = 'dukaaon-sales-order-seq';

/** Marks a locally cached order that has not reached the server yet. */
export const PENDING_FLAG = '__pendingSync';

export type SalesOrderStatus =
  | 'draft'
  | 'confirmed'
  | 'processing'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export interface SalesOrderLineInput {
  /** Omit for a free-text / service line; then description and unit_price are required. */
  product_id?: string | null;
  quantity: number;
  unit_price?: number | null;
  description?: string | null;
  discount_percentage?: number | null;
  /** Indicative only. The GST document is the invoice, not the order. */
  tax_rate?: number | null;
  /**
   * TRUE when unit_price already contains GST: the tax is taken out of the price instead
   * of added on top, and the invoice converted from the order does the same. Omit to
   * inherit products.tax_inclusive (free-text lines: FALSE).
   */
  tax_inclusive?: boolean | null;
  hsn_code?: string | null;
  unit?: string | null;
}

export interface CreateSalesOrderInput {
  seller_id: string;
  lines: SalesOrderLineInput[];
  customer_id?: string | null;
  status?: SalesOrderStatus | null;
  order_date?: string | null;
  delivery_date?: string | null;
  reference_number?: string | null;
  payment_terms?: string | null;
  notes?: string | null;
  created_by?: string | null;
  /**
   * Idempotency key for this submission. Pass the same value when the user retries the
   * same unsaved form, so a first attempt that committed is returned, not duplicated.
   */
  request_id?: string | null;
}

export interface CachedSalesOrder {
  id: string;
  seller_id: string;
  customer_id?: string | null;
  so_number: string;
  reference_number?: string | null;
  status: string;
  order_date: string;
  delivery_date?: string | null;
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
  notes?: string | null;
  device_id?: string | null;
  created_offline_at?: string | null;
  created_at: string;
  [PENDING_FLAG]?: boolean;
}

export interface CreateSalesOrderResult {
  order: CachedSalesOrder;
  /** True when the order was queued locally instead of reaching the server. */
  queued: boolean;
}

/**
 * A rejection from Postgres, preserving the fields callers branch on. Supabase returns
 * errors as plain objects, so flattening to `new Error(message)` would lose the
 * ERRCODE that distinguishes, say, "customer not found" (P0002) from a validation
 * error (22023).
 */
export class SalesOrderCommandError extends Error {
  code?: string;
  details?: string;
  hint?: string;

  constructor(error: any) {
    super(error?.message || 'Sales order command failed');
    this.name = 'SalesOrderCommandError';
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
 * Distinguish "the request never made it out" from "the database rejected it". Only the
 * former may be queued: a command Postgres refused fails identically on every retry, so
 * queueing it would spin forever and hide the real error.
 */
function isOfflineLikeFailure(error: unknown): boolean {
  if (assumeOffline()) return true;
  if (error instanceof SalesOrderCommandError && error.code) return false;
  const message = error instanceof Error ? error.message : String(error ?? '');
  return /failed to fetch|network|load failed|timeout|offline|err_internet|connection/i.test(
    message
  );
}

/* ------------------------------------------------------------------ *
 * Device identity and offline numbering (mirrors invoices-repository)
 * ------------------------------------------------------------------ */

// One device id for every document series on this installation (validated shape:
// exactly four of [A-Z0-9]); see ./invoice-numbering.ts.
export { getDeviceId };

function periodOf(dateIso: string): string {
  return dateIso.slice(0, 10).replace(/-/g, ''); // YYYYMMDD
}

/**
 * Allocate the next so_number for this device and date, in the exact shape
 * erp_next_document_number produces (`SO-<device>-<period>-<NNNN>`), so the server can
 * parse the trailing counter back out on sync. localStorage, not IndexedDB, so two
 * rapid orders cannot race on an await and draw the same number.
 */
function allocateLocalSoNumber(sellerId: string, dateIso: string): string {
  const device = getDeviceId();
  const period = periodOf(dateIso);
  const key = `${SEQUENCE_KEY_PREFIX}:${sellerId}:${device}:${period}`;

  const previous =
    typeof window === 'undefined' ? 0 : parseInt(window.localStorage.getItem(key) || '0', 10) || 0;
  const next = previous + 1;

  if (typeof window !== 'undefined') {
    window.localStorage.setItem(key, String(next));
  }

  return `SO-${device}-${period}-${String(next).padStart(4, '0')}`;
}

/* ------------------------------------------------------------------ *
 * Local total estimate (for the optimistic offline copy only)
 * ------------------------------------------------------------------ */

/**
 * Estimate order totals locally so a queued order shows a value before it syncs. The
 * server recomputes authoritatively; this is display-only and never persisted beyond
 * the optimistic cache. Product-price fallback is not available offline, so a line
 * without an explicit unit_price contributes 0 until the server fills it in.
 */
function estimateTotals(lines: SalesOrderLineInput[]): {
  subtotal: number;
  discount_amount: number;
  tax_amount: number;
  total_amount: number;
} {
  let subtotal = 0;
  let discount = 0;
  let tax = 0;

  for (const line of lines) {
    const qty = Number(line.quantity) || 0;
    const price = Number(line.unit_price ?? 0) || 0;
    const discPct = Number(line.discount_percentage ?? 0) || 0;
    const rate = Number(line.tax_rate ?? 0) || 0;

    const gross = round2(qty * price);
    const discAmt = round2((gross * discPct) / 100);
    const net = round2(gross - discAmt);
    // Same rule as erp_create_sales_order: an inclusive price contains the GST.
    const inclusive = Boolean(line.tax_inclusive) && rate > 0;
    const taxable = inclusive ? round2((net * 100) / (100 + rate)) : net;
    const lineTax = inclusive ? round2(net - taxable) : round2((taxable * rate) / 100);

    // subtotal - discount + tax = total for both kinds of line.
    subtotal += taxable + discAmt;
    discount += discAmt;
    tax += lineTax;
  }

  const total = Math.round(subtotal - discount + tax);
  return {
    subtotal: round2(subtotal),
    discount_amount: round2(discount),
    tax_amount: round2(tax),
    total_amount: total,
  };
}

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/* ------------------------------------------------------------------ *
 * Writes
 * ------------------------------------------------------------------ */

function buildArgs(input: CreateSalesOrderInput, requestId: string): Record<string, any> {
  return {
    p_seller_id: input.seller_id,
    p_lines: input.lines.map((line) => ({
      product_id: line.product_id ?? null,
      quantity: line.quantity,
      unit_price: line.unit_price ?? null,
      description: line.description ?? null,
      discount_percentage: line.discount_percentage ?? 0,
      tax_rate: line.tax_rate ?? null,
      tax_inclusive: line.tax_inclusive ?? null,
      hsn_code: line.hsn_code ?? null,
      unit: line.unit ?? null,
    })),
    p_customer_id: input.customer_id ?? null,
    p_status: input.status ?? 'draft',
    p_order_date: input.order_date ?? null,
    p_delivery_date: input.delivery_date ?? null,
    p_reference_number: input.reference_number ?? null,
    p_payment_terms: input.payment_terms ?? null,
    p_notes: input.notes ?? null,
    p_created_by: input.created_by ?? null,
    p_request_id: requestId,
  };
}

/**
 * Create a sales order.
 *
 * Online: one RPC round trip; the server allocates the so_number and returns the
 * authoritative totals.
 *
 * Offline: a device-scoped so_number is allocated, totals are estimated locally for the
 * optimistic copy, and the identical RPC call is queued. `p_request_id` is generated
 * once and reused on every replay, so flushing the queue twice returns the original
 * order rather than creating a second one.
 */
export async function createSalesOrder(
  input: CreateSalesOrderInput
): Promise<CreateSalesOrderResult> {
  if (!input.lines || input.lines.length === 0) {
    throw new Error('A sales order needs at least one line');
  }

  const requestId = input.request_id || newId();
  // Local business date: toISOString() is UTC, the previous day in India before 05:30.
  const orderDate = input.order_date ?? localDate();
  const args = buildArgs({ ...input, order_date: orderDate }, requestId);

  if (!assumeOffline()) {
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc(RPC, args);
      if (error) throw new SalesOrderCommandError(error);

      const result = (data || {}) as any;

      const cached: CachedSalesOrder = {
        id: result.sales_order_id,
        seller_id: input.seller_id,
        customer_id: result.customer_id ?? input.customer_id ?? null,
        so_number: result.so_number,
        reference_number: input.reference_number ?? null,
        status: result.status ?? 'draft',
        order_date: orderDate,
        delivery_date: input.delivery_date ?? null,
        subtotal: Number(result.subtotal ?? 0),
        discount_amount: Number(result.discount_amount ?? 0),
        tax_amount: Number(result.tax_amount ?? 0),
        total_amount: Number(result.total_amount ?? 0),
        notes: input.notes ?? null,
        device_id: null,
        created_offline_at: null,
        created_at: new Date().toISOString(),
      };

      await offlineStorage.put(STORES.ORDERS, cached.id, cached);
      return { order: cached, queued: false };
    } catch (error) {
      // A rejection from Postgres is not something a retry can fix — surface it.
      if (!isOfflineLikeFailure(error)) throw error;
    }
  }

  /* ---- Offline path ---- */

  const soNumber = allocateLocalSoNumber(input.seller_id, orderDate);
  const createdOfflineAt = new Date().toISOString();
  const localId = newId();
  const totals = estimateTotals(input.lines);

  const optimistic: CachedSalesOrder = {
    id: localId,
    seller_id: input.seller_id,
    customer_id: input.customer_id ?? null,
    so_number: soNumber,
    reference_number: input.reference_number ?? null,
    status: input.status ?? 'draft',
    order_date: orderDate,
    delivery_date: input.delivery_date ?? null,
    subtotal: totals.subtotal,
    discount_amount: totals.discount_amount,
    tax_amount: totals.tax_amount,
    total_amount: totals.total_amount,
    notes: input.notes ?? null,
    device_id: getDeviceId(),
    created_offline_at: createdOfflineAt,
    created_at: createdOfflineAt,
    [PENDING_FLAG]: true,
  };

  await offlineStorage.put(STORES.ORDERS, localId, optimistic);

  await offlineStorage.addPendingAction({
    type: 'rpc',
    entity: ENTITY,
    data: {
      fn: RPC,
      args: {
        ...args,
        p_so_number: soNumber,
        p_device_id: getDeviceId(),
        p_created_offline_at: createdOfflineAt,
      },
    },
  });

  // Wake a backgrounded tab to drain via Background Sync where supported.
  void requestBackgroundSync();

  return { order: optimistic, queued: true };
}

/* ------------------------------------------------------------------ *
 * Reads
 * ------------------------------------------------------------------ */

/** This seller's sales orders from Supabase, newest first, with their lines. */
export async function fetchSalesOrdersOnline(sellerId: string): Promise<any[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('sales_orders')
    .select('*, customer:customers(*), sales_order_items(*)')
    .eq('seller_id', sellerId)
    .order('created_at', { ascending: false });

  if (error) throw new SalesOrderCommandError(error);
  return data || [];
}

/**
 * A single sales order with its customer and line items, for printing. RLS restricts
 * this to the caller's own orders, so no explicit seller filter is needed — but one is
 * added anyway as defence in depth.
 */
export async function fetchSalesOrderById(id: string, sellerId: string): Promise<any | null> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from('sales_orders')
    .select('*, customer:customers(*), sales_order_items(*)')
    .eq('id', id)
    .eq('seller_id', sellerId)
    .maybeSingle();

  if (error) throw new SalesOrderCommandError(error);
  return data;
}

/** Number of sales orders still waiting to reach the server. */
export async function getPendingSalesOrderCount(): Promise<number> {
  const queue = await offlineStorage.getSyncQueue();
  return queue.filter(
    (item) =>
      (item.status === 'pending' || item.status === 'failed') &&
      item.action.entity === ENTITY &&
      item.action.type === 'rpc'
  ).length;
}

/* ------------------------------------------------------------------ *
 * Invoicing
 * ------------------------------------------------------------------ */

/** Statuses a sales order can be invoiced from (erp_convert_sales_order_to_invoice). */
export const INVOICEABLE_SALES_ORDER_STATUSES: readonly SalesOrderStatus[] = [
  'confirmed',
  'processing',
  'shipped',
  'delivered',
];

export function canInvoiceSalesOrder(order: { status?: string | null; invoice_id?: string | null }): boolean {
  return (
    !order.invoice_id &&
    INVOICEABLE_SALES_ORDER_STATUSES.includes(String(order.status ?? '') as SalesOrderStatus)
  );
}

/** The customer's trade offers for the bill (lib/services/schemes/evaluate.ts), as the database takes them. */
export interface ConvertSalesOrderOffers {
  lines: { item_id: string; scheme_id: string; discount_percentage: number | null }[];
  rewards: { product_id: string; quantity: number; scheme_id: string; description: string }[];
}
export interface ConvertSalesOrderInput {
  invoice_date?: string | null;
  due_date?: string | null;
  warehouse_id?: string | null;
  offers?: ConvertSalesOrderOffers | null;
}

export interface ConvertSalesOrderResult {
  invoice: { id: string; invoice_number: string; status?: string; total_amount?: number };
  sales_order: { id: string; so_number?: string };
  idempotent_replay: boolean;
  message: string;
}

/**
 * Raise the invoice for a confirmed (or later) sales order, moving stock, through
 * POST /api/erp/sales-orders/[id]/invoice. Online only: the invoice number and stock
 * check are server decisions.
 *
 * `idempotencyKey`: one per user intent (lib/services/erp-rpc.ts newRequestId), reused if
 * the user retries after an error. A 409 ErpApiError (code ALREADY_INVOICED) means the order
 * already has an invoice; its message names the invoice number.
 */
export function convertSalesOrderToInvoice(
  salesOrderId: string,
  idempotencyKey: string,
  input: ConvertSalesOrderInput = {}
): Promise<ConvertSalesOrderResult> {
  return callErpApi<ConvertSalesOrderResult>(
    `/api/erp/sales-orders/${encodeURIComponent(salesOrderId)}/invoice`,
    { method: 'POST', body: input, idempotencyKey }
  );
}
