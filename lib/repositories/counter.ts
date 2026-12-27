/**
 * Counter billing (20270101000000_counter_billing.sql): pack barcodes and registers.
 * Reads go to the tables (seller-only RLS plus an explicit seller filter); every change
 * is a command. Scans keep working offline from the cached catalogue and a cached copy
 * of the pack barcodes.
 */
import { createClient } from '@/lib/supabase';
import { commandError } from '@/lib/repositories/erp-modules';
import { isMissingRpcError, newRequestId } from '@/lib/services/erp-rpc';
import { getCachedProducts } from '@/lib/repositories/products-repository';
import { readJson, writeJson } from '@/lib/services/pos-counter/local-store';

const db = () => createClient() as any;
const num = (v: unknown) => Number(v) || 0;

async function rpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(fn, args);
  if (error) {
    const e = commandError(error);
    e.message = e.message.replace(/^(BARCODE_TAKEN|CASH_DIFFERENCE):\s*/, '');
    throw e;
  }
  return data as T;
}

const offlineNow = () => typeof navigator !== 'undefined' && navigator.onLine === false;
const networkFailure = (error: unknown) =>
  /failed to fetch|network|load failed|timeout|offline|err_internet|connection/i.test(
    error instanceof Error ? error.message : String((error as any)?.message ?? error ?? '')
  );

/* ------------------------------------------------------------------ barcodes */

export interface PackBarcode {
  id: string;
  product_id: string;
  barcode: string;
  units: number;
  label: string | null;
  active_from: string | null;
  active_to: string | null;
  is_active: boolean;
}

export interface PackBarcodeInput {
  id?: string | null;
  productId: string;
  barcode: string;
  units: number;
  label?: string | null;
  activeFrom?: string | null;
  activeTo?: string | null;
  isActive?: boolean;
}

const BARCODE_COLUMNS = 'id, product_id, barcode, units, label, active_from, active_to, is_active';

function toPack(row: any): PackBarcode {
  return { ...row, units: num(row.units), is_active: row.is_active !== false };
}

export async function listPackBarcodes(sellerId: string, productId: string): Promise<PackBarcode[]> {
  const { data, error } = await db()
    .from('product_barcodes')
    .select(BARCODE_COLUMNS)
    .eq('seller_id', sellerId)
    .eq('product_id', productId)
    .order('is_active', { ascending: false })
    .order('created_at');
  if (error) throw commandError(error);
  return (data || []).map(toPack);
}

export async function savePackBarcode(sellerId: string, input: PackBarcodeInput): Promise<string> {
  const r = await rpc<{ barcode_id: string }>('erp_save_product_barcode', {
    p_seller_id: sellerId,
    p_id: input.id ?? null,
    p_product_id: input.productId,
    p_barcode: input.barcode.trim(),
    p_units: input.units,
    p_label: input.label?.trim() || null,
    p_active_from: input.activeFrom || null,
    p_active_to: input.activeTo || null,
    p_is_active: input.isActive ?? true,
  });
  void refreshPackBarcodeCache(sellerId).catch(() => undefined);
  return r.barcode_id;
}

export interface BarcodeMatch {
  productId: string;
  productName: string;
  /** Units one scan adds (12 for a case of 12). */
  units: number;
  label: string | null;
  source: 'product' | 'pack';
}

const packCacheKey = (sellerId: string) => `dukaaon-pos-packcodes:v1:${sellerId}`;

interface CachedPack {
  product_id: string;
  product_name: string;
  barcode: string;
  units: number;
  label: string | null;
  active_from: string | null;
  active_to: string | null;
}

