/**
 * Supplier claims and recovery (20261228000000_supplier_claims.sql). Reads go to the
 * tables (seller-only RLS plus an explicit seller filter); every change is a command.
 */
import { createClient } from '@/lib/supabase';
import { commandError } from '@/lib/repositories/erp-modules';
import { newRequestId } from '@/lib/services/erp-rpc';
import { fetchAllRows } from '@/lib/utils/fetch-all';

const db = () => createClient() as any;
const num = (v: unknown) => Number(v) || 0;

async function rpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(fn, args);
  if (error) {
    const e = commandError(error);
    e.message = e.message.replace(/^CLAIM_[A-Z_]+:\s*/, '');
    throw e;
  }
  return data as T;
}

export type ClaimReason = 'scheme' | 'damaged' | 'expired' | 'shortage' | 'rate_difference' | 'other';
export type ClaimStatus = 'draft' | 'submitted' | 'disputed' | 'approved' | 'rejected' | 'settled' | 'cancelled';
export type SettlementKind = 'credit' | 'cash' | 'replacement' | 'write_off';
export type ClaimSourceType = 'scheme' | 'lot' | 'adjustment' | 'po_item' | 'manual';

export const REASON_LABEL: Record<ClaimReason, string> = {
  scheme: 'Scheme share', damaged: 'Damaged goods', expired: 'Expired goods', shortage: 'Short supply',
  rate_difference: 'Rate difference', other: 'Other',
};
export const STATUS_LABEL: Record<ClaimStatus, string> = {
  draft: 'Draft', submitted: 'Sent, awaiting reply', disputed: 'Disputed', approved: 'Approved, to recover',
  rejected: 'Rejected', settled: 'Settled', cancelled: 'Withdrawn',
};
export const STATUS_COLOR: Record<ClaimStatus, 'default' | 'info' | 'warning' | 'success' | 'error'> = {
  draft: 'default', submitted: 'info', disputed: 'warning', approved: 'warning', rejected: 'error', settled: 'success', cancelled: 'default',
};
export const SETTLEMENT_LABEL: Record<SettlementKind, string> = {
  credit: 'Supplier credit note', cash: 'Money received', replacement: 'Replacement goods', write_off: 'Written off',
};

export interface ClaimRow {
  id: string;
  claim_number: string;
  supplier_id: string;
  supplier_name: string;
  reason: ClaimReason;
  status: ClaimStatus;
  claim_date: string;
  deadline: string | null;
  preferred_settlement: 'credit' | 'cash' | 'replacement' | null;
  assigned_to: string | null;
  supplier_reference: string | null;
  notes: string | null;
  evidence: string | null;
  requested_amount: number;
  approved_amount: number;
  disputed_amount: number;
  rejected_amount: number;
  recovered_amount: number;
  written_off_amount: number;
  submitted_at: string | null;
  closed_at: string | null;
  created_at: string;
  /** Approved and not yet recovered or written off. */
  to_recover: number;
  /** Claimed but not yet answered by the supplier. */
  undecided: number;
}

export interface ClaimLine {
  id: string;
  source_type: ClaimSourceType;
  source_id: string | null;
  product_id: string | null;
  description: string;
  quantity: number | null;
  requested_amount: number;
  approved_amount: number;
  disputed_amount: number;
  rejected_amount: number;
  recovered_amount: number;
  written_off_amount: number;
  replaced_quantity: number;
  sort_order: number;
}

export interface ClaimSettlement {
  id: string;
  kind: SettlementKind;
  amount: number;
  quantity: number | null;
  received_quantity: number | null;
  settled_on: string;
  method: string | null;
  reference: string | null;
  note: string | null;
  purchase_invoice_id: string | null;
  purchase_invoice_number: string | null;
  payment_id: string | null;
  lot_number: string | null;
  status: 'active' | 'reversed';
  reversed_at: string | null;
  reversal_reason: string | null;
  created_at: string;
}

export interface ClaimEvent {
  id: string;
  kind: string;
  amount: number | null;
  note: string | null;
  details: any;
  created_at: string;
}

export interface ClaimDetail extends ClaimRow {
  supplier: { id: string; name: string; phone: string | null; gst_number: string | null } | null;
  lines: ClaimLine[];
  settlements: ClaimSettlement[];
  events: ClaimEvent[];
}

export interface Entitlement {
  source_type: Exclude<ClaimSourceType, 'manual'>;
  source_id: string;
  supplier_id: string | null;
  supplier_name: string | null;
  product_id: string | null;
  description: string;
  source_date: string | null;
  eligible_units: number | null;
  eligible_amount: number;
  claimed_units: number;
  claimed_amount: number;
  remaining_units: number | null;
  remaining_amount: number;
  suggested_reason: ClaimReason;
}

