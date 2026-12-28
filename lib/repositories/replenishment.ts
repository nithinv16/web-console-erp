/**
 * Replenishment (20270102000000_replenishment.sql): plans per product and warehouse,
 * suggestions with their inputs, approval, ordering. Reads go to the tables (seller-only
 * RLS plus an explicit seller filter); every change is a command.
 */
import { createClient } from '@/lib/supabase';
import { commandError } from '@/lib/repositories/erp-modules';
import { newRequestId } from '@/lib/services/erp-rpc';
import { fetchAllRows } from '@/lib/utils/fetch-all';

const db = () => createClient() as any;
const num = (v: unknown) => Number(v) || 0;
const numOrNull = (v: unknown) => (v === null || v === undefined || v === '' ? null : Number(v));

async function rpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(fn, args);
  if (error) {
    const e = commandError(error);
    e.message = e.message.replace(/^REPLEN_[A-Z_]+:\s*/, '');
    throw e;
  }
  return data as T;
}

export type PlanMethod = 'demand' | 'min_max';
export type ProposalStatus = 'open' | 'needs_input' | 'approved' | 'snoozed' | 'ordered' | 'dismissed' | 'superseded' | 'resolved';

export const STATUS_LABEL: Record<ProposalStatus, string> = {
  open: 'To review', needs_input: 'Needs your input', approved: 'Approved, to order', snoozed: 'Snoozed',
  ordered: 'Ordered', dismissed: 'Dismissed', superseded: 'Recalculated', resolved: 'No longer needed',
};

export const DEMAND_LABEL: Record<string, string> = {
  history: 'from sales', manual: 'typed', levels: 'set levels', none: 'unknown',
};

export interface Plan {
  id: string;
  product_id: string;
  product_name: string;
  unit: string | null;
  warehouse_id: string;
  warehouse_name: string;
  method: PlanMethod;
  daily_demand: number | null;
  demand_days: number;
  lead_days: number;
  review_days: number;
  safety_units: number;
  min_level: number | null;
  target_level: number | null;
  pack_size: number;
  min_order_qty: number;
  source_type: 'supplier' | 'warehouse';
  supplier_id: string | null;
  supplier_name: string | null;
  source_warehouse_id: string | null;
  source_warehouse_name: string | null;
  is_active: boolean;
  notes: string | null;
}

export interface PlanInput {
  method: PlanMethod;
  daily_demand?: number | null;
  demand_days?: number;
  lead_days: number;
  review_days: number;
  safety_units?: number;
  min_level?: number | null;
  target_level?: number | null;
  pack_size?: number;
  min_order_qty?: number;
  source_type: 'supplier' | 'warehouse';
  supplier_id?: string | null;
  source_warehouse_id?: string | null;
  is_active?: boolean;
  notes?: string | null;
}

export interface Proposal {
  id: string;
  policy_id: string | null;
  product_id: string;
  product_name: string;
  unit: string | null;
  warehouse_id: string;
  warehouse_name: string;
  version: number;
  kind: 'purchase' | 'transfer';
  status: ProposalStatus;
  daily_demand: number | null;
  demand_source: string;
  target: number | null;
  usable: number;
  inbound: number;
  inbound_late: number;
  shortage: number;
  proposed_quantity: number;
  final_quantity: number | null;
  /** What will be ordered: the buyer's edit, else the suggestion. */
  quantity: number;
  supplier_id: string | null;
  supplier_name: string | null;
  source_warehouse_id: string | null;
  source_warehouse_name: string | null;
  source_usable: number | null;
  reason: string;
  inputs: Record<string, any>;
  order_type: 'purchase_order' | 'transfer' | null;
  order_id: string | null;
  rfq_id: string | null;
  snoozed_until: string | null;
  note: string | null;
  closed_reason: string | null;
  computed_at: string;
  approved_at: string | null;
  ordered_at: string | null;
  closed_at: string | null;
}

/** Progress of the purchase order a suggestion became. */
export interface OrderProgress {
  po_number: string;
  status: string;
  ordered: number;
  received: number;
  cancelled: number;
  open: number;
}

const PLAN_COLUMNS =
  'id, product_id, warehouse_id, method, daily_demand, demand_days, lead_days, review_days, safety_units, min_level, target_level, pack_size, min_order_qty, source_type, supplier_id, source_warehouse_id, is_active, notes, product:products(name, unit), warehouse:warehouses!replenishment_policies_warehouse_id_fkey(name), source:warehouses!replenishment_policies_source_warehouse_id_fkey(name), supplier:suppliers(name)';

