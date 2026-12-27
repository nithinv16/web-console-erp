/**
 * Profit by bill, product and buyer (20261230000000_profit_drilldown.sql). Cost is the
 * cost recorded when the goods left stock; lines without one are "unknown" and kept out
 * of margins. Seller-only: never send these numbers to a buyer.
 */
import { createClient } from '@/lib/supabase';
import { commandError } from '@/lib/repositories/erp-modules';
import { fetchAllRows } from '@/lib/utils/fetch-all';

const db = () => createClient() as any;
const num = (v: unknown) => Number(v) || 0;

export type CostStatus = 'recorded' | 'unknown' | 'not_stock' | 'kept_as_loss';

export interface ProfitLine {
  item_id: string;
  invoice_id: string;
  invoice_number: string;
  invoice_date: string;
  is_return: boolean;
  sale_invoice_id: string;
  sale_invoice_number: string;
  customer_id: string | null;
  customer_name: string;
  product_id: string | null;
  product_name: string | null;
  description: string | null;
  scheme_id: string | null;
  is_free: boolean;
  quantity: number;
  net_revenue: number;
  unit_cost: number | null;
  cost: number | null;
  cost_status: CostStatus;
  supplier_share: number;
  batches: string | null;
}

export interface ProfitMovement {
  movement_id: string;
  created_at: string;
  reference_type: string;
  document: string | null;
  product_name: string | null;
  direction: 'in' | 'out';
  quantity: number;
  unit_cost: number | null;
  batch_number: string | null;
}

const mapLine = (r: any): ProfitLine => ({
  ...r, quantity: num(r.quantity), net_revenue: num(r.net_revenue),
  unit_cost: r.unit_cost == null ? null : num(r.unit_cost), cost: r.cost == null ? null : num(r.cost), supplier_share: num(r.supplier_share),
});

export async function fetchProfitLines(sellerId: string, from: string, to: string): Promise<ProfitLine[]> {
  const rows = await fetchAllRows<any>(() => db()
    .rpc('erp_profit_lines', { p_seller_id: sellerId, p_from: from, p_to: to })
    .order('invoice_date').order('item_id'));
  return rows.map(mapLine);
}

export async function fetchInvoiceProfit(sellerId: string, invoiceId: string): Promise<{ lines: ProfitLine[]; movements: ProfitMovement[] }> {
  const [l, m] = await Promise.all([
    db().rpc('erp_profit_lines', { p_seller_id: sellerId, p_from: null, p_to: null, p_invoice_id: invoiceId }),
    db().rpc('erp_profit_movements', { p_seller_id: sellerId, p_invoice_id: invoiceId }),
  ]);
  if (l.error) throw commandError(l.error);
  if (m.error) throw commandError(m.error);
  return {
    lines: (l.data || []).map(mapLine),
    movements: (m.data || []).map((x: any) => ({ ...x, quantity: num(x.quantity), unit_cost: x.unit_cost == null ? null : num(x.unit_cost) })),
  };
}

export interface ProfitTotals {
  lines: number;
  quantity: number;
  /** Net goods sales: taxable value after discounts and returns. */
  revenue: number;
  /** Cost of paid goods (recorded issue cost, net of restocked returns). */
  cost: number;
  /** Cost of free (scheme) goods. */
  free_cost: number;
  /** Revenue and profit of lines whose cost is known. */
  known_revenue: number;
  profit: number;
  /** profit / known revenue x 100 when that revenue is positive. */
  margin: number | null;
  unknown_lines: number;
  unknown_revenue: number;
  /** Supplier's share of schemes, claimable, NOT in profit. */
  supplier_share: number;
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function totalsOf(rows: ProfitLine[]): ProfitTotals {
  let revenue = 0, cost = 0, free = 0, known = 0, unknownLines = 0, unknownRevenue = 0, share = 0, qty = 0;
  for (const r of rows) {
    revenue += r.net_revenue;
    share += r.supplier_share;
    if (!r.is_free && r.product_id) qty += r.quantity;
    if (r.cost_status === 'unknown') { unknownLines++; unknownRevenue += r.net_revenue; continue; }
    known += r.net_revenue;
    if (r.is_free) free += r.cost || 0; else cost += r.cost || 0;
  }
  const profit = known - cost - free;
  return {
    lines: rows.length, quantity: r2(qty), revenue: r2(revenue), cost: r2(cost), free_cost: r2(free), known_revenue: r2(known),
    profit: r2(profit), margin: known > 0 ? Math.round((profit / known) * 10000) / 100 : null,
    unknown_lines: unknownLines, unknown_revenue: r2(unknownRevenue), supplier_share: r2(share),
  };
}

export type GroupBy = 'bill' | 'product' | 'buyer' | 'month' | 'batch';

export interface ProfitGroup extends ProfitTotals {
  key: string;
  label: string;
  sub: string | null;
  /** The sale bill (for opening the bill's profit). */
  invoice_id: string | null;
}

/** Group lines; a return is counted under the bill it reverses. */
export function groupLines(rows: ProfitLine[], by: GroupBy): ProfitGroup[] {
  const groups = new Map<string, { label: string; sub: string | null; invoice_id: string | null; rows: ProfitLine[] }>();
  for (const r of rows) {
    let key: string, label: string, sub: string | null = null, invoice_id: string | null = null;
    if (by === 'bill') { key = r.sale_invoice_id; label = r.sale_invoice_number; sub = r.customer_name; invoice_id = r.sale_invoice_id; }
    else if (by === 'product') { key = r.product_id || `typed:${r.description}`; label = r.product_name || r.description || 'Typed line'; sub = r.product_id ? null : 'not a stock item'; }
    else if (by === 'buyer') { key = r.customer_id || `walkin:${r.customer_name}`; label = r.customer_name; }
    else if (by === 'month') { key = r.invoice_date.slice(0, 7); label = new Date(`${key}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }); }
    else { key = r.batches ? `${r.product_id}|${r.batches}` : `${r.product_id}|`; label = r.batches ? `${r.product_name} · ${r.batches}` : `${r.product_name || r.description || 'Typed line'} · no batch`; }
    const g = groups.get(key) || { label, sub, invoice_id, rows: [] };
    g.rows.push(r);
    groups.set(key, g);
  }
  return Array.from(groups.entries()).map(([key, g]) => ({ key, label: g.label, sub: g.sub, invoice_id: g.invoice_id, ...totalsOf(g.rows) }));
}

const csvCell = (v: unknown) => {
  const s = v == null ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** The same groups as the screen, as CSV. */
export function groupsToCsv(groups: ProfitGroup[], by: GroupBy): string {
  const head = [by === 'bill' ? 'Bill' : by === 'product' ? 'Product' : by === 'buyer' ? 'Buyer' : by === 'month' ? 'Month' : 'Product / batch',
    'Net sales', 'Cost of goods', 'Free goods cost', 'Gross profit', 'Margin %', 'Lines with unknown cost', 'Sales with unknown cost', 'Supplier share (claimable)'];
  const lines = groups.map((g) => [g.sub ? `${g.label} (${g.sub})` : g.label, g.revenue, g.cost, g.free_cost, g.profit, g.margin ?? '',
    g.unknown_lines, g.unknown_revenue, g.supplier_share]);
  return [head, ...lines].map((r) => r.map(csvCell).join(',')).join('\n');
}