/** Keep a copy of the active pack barcodes on the device so a case scans offline. */
export async function refreshPackBarcodeCache(sellerId: string): Promise<number> {
  const { data, error } = await db()
    .from('product_barcodes')
    .select('product_id, barcode, units, label, active_from, active_to, products(name)')
    .eq('seller_id', sellerId)
    .eq('is_active', true)
    .limit(5000);
  if (error) throw commandError(error);
  const rows: CachedPack[] = (data || []).map((r: any) => ({
    product_id: r.product_id,
    product_name: r.products?.name ?? 'Item',
    barcode: r.barcode,
    units: num(r.units),
    label: r.label ?? null,
    active_from: r.active_from ?? null,
    active_to: r.active_to ?? null,
  }));
  writeJson(packCacheKey(sellerId), rows);
  return rows.length;
}

/** Today in India, the business date the server uses for active dates. */
function todayIst(now = new Date()): string {
  return new Date(now.getTime() + 330 * 60000).toISOString().slice(0, 10);
}

/** Offline resolution with the same rules as erp_resolve_barcode. */
export async function resolveBarcodeOffline(sellerId: string, code: string, now = new Date()): Promise<BarcodeMatch[]> {
  const c = code.trim();
  const today = todayIst(now);
  const products = await getCachedProducts(sellerId).catch(() => []);
  const active = new Map(products.filter((p: any) => p.is_active !== false).map((p: any) => [p.id, p]));
  const out: BarcodeMatch[] = [];
  for (const p of Array.from(active.values())) {
    if (String((p as any).barcode ?? '') === c) out.push({ productId: (p as any).id, productName: (p as any).name, units: 1, label: null, source: 'product' });
  }
  for (const b of readJson<CachedPack[]>(packCacheKey(sellerId), [])) {
    if (b.barcode !== c) continue;
    if (b.active_from && b.active_from > today) continue;
    if (b.active_to && b.active_to < today) continue;
    // A product deactivated since the cache was taken does not scan (unless it is not cached at all).
    const p: any = active.get(b.product_id);
    if (!p && products.some((x: any) => x.id === b.product_id)) continue;
    out.push({ productId: b.product_id, productName: p?.name ?? b.product_name, units: num(b.units) || 1, label: b.label, source: 'pack' });
  }
  return out;
}

/**
 * Every active product a code means today. More than one match: ask the cashier.
 * Offline (or before the migration is live) falls back to the cached catalogue.
 */
export async function resolveBarcode(sellerId: string, code: string): Promise<BarcodeMatch[]> {
  if (offlineNow()) return resolveBarcodeOffline(sellerId, code);
  try {
    const { data, error } = await db().rpc('erp_resolve_barcode', { p_seller_id: sellerId, p_code: code.trim() });
    if (error) throw error;
    return (data || []).map((r: any) => ({
      productId: r.product_id,
      productName: r.product_name,
      units: num(r.units) || 1,
      label: r.label ?? null,
      source: r.source === 'pack' ? 'pack' : 'product',
    }));
  } catch (error) {
    if (networkFailure(error) || isMissingRpcError(error)) return resolveBarcodeOffline(sellerId, code);
    throw commandError(error);
  }
}

/* ------------------------------------------------------------------ registers */

export type CashMovementKind = 'expense' | 'refund' | 'pay_in' | 'payout';

export const MOVEMENT_LABEL: Record<CashMovementKind, string> = {
  expense: 'Expense paid from the drawer',
  refund: 'Cash refund to a customer',
  pay_in: 'Cash added (float)',
  payout: 'Cash taken out (to owner / bank)',
};

export interface PosSession {
  id: string;
  device_id: string;
  status: 'open' | 'closed';
  opening_cash: number;
  opened_at: string;
  closed_at: string | null;
  counted_cash: number | null;
  expected_cash: number | null;
  difference: number | null;
  close_note: string | null;
}

export interface SessionSummary {
  session_id: string;
  device_id: string;
  status: 'open' | 'closed';
  opened_at: string;
  closed_at: string | null;
  opening_cash: number;
  bills: number;
  sales_total: number;
  on_credit: number;
  by_method: Record<string, number>;
  cash_sales: number;
  digital: number;
  expenses: number;
  refunds: number;
  pay_ins: number;
  payouts: number;
  expected_cash: number;
  counted_cash: number | null;
  difference: number | null;
  changed_since_close: boolean;
}

