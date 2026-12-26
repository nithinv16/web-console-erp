/**
 * Batches (lots) with expiry: 20261227000001_batches_and_expiry.sql.
 * Reads go straight to the tables (seller-only RLS, plus an explicit seller filter);
 * every change goes through a command so lot balances always match the warehouse stock.
 */
import { createClient } from '@/lib/supabase';
import { commandError } from '@/lib/repositories/erp-modules';
import { newRequestId } from '@/lib/services/erp-rpc';
import { fetchAllRows } from '@/lib/utils/fetch-all';

const db = () => createClient() as any;

async function rpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(fn, args);
  if (error) throw commandError(error);
  return data as T;
}

export type LotStatus = 'active' | 'quarantined' | 'recalled';

export interface LotBalance {
  warehouse_id: string;
  warehouse: string;
  quantity: number;
}

export interface LotRow {
  id: string;
  product_id: string;
  product_name: string;
  unit: string | null;
  sell_by_days: number | null;
  lot_number: string;
  expiry_date: string | null;
  mfg_date: string | null;
  mrp: number | null;
  status: LotStatus;
  status_reason: string | null;
  supplier: string | null;
  received_at: string;
  balances: LotBalance[];
  quantity: number;
  days_left: number | null;
  saleable: boolean;
}

export interface TrackedProduct {
  id: string;
  name: string;
  unit: string | null;
  track_batches: boolean;
  sell_by_days: number | null;
  stock_available: number;
}