function toPlan(r: any): Plan {
  return {
    id: r.id, product_id: r.product_id, product_name: r.product?.name ?? 'Product', unit: r.product?.unit ?? null,
    warehouse_id: r.warehouse_id, warehouse_name: r.warehouse?.name ?? 'Warehouse', method: r.method,
    daily_demand: numOrNull(r.daily_demand), demand_days: num(r.demand_days), lead_days: num(r.lead_days), review_days: num(r.review_days),
    safety_units: num(r.safety_units), min_level: numOrNull(r.min_level), target_level: numOrNull(r.target_level),
    pack_size: num(r.pack_size) || 1, min_order_qty: num(r.min_order_qty), source_type: r.source_type,
    supplier_id: r.supplier_id, supplier_name: r.supplier?.name ?? null,
    source_warehouse_id: r.source_warehouse_id, source_warehouse_name: r.source?.name ?? null,
    is_active: r.is_active !== false, notes: r.notes ?? null,
  };
}

export async function listPlans(sellerId: string): Promise<Plan[]> {
  const rows = await fetchAllRows<any>(() =>
    db().from('replenishment_policies').select(PLAN_COLUMNS).eq('seller_id', sellerId).order('created_at')
  );
  return rows.map(toPlan).sort((a, b) => a.product_name.localeCompare(b.product_name));
}

const PROPOSAL_COLUMNS =
  'id, policy_id, product_id, warehouse_id, version, kind, status, daily_demand, demand_source, target, usable, inbound, inbound_late, shortage, proposed_quantity, final_quantity, supplier_id, source_warehouse_id, source_usable, reason, inputs, order_type, order_id, rfq_id, snoozed_until, note, closed_reason, computed_at, approved_at, ordered_at, closed_at, product:products(name, unit), warehouse:warehouses!replenishment_proposals_warehouse_id_fkey(name), source:warehouses!replenishment_proposals_source_warehouse_id_fkey(name), supplier:suppliers(name)';

export function toProposal(r: any): Proposal {
  const final = numOrNull(r.final_quantity);
  return {
    id: r.id, policy_id: r.policy_id, product_id: r.product_id, product_name: r.product?.name ?? 'Product', unit: r.product?.unit ?? null,
    warehouse_id: r.warehouse_id, warehouse_name: r.warehouse?.name ?? 'Warehouse', version: num(r.version), kind: r.kind, status: r.status,
    daily_demand: numOrNull(r.daily_demand), demand_source: r.demand_source, target: numOrNull(r.target), usable: num(r.usable),
    inbound: num(r.inbound), inbound_late: num(r.inbound_late), shortage: num(r.shortage), proposed_quantity: num(r.proposed_quantity),
    final_quantity: final, quantity: final ?? num(r.proposed_quantity),
    supplier_id: r.supplier_id, supplier_name: r.supplier?.name ?? null,
    source_warehouse_id: r.source_warehouse_id, source_warehouse_name: r.source?.name ?? null, source_usable: numOrNull(r.source_usable),
    reason: r.reason, inputs: r.inputs || {}, order_type: r.order_type, order_id: r.order_id, rfq_id: r.rfq_id,
    snoozed_until: r.snoozed_until, note: r.note, closed_reason: r.closed_reason, computed_at: r.computed_at,
    approved_at: r.approved_at, ordered_at: r.ordered_at, closed_at: r.closed_at,
  };
}

/** Active suggestions plus those ordered or closed in the last `days` days. */
export async function listProposals(sellerId: string, days = 30): Promise<Proposal[]> {
  const since = new Date(Date.now() - days * 86400000).toISOString();
  const rows = await fetchAllRows<any>(() =>
    db()
      .from('replenishment_proposals')
      .select(PROPOSAL_COLUMNS)
      .eq('seller_id', sellerId)
      .or(`status.in.(open,needs_input,approved,snoozed),updated_at.gte."${since}"`)
      .order('computed_at', { ascending: false })
  );
  return rows.map(toProposal);
}

/** Ordered / received / cancelled / still due on the purchase orders suggestions became. */
export async function orderProgress(sellerId: string, poIds: string[]): Promise<Map<string, Map<string, OrderProgress>>> {
  const out = new Map<string, Map<string, OrderProgress>>();
  const ids = Array.from(new Set(poIds.filter(Boolean)));
  if (ids.length === 0) return out;
  const { data, error } = await db()
    .from('purchase_orders')
    .select('id, po_number, status, items:purchase_order_items(product_id, quantity, received_quantity, cancelled_quantity)')
    .eq('seller_id', sellerId)
    .in('id', ids);
  if (error) throw commandError(error);
  for (const po of data || []) {
    const byProduct = new Map<string, OrderProgress>();
    for (const i of po.items || []) {
      if (!i.product_id) continue;
      const prev = byProduct.get(i.product_id) ?? { po_number: po.po_number, status: po.status, ordered: 0, received: 0, cancelled: 0, open: 0 };
      prev.ordered += num(i.quantity);
      prev.received += num(i.received_quantity);
      prev.cancelled += num(i.cancelled_quantity);
      prev.open = Math.max(0, prev.ordered - prev.received - prev.cancelled);
      if (po.status === 'cancelled') prev.open = 0;
      byProduct.set(i.product_id, prev);
    }
    out.set(po.id, byProduct);
  }
  return out;
}