export function mapClaimRow(r: any): ClaimRow {
  const row = {
    ...r,
    supplier_name: r.supplier?.name ?? r.supplier_name ?? 'Supplier',
    requested_amount: num(r.requested_amount), approved_amount: num(r.approved_amount),
    disputed_amount: num(r.disputed_amount), rejected_amount: num(r.rejected_amount),
    recovered_amount: num(r.recovered_amount), written_off_amount: num(r.written_off_amount),
  };
  return {
    ...row,
    to_recover: Math.max(0, round2(row.approved_amount - row.recovered_amount - row.written_off_amount)),
    undecided: ['draft', 'cancelled'].includes(r.status) ? 0
      : Math.max(0, round2(row.requested_amount - row.approved_amount - row.disputed_amount - row.rejected_amount)),
  };
}

export function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

/** Days past the deadline (positive) for a claim that is still open; null otherwise. */
export function daysOverdue(c: Pick<ClaimRow, 'deadline' | 'status'>, today: string): number | null {
  if (!c.deadline || ['settled', 'rejected', 'cancelled'].includes(c.status)) return null;
  const d = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${c.deadline}T00:00:00Z`)) / 86_400_000);
  return d > 0 ? d : null;
}

const CLAIM_COLUMNS = 'id, claim_number, supplier_id, reason, status, claim_date, deadline, preferred_settlement, assigned_to, '
  + 'supplier_reference, notes, evidence, requested_amount, approved_amount, disputed_amount, rejected_amount, recovered_amount, '
  + 'written_off_amount, submitted_at, closed_at, created_at';

export async function listClaims(sellerId: string): Promise<ClaimRow[]> {
  const rows = await fetchAllRows<any>(() => db()
    .from('supplier_claims')
    .select(`${CLAIM_COLUMNS}, supplier:suppliers(name)`)
    .eq('seller_id', sellerId)
    .order('claim_date', { ascending: false })
    .order('id'));
  return rows.map(mapClaimRow);
}

export async function getClaim(sellerId: string, id: string): Promise<ClaimDetail | null> {
  const { data, error } = await db()
    .from('supplier_claims')
    .select(`${CLAIM_COLUMNS}, supplier:suppliers(id, name, phone, gst_number), `
      + 'lines:supplier_claim_lines(*), settlements:supplier_claim_settlements(*, invoice:invoices(invoice_number)), '
      + 'events:supplier_claim_events(id, kind, amount, note, details, created_at)')
    .eq('seller_id', sellerId)
    .eq('id', id)
    .maybeSingle();
  if (error) throw commandError(error);
  if (!data) return null;
  const base = mapClaimRow(data);
  return {
    ...base,
    supplier: data.supplier ?? null,
    lines: (data.lines || [])
      .map((l: any) => ({
        ...l, quantity: l.quantity == null ? null : num(l.quantity), requested_amount: num(l.requested_amount),
        approved_amount: num(l.approved_amount), disputed_amount: num(l.disputed_amount), rejected_amount: num(l.rejected_amount),
        recovered_amount: num(l.recovered_amount), written_off_amount: num(l.written_off_amount), replaced_quantity: num(l.replaced_quantity),
      }))
      .sort((a: ClaimLine, b: ClaimLine) => a.sort_order - b.sort_order),
    settlements: (data.settlements || [])
      .map((s: any) => ({
        ...s, amount: num(s.amount), quantity: s.quantity == null ? null : num(s.quantity),
        received_quantity: s.received_quantity == null ? null : num(s.received_quantity),
        purchase_invoice_number: s.invoice?.invoice_number ?? null,
      }))
      .sort((a: ClaimSettlement, b: ClaimSettlement) => a.created_at.localeCompare(b.created_at)),
    events: (data.events || [])
      .map((e: any) => ({ ...e, amount: e.amount == null ? null : num(e.amount) }))
      .sort((a: ClaimEvent, b: ClaimEvent) => a.created_at.localeCompare(b.created_at)),
  };
}

export async function listEntitlements(sellerId: string, supplierId: string | null = null): Promise<Entitlement[]> {
  const rows = await rpc<any[]>('erp_supplier_claim_entitlements', { p_seller_id: sellerId, p_supplier_id: supplierId });
  return (rows || []).map((r) => ({
    ...r,
    eligible_units: r.eligible_units == null ? null : num(r.eligible_units),
    eligible_amount: num(r.eligible_amount), claimed_units: num(r.claimed_units), claimed_amount: num(r.claimed_amount),
    remaining_units: r.remaining_units == null ? null : num(r.remaining_units), remaining_amount: num(r.remaining_amount),
  }));
}

export interface ClaimLineInput {
  source_type: ClaimSourceType;
  source_id?: string | null;
  product_id?: string | null;
  description?: string | null;
  quantity?: number | null;
  amount: number;
}
export interface ClaimFields {
  supplier_id: string;
  reason: ClaimReason;
  claim_date?: string | null;
  deadline?: string | null;
  preferred_settlement?: 'credit' | 'cash' | 'replacement' | null;
  assigned_to?: string | null;
  notes?: string | null;
  evidence?: string | null;
}

export function saveClaim(sellerId: string, claimId: string | null, fields: ClaimFields, lines: ClaimLineInput[], requestId: string) {
  return rpc<{ claim_id: string; claim_number: string; requested_amount: number }>('erp_save_supplier_claim', {
    p_seller_id: sellerId, p_claim_id: claimId, p_fields: fields, p_lines: lines, p_request_id: requestId,
  });
}

export function submitClaim(sellerId: string, claimId: string, supplierReference: string | null, note: string | null) {
  return rpc('erp_submit_supplier_claim', { p_seller_id: sellerId, p_claim_id: claimId, p_supplier_reference: supplierReference, p_note: note });
}

export function recordDecision(sellerId: string, claimId: string,
  lines: { line_id: string; approved: number; disputed: number; rejected: number }[], supplierReference: string | null, note: string | null) {
  return rpc('erp_record_claim_decision', {
    p_seller_id: sellerId, p_claim_id: claimId, p_lines: lines, p_supplier_reference: supplierReference, p_note: note,
  });
}

export interface SettlementDetails {
  line_id?: string | null;
  settled_on?: string | null;
  method?: string | null;
  reference?: string | null;
  note?: string | null;
  purchase_invoice_id?: string | null;
  received_quantity?: number | null;
  accepted_quantity?: number | null;
  warehouse_id?: string | null;
  batch_number?: string | null;
  expiry_date?: string | null;
}

export function recordSettlement(sellerId: string, claimId: string, kind: SettlementKind, amount: number | null,
  details: SettlementDetails, requestId: string) {
  return rpc<{ settlement_id: string; amount: number; status: ClaimStatus }>('erp_record_claim_settlement', {
    p_seller_id: sellerId, p_claim_id: claimId, p_kind: kind, p_amount: amount, p_details: details, p_request_id: requestId,
  });
}

export function reverseSettlement(sellerId: string, settlementId: string, reason: string) {
  return rpc('erp_reverse_claim_settlement', { p_seller_id: sellerId, p_settlement_id: settlementId, p_reason: reason });
}

export function reopenClaim(sellerId: string, claimId: string, evidence: string) {
  return rpc('erp_reopen_supplier_claim', { p_seller_id: sellerId, p_claim_id: claimId, p_evidence: evidence });
}

export function cancelClaim(sellerId: string, claimId: string, reason: string | null) {
  return rpc('erp_cancel_supplier_claim', { p_seller_id: sellerId, p_claim_id: claimId, p_reason: reason });
}

export function addClaimNote(sellerId: string, claimId: string, kind: 'note' | 'evidence', text: string) {
  return rpc('erp_add_supplier_claim_note', { p_seller_id: sellerId, p_claim_id: claimId, p_kind: kind, p_text: text });
}

/** Open purchase bills of a supplier, for applying a supplier credit. */
export async function openPurchaseBills(sellerId: string, supplierId: string) {
  const { data, error } = await db()
    .from('invoices')
    .select('id, invoice_number, invoice_date, total_amount, balance_amount')
    .eq('seller_id', sellerId)
    .eq('supplier_id', supplierId)
    .eq('invoice_type', 'purchase')
    .is('reverses_invoice_id', null)
    .neq('status', 'cancelled')
    .gt('balance_amount', 0)
    .order('invoice_date');
  if (error) throw commandError(error);
  return (data || []).map((b: any) => ({ ...b, total_amount: num(b.total_amount), balance_amount: num(b.balance_amount) }));
}

/**
 * Spread a claim-level decision over its lines, oldest line first: approved, then
 * disputed, then rejected; whatever is left on a line stays undecided. Throws when the
 * three add up to more than was claimed.
 */
export function splitDecision(lines: Pick<ClaimLine, 'id' | 'requested_amount'>[], approved: number, disputed: number, rejected: number) {
  const total = round2(lines.reduce((s, l) => s + l.requested_amount, 0));
  const want = [approved, disputed, rejected].map((v) => round2(Math.max(0, v || 0)));
  if (round2(want[0] + want[1] + want[2]) > total + 0.004) {
    throw new Error(`Approved, disputed and rejected add up to more than the ₹${total} claimed`);
  }
  const left = [...want];
  return lines.map((l) => {
    let room = l.requested_amount;
    const out = [0, 1, 2].map((k) => {
      const take = round2(Math.min(left[k], room));
      left[k] = round2(left[k] - take);
      room = round2(room - take);
      return take;
    });
    return { line_id: l.id, approved: out[0], disputed: out[1], rejected: out[2] };
  });
}

export { newRequestId };