const SESSION_COLUMNS = 'id, device_id, status, opening_cash, opened_at, closed_at, counted_cash, expected_cash, difference, close_note';

function toSession(row: any): PosSession {
  return {
    ...row,
    opening_cash: num(row.opening_cash),
    counted_cash: row.counted_cash == null ? null : num(row.counted_cash),
    expected_cash: row.expected_cash == null ? null : num(row.expected_cash),
    difference: row.difference == null ? null : num(row.difference),
  };
}

function toSummary(r: any): SessionSummary {
  const byMethod: Record<string, number> = {};
  for (const [k, v] of Object.entries(r?.by_method ?? {})) byMethod[k] = num(v);
  return {
    ...r,
    opening_cash: num(r.opening_cash), bills: num(r.bills), sales_total: num(r.sales_total), on_credit: num(r.on_credit),
    by_method: byMethod, cash_sales: num(r.cash_sales), digital: num(r.digital), expenses: num(r.expenses), refunds: num(r.refunds),
    pay_ins: num(r.pay_ins), payouts: num(r.payouts), expected_cash: num(r.expected_cash),
    counted_cash: r.counted_cash == null ? null : num(r.counted_cash),
    difference: r.difference == null ? null : num(r.difference),
    changed_since_close: Boolean(r.changed_since_close),
  };
}

const sessionCacheKey = (sellerId: string, deviceId: string) => `dukaaon-pos-register:v1:${sellerId}:${deviceId}`;

/** Last known open session on this device, for showing the register while offline. */
export function cachedOpenSession(sellerId: string, deviceId: string): PosSession | null {
  return readJson<PosSession | null>(sessionCacheKey(sellerId, deviceId), null);
}

export async function getOpenSession(sellerId: string, deviceId: string): Promise<PosSession | null> {
  const { data, error } = await db()
    .from('pos_sessions')
    .select(SESSION_COLUMNS)
    .eq('seller_id', sellerId)
    .eq('device_id', deviceId)
    .eq('status', 'open')
    .maybeSingle();
  if (error) throw commandError(error);
  const s = data ? toSession(data) : null;
  writeJson(sessionCacheKey(sellerId, deviceId), s);
  return s;
}

export async function recentSessions(sellerId: string, limit = 14): Promise<PosSession[]> {
  const { data, error } = await db()
    .from('pos_sessions')
    .select(SESSION_COLUMNS)
    .eq('seller_id', sellerId)
    .order('opened_at', { ascending: false })
    .limit(limit);
  if (error) throw commandError(error);
  return (data || []).map(toSession);
}

export async function openSession(sellerId: string, deviceId: string, openingCash: number): Promise<{ sessionId: string; alreadyOpen: boolean }> {
  const r = await rpc<any>('erp_open_pos_session', { p_seller_id: sellerId, p_device_id: deviceId, p_opening_cash: openingCash });
  await getOpenSession(sellerId, deviceId).catch(() => undefined);
  return { sessionId: r.session_id, alreadyOpen: Boolean(r.already_open) };
}

export async function recordCashMovement(
  sellerId: string,
  sessionId: string,
  input: { kind: CashMovementKind; amount: number; note?: string | null; category?: string | null; reference?: string | null },
  requestId: string = newRequestId('pos_cash')
): Promise<{ movementId: string; expenseId: string | null; replay: boolean }> {
  const r = await rpc<any>('erp_pos_cash_movement', {
    p_seller_id: sellerId,
    p_session_id: sessionId,
    p_kind: input.kind,
    p_amount: input.amount,
    p_note: input.note?.trim() || null,
    p_category: input.category?.trim() || null,
    p_reference: input.reference?.trim() || null,
    p_request_id: requestId,
  });
  return { movementId: r.movement_id, expenseId: r.expense_id ?? null, replay: Boolean(r.idempotent_replay) };
}