export async function savePlan(sellerId: string, productId: string, warehouseId: string | null, input: PlanInput): Promise<string> {
  const r = await rpc<{ policy_id: string }>('erp_save_replenishment_policy', {
    p_seller_id: sellerId, p_product_id: productId, p_warehouse_id: warehouseId, p_settings: input,
  });
  return r.policy_id;
}

export interface RunResult {
  counts: Record<string, number>;
  details: { product_id: string; result: string; why: string | null }[];
}

export async function runReplenishment(sellerId: string, warehouseId: string | null = null): Promise<RunResult> {
  const r = await rpc<RunResult>('erp_run_replenishment', { p_seller_id: sellerId, p_warehouse_id: warehouseId });
  return { counts: r?.counts || {}, details: r?.details || [] };
}

export async function editProposal(sellerId: string, id: string, quantity: number, note?: string | null, supplierId?: string | null) {
  return rpc('erp_edit_replenishment', {
    p_seller_id: sellerId, p_proposal_id: id, p_quantity: quantity, p_note: note || null, p_supplier_id: supplierId || null,
  });
}

export async function snoozeProposal(sellerId: string, id: string, until: string, note?: string | null) {
  return rpc('erp_snooze_replenishment', { p_seller_id: sellerId, p_proposal_id: id, p_until: until, p_note: note || null });
}

export async function dismissProposal(sellerId: string, id: string, reason: string) {
  return rpc('erp_dismiss_replenishment', { p_seller_id: sellerId, p_proposal_id: id, p_reason: reason });
}

export interface ApproveResult {
  proposal_id: string;
  result: 'approved' | 'ordered' | 'changed' | 'not_needed' | 'needs_input' | 'closed';
  quantity?: number;
  order_id?: string | null;
  new_proposal_id?: string;
  why?: string | null;
}

export async function approveProposals(sellerId: string, ids: string[]): Promise<ApproveResult[]> {
  const r = await rpc<{ results: ApproveResult[] }>('erp_approve_replenishment', { p_seller_id: sellerId, p_proposal_ids: ids });
  return r?.results || [];
}

export interface OrderResult {
  order_type: 'purchase_order' | 'transfer';
  order_id: string;
  po_number?: string;
  proposal_ids?: string[];
  proposal_id?: string;
  quantity?: number;
  already?: boolean;
}

export async function orderProposals(sellerId: string, ids: string[], requestId: string = newRequestId('order_replenishment')): Promise<OrderResult[]> {
  const r = await rpc<{ orders: OrderResult[] }>('erp_order_replenishment', { p_seller_id: sellerId, p_proposal_ids: ids, p_request_id: requestId });
  return r?.orders || [];
}

export async function linkRfq(sellerId: string, ids: string[], rfqId: string) {
  return rpc('erp_link_replenishment_rfq', { p_seller_id: sellerId, p_proposal_ids: ids, p_rfq_id: rfqId });
}

export async function cancelPoRemainder(sellerId: string, poId: string, reason: string, requestId: string = newRequestId('cancel_po_remainder')) {
  return rpc<{ status: string; cancelled_quantity: number }>('erp_cancel_po_remainder', {
    p_seller_id: sellerId, p_po_id: poId, p_reason: reason, p_request_id: requestId,
  });
}

/** Shown when a suggestion is approved/ordered/closed: one readable line per result. */
export function describeApproval(r: ApproveResult, name: string): string {
  switch (r.result) {
    case 'approved': return `${name}: approved for ${r.quantity}`;
    case 'ordered': return `${name}: already ordered`;
    case 'changed': return `${name}: the numbers changed (${r.why ?? 'recalculated'}). Review the new suggestion.`;
    case 'not_needed': return `${name}: no longer needed. ${r.why ?? ''}`.trim();
    case 'needs_input': return `${name}: needs a quantity first. ${r.why ?? ''}`.trim();
    default: return `${name}: ${r.why ?? 'closed'}`;
  }
}