/** Today in India as YYYY-MM-DD (the database decides saleability on the IST date). */
export function todayIst(now: Date = new Date()): string {
  return new Date(now.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Mirrors erp_lot_is_saleable. */
export function isLotSaleable(status: LotStatus, expiry: string | null, sellByDays: number | null, today = todayIst()): boolean {
  if (status !== 'active') return false;
  if (!expiry) return true;
  return daysBetween(today, expiry) >= (sellByDays || 0);
}

/** Which alert band a batch is in: expired, 7, 30, 60, 90 days, or none. */
export type ExpiryBand = 'expired' | '7' | '30' | '60' | '90' | null;
export function expiryBand(daysLeft: number | null): ExpiryBand {
  if (daysLeft == null) return null;
  if (daysLeft < 0) return 'expired';
  if (daysLeft <= 7) return '7';
  if (daysLeft <= 30) return '30';
  if (daysLeft <= 60) return '60';
  if (daysLeft <= 90) return '90';
  return null;
}

export function mapLotRow(r: any, today = todayIst()): LotRow {
  const balances: LotBalance[] = (r.balances || [])
    .map((b: any) => ({ warehouse_id: b.warehouse_id, warehouse: b.warehouse?.name || 'Warehouse', quantity: Number(b.quantity) || 0 }))
    .filter((b: LotBalance) => b.quantity > 0);
  const sellBy = r.product?.sell_by_days ?? null;
  return {
    id: r.id,
    product_id: r.product_id,
    product_name: r.product?.name || 'Product',
    unit: r.product?.unit ?? null,
    sell_by_days: sellBy,
    lot_number: r.lot_number || '',
    expiry_date: r.expiry_date,
    mfg_date: r.mfg_date,
    mrp: r.mrp == null ? null : Number(r.mrp),
    status: r.status,
    status_reason: r.status_reason,
    supplier: r.supplier?.name ?? null,
    received_at: r.received_at,
    balances,
    quantity: balances.reduce((s, b) => s + b.quantity, 0),
    days_left: r.expiry_date ? daysBetween(today, r.expiry_date) : null,
    saleable: isLotSaleable(r.status, r.expiry_date, sellBy, today),
  };
}

/** Every batch of the seller's tracked products (with or without stock). */
export async function listLots(sellerId: string): Promise<LotRow[]> {
  const rows = await fetchAllRows<any>(() => db()
    .from('inventory_lots')
    .select('id, product_id, lot_number, expiry_date, mfg_date, mrp, status, status_reason, received_at, '
      + 'product:products!inner(name, unit, sell_by_days, track_batches), supplier:suppliers(name), '
      + 'balances:inventory_lot_balances(warehouse_id, quantity, warehouse:warehouses(name))')
    .eq('seller_id', sellerId)
    .eq('product.track_batches', true)
    .order('expiry_date', { ascending: true, nullsFirst: false })
    .order('id'));
  const today = todayIst();
  return rows.map((r) => mapLotRow(r, today));
}

/** The seller's products, for switching batch tracking on or off. */
export async function listProductsForTracking(sellerId: string): Promise<TrackedProduct[]> {
  const rows = await fetchAllRows<any>(() => db()
    .from('products')
    .select('id, name, unit, track_batches, sell_by_days, stock_available')
    .eq('seller_id', sellerId)
    .order('name')
    .order('id'));
  return rows.map((p) => ({ ...p, stock_available: Number(p.stock_available) || 0 }));
}

/** track_batches for some products (purchase receipt, bills). */
export async function trackedProductIds(sellerId: string, productIds: string[]): Promise<Set<string>> {
  const ids = Array.from(new Set(productIds.filter(Boolean)));
  if (ids.length === 0) return new Set();
  const { data, error } = await db().from('products').select('id').eq('seller_id', sellerId).eq('track_batches', true).in('id', ids);
  if (error) throw commandError(error);
  return new Set((data || []).map((p: any) => p.id));
}

export function setBatchTracking(sellerId: string, productId: string, enabled: boolean, sellByDays: number | null) {
  return rpc('erp_set_batch_tracking', { p_seller_id: sellerId, p_product_id: productId, p_enabled: enabled, p_sell_by_days: sellByDays });
}

export interface ReceiveBatchInput {
  productId: string;
  warehouseId: string | null;
  lotNumber: string;
  quantity: number;
  expiryDate: string | null;
  mfgDate: string | null;
  unitCost: number | null;
  mrp: number | null;
  supplierId: string | null;
  notes?: string | null;
  requestId: string;
}

export function receiveBatch(sellerId: string, i: ReceiveBatchInput) {
  return rpc('erp_receive_batch', {
    p_seller_id: sellerId, p_product_id: i.productId, p_warehouse_id: i.warehouseId, p_lot_number: i.lotNumber,
    p_quantity: i.quantity, p_expiry_date: i.expiryDate, p_mfg_date: i.mfgDate, p_unit_cost: i.unitCost,
    p_mrp: i.mrp, p_supplier_id: i.supplierId, p_notes: i.notes ?? null, p_request_id: i.requestId,
  });
}

export function assignBatch(sellerId: string, productId: string, warehouseId: string, quantity: number,
  lotNumber: string, expiryDate: string | null, mfgDate: string | null) {
  return rpc('erp_assign_batch', {
    p_seller_id: sellerId, p_product_id: productId, p_warehouse_id: warehouseId, p_quantity: quantity,
    p_lot_number: lotNumber, p_expiry_date: expiryDate, p_mfg_date: mfgDate,
  });
}

export function setLotStatus(sellerId: string, lotId: string, status: LotStatus, reason: string | null) {
  return rpc('erp_set_lot_status', { p_seller_id: sellerId, p_lot_id: lotId, p_status: status, p_reason: reason });
}

export function updateLot(sellerId: string, lotId: string, expiryDate: string | null, mfgDate: string | null, mrp: number | null) {
  return rpc('erp_update_lot', { p_seller_id: sellerId, p_lot_id: lotId, p_expiry_date: expiryDate, p_mfg_date: mfgDate, p_mrp: mrp });
}

export function writeOffLot(sellerId: string, lotId: string, warehouseId: string, quantity: number, reason: string, requestId: string) {
  return rpc('erp_write_off_lot', {
    p_seller_id: sellerId, p_lot_id: lotId, p_warehouse_id: warehouseId, p_quantity: quantity, p_reason: reason, p_request_id: requestId,
  });
}

/** Move units of one batch to another warehouse (erp_transfer_stock with the batch named). */
export function transferLot(sellerId: string, productId: string, fromWarehouseId: string, toWarehouseId: string,
  quantity: number, lotNumber: string) {
  return rpc('erp_transfer_stock', {
    p_seller_id: sellerId, p_product_id: productId, p_from_warehouse_id: fromWarehouseId, p_to_warehouse_id: toWarehouseId,
    p_quantity: quantity, p_created_by: sellerId, p_batch_number: lotNumber, p_expiry_date: null,
    p_notes: `Batch ${lotNumber} moved`,
  });
}

export interface LotTraceMovement {
  at: string;
  quantity: number;
  type: string | null;
  unsaleable: boolean;
  warehouse: string;
  document: string | null;
  document_id: string | null;
  customer: string | null;
  customer_phone: string | null;
}
export interface LotTrace {
  lot: any;
  balances: { warehouse_id: string; warehouse: string; quantity: number }[];
  movements: LotTraceMovement[];
}

export async function traceLot(sellerId: string, lotId: string): Promise<LotTrace> {
  const t = await rpc<any>('erp_lot_trace', { p_seller_id: sellerId, p_lot_id: lotId });
  return {
    lot: t.lot,
    balances: (t.balances || []).map((b: any) => ({ ...b, quantity: Number(b.quantity) || 0 })),
    movements: (t.movements || []).map((m: any) => ({ ...m, quantity: Number(m.quantity) || 0 })),
  };
}

export interface InvoiceLot {
  product_id: string;
  lot_id: string;
  lot_number: string;
  expiry_date: string | null;
  mrp: number | null;
  status: LotStatus;
  sold: number;
  returned: number;
  returnable: number;
}

/** Batches a bill took, with the units still returnable. */
export async function invoiceLots(sellerId: string, invoiceId: string): Promise<InvoiceLot[]> {
  const rows = await rpc<any[]>('erp_invoice_lots', { p_seller_id: sellerId, p_invoice_id: invoiceId });
  return (rows || []).map((r) => ({
    ...r, mrp: r.mrp == null ? null : Number(r.mrp), sold: Number(r.sold) || 0,
    returned: Number(r.returned) || 0, returnable: Number(r.returnable) || 0,
  }));
}

/** Saleable batches of some products in a warehouse (or all), earliest expiry first: for picking a batch on a bill. */
export async function saleableLotsFor(sellerId: string, productIds: string[]): Promise<Record<string, LotRow[]>> {
  const ids = Array.from(new Set(productIds.filter(Boolean)));
  if (ids.length === 0) return {};
  const { data, error } = await db()
    .from('inventory_lots')
    .select('id, product_id, lot_number, expiry_date, mfg_date, mrp, status, status_reason, received_at, '
      + 'product:products!inner(name, unit, sell_by_days, track_batches), '
      + 'balances:inventory_lot_balances(warehouse_id, quantity, warehouse:warehouses(name))')
    .eq('seller_id', sellerId)
    .eq('product.track_batches', true)
    .in('product_id', ids)
    .neq('lot_number', '')
    .order('expiry_date', { ascending: true, nullsFirst: false });
  if (error) throw commandError(error);
  const out: Record<string, LotRow[]> = {};
  const today = todayIst();
  for (const r of data || []) {
    const lot = mapLotRow(r, today);
    if (!lot.saleable || lot.quantity <= 0) continue;
    (out[lot.product_id] ||= []).push(lot);
  }
  return out;
}

export { newRequestId };