export async function sessionSummary(sellerId: string, sessionId: string): Promise<SessionSummary> {
  return toSummary(await rpc<any>('erp_pos_session_summary', { p_seller_id: sellerId, p_session_id: sessionId }));
}

export async function closeSession(sellerId: string, sessionId: string, countedCash: number, note?: string | null): Promise<SessionSummary & { unchanged?: boolean }> {
  const r = await rpc<any>('erp_close_pos_session', {
    p_seller_id: sellerId, p_session_id: sessionId, p_counted_cash: countedCash, p_note: note?.trim() || null,
  });
  return r?.unchanged ? { ...(r as any), unchanged: true } : toSummary(r);
}

/** Clear the cached open session after day end. */
export function forgetOpenSession(sellerId: string, deviceId: string): void {
  writeJson(sessionCacheKey(sellerId, deviceId), null);
}

export interface CashMovementRow {
  id: string;
  kind: CashMovementKind;
  amount: number;
  note: string | null;
  reference: string | null;
  created_at: string;
}

export async function sessionMovements(sellerId: string, sessionId: string): Promise<CashMovementRow[]> {
  const { data, error } = await db()
    .from('pos_cash_movements')
    .select('id, kind, amount, note, reference, created_at')
    .eq('seller_id', sellerId)
    .eq('session_id', sessionId)
    .order('created_at');
  if (error) throw commandError(error);
  return (data || []).map((r: any) => ({ ...r, amount: num(r.amount) }));
}

/* ------------------------------------------------------------------ repeat a bill */

export interface RepeatableBill {
  id: string;
  invoice_number: string;
  invoice_date: string;
  total_amount: number;
  customer_id: string | null;
  customer_name: string | null;
}

/**
 * Earlier sales bills to repeat: the customer's (when one is selected) or the latest ones,
 * optionally narrowed by bill number. Cancelled bills and credit notes are left out.
 */
export async function repeatableBills(sellerId: string, opts: { customerId?: string | null; search?: string | null; limit?: number } = {}): Promise<RepeatableBill[]> {
  let q = db()
    .from('invoices')
    .select('id, invoice_number, invoice_date, total_amount, customer_id, customer:customers(business_name)')
    .eq('seller_id', sellerId)
    .eq('invoice_type', 'sales')
    .is('reverses_invoice_id', null)
    .not('status', 'in', '(draft,cancelled)')
    .order('created_at', { ascending: false })
    .limit(opts.limit ?? 20);
  if (opts.customerId) q = q.eq('customer_id', opts.customerId);
  const term = String(opts.search ?? '').trim();
  if (term) {
    if (!/^[0-9A-Za-z/-]{1,30}$/.test(term)) return [];
    q = q.ilike('invoice_number', `%${term}%`);
  }
  const { data, error } = await q;
  if (error) throw commandError(error);
  return (data || []).map((r: any) => ({
    id: r.id, invoice_number: r.invoice_number, invoice_date: r.invoice_date, total_amount: num(r.total_amount),
    customer_id: r.customer_id ?? null, customer_name: r.customer?.business_name ?? null,
  }));
}

export async function billItems(sellerId: string, invoiceId: string) {
  // The seller filter on the parent keeps another seller's lines out even if RLS were open.
  const { data: inv, error: invErr } = await db().from('invoices').select('id').eq('seller_id', sellerId).eq('id', invoiceId).maybeSingle();
  if (invErr) throw commandError(invErr);
  if (!inv) throw new Error('Bill not found');
  const { data, error } = await db()
    .from('invoice_items')
    .select('product_id, description, quantity, unit_price, unit, scheme_role, sort_order')
    .eq('invoice_id', invoiceId)
    .is('reverses_item_id', null)
    .order('sort_order');
  if (error) throw commandError(error);
  return (data || []) as Array<{ product_id: string | null; description: string | null; quantity: number; unit_price: number; unit: string | null; scheme_role: string | null }>;
}
