/**
 * Field team (20270103000000_field_reps.sql): staff, routes, rep visits.
 * Every call is a command or a read function: reps have no direct table access, and the
 * owner/supervisor views go through erp_team_* so a supervisor (not the owner) sees the
 * same thing.
 */
import { createClient } from '@/lib/supabase';
import { commandError } from '@/lib/repositories/erp-modules';

const db = () => createClient() as any;

async function rpc<T = any>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().rpc(fn, args);
  if (error) {
    const e = commandError(error) as Error & { code?: string };
    e.message = e.message.replace(/^(MEMBER_[A-Z_]+|ROUTE_[A-Z_]+|STOP_[A-Z_]+|REP_[A-Z_]+|HANDOVER_[A-Z_]+):\s*/, '');
    e.code = error.code;
    throw e;
  }
  return data as T;
}

export type MemberRole = 'rep' | 'supervisor';
export type MemberStatus = 'invited' | 'active' | 'disabled';
export type LocationMode = 'required' | 'ask' | 'off';

export const LOCATION_LABEL: Record<LocationMode, string> = {
  required: 'Required: visits without GPS go to a supervisor',
  ask: 'Ask: without GPS the rep says why (manual check-in)',
  off: 'Off: no location is recorded',
};

export interface TeamMember {
  id: string;
  name: string;
  phone: string;
  role: MemberRole;
  status: MemberStatus;
  employee_id: string | null;
  activated_at: string | null;
}

export interface Team {
  member_id: string;
  seller_id: string;
  business_name: string | null;
  display_name: string;
  role: MemberRole;
}

export interface StopCredit {
  amount_due: number;
  overdue: number;
  available: number | null;
  credit_limit: number | null;
  blocked_reason: string | null;
}

export interface RepStop {
  stop_id: string;
  sequence: number;
  status: 'pending' | 'visited' | 'skipped';
  window_start: string | null;
  window_end: string | null;
  skip_reason: string | null;
  customer: { id: string; name: string; owner: string | null; phone: string | null; address: string | null; latitude: number | null; longitude: number | null };
  credit: StopCredit | null;
  visits: { visit_id: string; client_visit_id: string; check_in_at: string; check_out_at: string | null; outcome: string | null }[];
  orders: { id: string; so_number: string; total: number; status: string; held: boolean }[];
  collections: { id: string; receipt_number: string; amount: number; method: string | null }[];
}

export interface RepDay {
  member: { id: string; name: string; role: MemberRole };
  date: string;
  location_mode: LocationMode;
  route: { id: string; name: string | null; status: 'planned' | 'started' | 'finished'; collection_target: number; started_at: string | null; finished_at: string | null; notes: string | null } | null;
  stops: RepStop[];
  totals: { booked: number; collected: Record<string, number> };
}

export interface TeamStop {
  stop_id: string;
  sequence: number;
  status: 'pending' | 'visited' | 'skipped' | 'reassigned';
  customer_id: string;
  customer_name: string;
  window_start: string | null;
  window_end: string | null;
  skip_reason: string | null;
  moved_to: string | null;
  visit: { check_in_at: string; check_out_at: string | null; outcome: string | null; location_source: string | null; manual_location_reason: string | null } | null;
  booked: number;
  held_orders: number;
  collected: number;
}

export interface TeamRoute {
  id: string;
  member_id: string;
  member_name: string;
  name: string | null;
  status: 'planned' | 'started' | 'finished';
  collection_target: number;
  started_at: string | null;
  finished_at: string | null;
  notes: string | null;
  stops: TeamStop[];
}

export interface VisitConflict {
  id: string;
  member_name: string;
  customer_name: string | null;
  reason: string;
  message: string;
  check_in_at: string | null;
  outcome: string | null;
  created_at: string;
}

export interface TeamDay {
  date: string;
  location_mode: LocationMode;
  routes: TeamRoute[];
  conflicts: VisitConflict[];
}

const num = (v: unknown) => Number(v) || 0;
const numOrNull = (v: unknown) => (v === null || v === undefined ? null : Number(v));

export function toRepDay(r: any): RepDay {
  return {
    ...r,
    route: r.route ? { ...r.route, collection_target: num(r.route.collection_target) } : null,
    stops: (r.stops || []).map((s: any) => ({
      ...s,
      credit: s.credit
        ? {
            amount_due: num(s.credit.amount_due), overdue: num(s.credit.overdue), available: numOrNull(s.credit.available),
            credit_limit: numOrNull(s.credit.credit_limit), blocked_reason: s.credit.blocked_reason ?? null,
          }
        : null,
      visits: s.visits || [],
      orders: (s.orders || []).map((o: any) => ({ ...o, total: num(o.total) })),
      collections: (s.collections || []).map((c: any) => ({ ...c, amount: num(c.amount) })),
    })),
    totals: {
      booked: num(r.totals?.booked),
      collected: Object.fromEntries(Object.entries(r.totals?.collected || {}).map(([k, v]) => [k, num(v)])),
    },
  };
}

/* ---------------------------------------------------------------- sign-in */

export async function staffPhoneStatus(phone: string): Promise<'staff' | 'none'> {
  return (await rpc<string>('erp_staff_phone_status', { p_phone: phone })) === 'staff' ? 'staff' : 'none';
}

export async function claimStaffInvites(): Promise<Team[]> {
  return (await rpc<Team[]>('erp_claim_staff_invites', {})) || [];
}

export async function myTeams(): Promise<Team[]> {
  return (await rpc<Team[]>('erp_my_teams', {})) || [];
}

/* ---------------------------------------------------------------- team (owner) */

export async function teamMembers(sellerId: string): Promise<TeamMember[]> {
  return (await rpc<TeamMember[]>('erp_team_members', { p_seller_id: sellerId })) || [];
}

export async function saveMember(sellerId: string, input: { id?: string | null; employeeId?: string | null; name: string; phone: string; role: MemberRole }) {
  return rpc<{ member_id: string; status: MemberStatus }>('erp_save_member', {
    p_seller_id: sellerId, p_id: input.id ?? null, p_employee_id: input.employeeId ?? null,
    p_display_name: input.name, p_phone: input.phone, p_role: input.role,
  });
}

export async function setMemberAccess(sellerId: string, memberId: string, enabled: boolean) {
  return rpc<{ member_id: string; status: MemberStatus }>('erp_set_member_access', { p_seller_id: sellerId, p_id: memberId, p_enabled: enabled });
}

export async function getLocationMode(sellerId: string): Promise<LocationMode> {
  const { data, error } = await db().from('field_settings').select('location_mode').eq('seller_id', sellerId).maybeSingle();
  if (error) throw commandError(error);
  return (data?.location_mode as LocationMode) || 'ask';
}

export async function setLocationMode(sellerId: string, mode: LocationMode) {
  return rpc('erp_set_field_settings', { p_seller_id: sellerId, p_location_mode: mode });
}

/* ---------------------------------------------------------------- routes (owner or supervisor) */

export async function teamDay(sellerId: string, date: string): Promise<TeamDay> {
  const r = await rpc<any>('erp_team_day', { p_seller_id: sellerId, p_date: date });
  return {
    date: r.date, location_mode: r.location_mode,
    routes: (r.routes || []).map((x: any) => ({
      ...x,
      collection_target: num(x.collection_target),
      stops: (x.stops || []).map((s: any) => ({ ...s, booked: num(s.booked), held_orders: num(s.held_orders), collected: num(s.collected) })),
    })),
    conflicts: r.conflicts || [],
  };
}

export async function teamCustomers(sellerId: string, search: string) {
  return (await rpc<{ id: string; name: string; phone: string | null; address: string | null }[]>('erp_team_customers', {
    p_seller_id: sellerId, p_search: search || null, p_limit: 50,
  })) || [];
}

export interface StopInput { customer_id: string; window_start?: string | null; window_end?: string | null }

export async function saveRoute(sellerId: string, input: {
  routeId?: string | null; memberId: string; date: string; name?: string | null; collectionTarget?: number; stops: StopInput[]; notes?: string | null;
}) {
  return rpc<{ route_id: string; stops: number }>('erp_save_rep_route', {
    p_seller_id: sellerId, p_route_id: input.routeId ?? null, p_member_id: input.memberId, p_route_date: input.date,
    p_name: input.name ?? null, p_collection_target: input.collectionTarget ?? 0, p_stops: input.stops, p_notes: input.notes ?? null,
  });
}

export async function reassignStop(sellerId: string, stopId: string, toMemberId: string, note?: string | null) {
  return rpc<{ stop_id: string; route_id: string }>('erp_reassign_rep_stop', { p_seller_id: sellerId, p_stop_id: stopId, p_to_member_id: toMemberId, p_note: note ?? null });
}

export async function cancelRoute(sellerId: string, routeId: string, reason: string) {
  return rpc('erp_cancel_rep_route', { p_seller_id: sellerId, p_route_id: routeId, p_reason: reason });
}

export async function resolveConflict(sellerId: string, conflictId: string, decision: 'accept' | 'reject', note: string) {
  return rpc('erp_resolve_visit_conflict', { p_seller_id: sellerId, p_conflict_id: conflictId, p_decision: decision, p_note: note });
}

/* ---------------------------------------------------------------- rep */

export async function repDay(sellerId: string, date?: string | null): Promise<RepDay> {
  return toRepDay(await rpc<any>('erp_rep_day', { p_seller_id: sellerId, p_date: date ?? null }));
}

export async function startDay(sellerId: string, routeId: string) {
  return rpc('erp_rep_start_day', { p_seller_id: sellerId, p_route_id: routeId });
}

export async function finishDay(sellerId: string, routeId: string, note?: string | null) {
  return rpc<{ status: string; not_visited?: number }>('erp_rep_finish_day', { p_seller_id: sellerId, p_route_id: routeId, p_note: note ?? null });
}

export async function skipStop(sellerId: string, stopId: string, reason: string) {
  return rpc('erp_rep_skip_stop', { p_seller_id: sellerId, p_stop_id: stopId, p_reason: reason });
}

export interface VisitPayload {
  client_visit_id: string;
  stop_id: string;
  check_in_at: string;
  check_out_at?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  accuracy_m?: number | null;
  manual_location_reason?: string | null;
  purpose?: string | null;
  outcome?: string | null;
  notes?: string | null;
}

export interface VisitResult {
  visit_id?: string;
  replay?: boolean;
  location_source?: string;
  conflict?: boolean;
  conflict_id?: string;
  reason?: string;
  message?: string;
  status?: string;
}

export async function recordVisit(sellerId: string, visit: VisitPayload): Promise<VisitResult> {
  return rpc<VisitResult>('erp_rep_record_visit', { p_seller_id: sellerId, p_visit: visit });
}

/* ---------------------------------------------------------------- rep orders and collections (step 2) */

export interface CatalogueProduct {
  id: string;
  name: string;
  unit: string | null;
  mrp: number | null;
  tax_rate: number;
  tax_inclusive: boolean | null;
  stock: number | null;
  /** The shop's rate for one unit. */
  price: number;
  /** Lower rates from a quantity up (same price list). */
  slabs: { min_quantity: number; price: number }[];
}

export interface ShopOffer { id: string; name: string; kind: string; buy_quantity: number | null; free_quantity: number | null; min_amount: number | null; discount_percent: number | null; valid_to: string | null }

export interface Catalogue {
  products: CatalogueProduct[];
  offers: ShopOffer[];
  credit: { amount_due: number; available: number | null; blocked_reason: string | null } | null;
}

export async function repCatalogue(sellerId: string, stopId: string, search: string): Promise<Catalogue> {
  const r = await rpc<any>('erp_rep_catalogue', { p_seller_id: sellerId, p_stop_id: stopId, p_search: search || null, p_limit: 40 });
  return {
    products: (r.products || []).map((p: any) => ({
      ...p, price: num(p.price), mrp: numOrNull(p.mrp), stock: numOrNull(p.stock), tax_rate: num(p.tax_rate),
      slabs: (p.slabs || []).map((s: any) => ({ min_quantity: num(s.min_quantity), price: num(s.price) })),
    })),
    offers: r.offers || [],
    credit: r.credit ? { amount_due: num(r.credit.amount_due), available: numOrNull(r.credit.available), blocked_reason: r.credit.blocked_reason ?? null } : null,
  };
}

/** What the server will charge for this quantity: the highest slab reached, else the base rate. */
export function rateFor(p: Pick<CatalogueProduct, 'price' | 'slabs'>, quantity: number): number {
  let rate = p.price;
  let reached = -1;
  for (const s of p.slabs) {
    if (s.min_quantity > quantity + 1e-9) continue;
    if (s.min_quantity > reached || (s.min_quantity === reached && s.price < rate)) {
      rate = s.price;
      reached = s.min_quantity;
    }
  }
  return rate;
}

export interface OrderResult { sales_order_id: string; so_number: string; status: string; total_amount: number; held: boolean; idempotent_replay?: boolean }

export async function placeRepOrder(sellerId: string, input: {
  stopId: string; lines: { product_id: string; quantity: number }[]; notes?: string | null; holdForReview?: boolean; reviewNote?: string | null; requestId: string;
}): Promise<OrderResult> {
  const r = await rpc<any>('erp_rep_place_order', {
    p_seller_id: sellerId, p_stop_id: input.stopId, p_lines: input.lines, p_notes: input.notes ?? null,
    p_hold_for_review: input.holdForReview ?? false, p_review_note: input.reviewNote ?? null, p_request_id: input.requestId,
  });
  return { ...r, total_amount: num(r.total_amount) };
}

export interface CollectResult { receipt_id: string; receipt_number: string; amount: number; collected_by?: string; allocations: { invoice_number: string; amount: number; balance_after: number }[]; idempotent_replay?: boolean }

export async function repCollect(sellerId: string, input: { stopId: string; amount: number; method: 'cash' | 'upi' | 'cheque'; reference?: string | null; notes?: string | null; requestId: string }): Promise<CollectResult> {
  const r = await rpc<any>('erp_rep_collect', {
    p_seller_id: sellerId, p_stop_id: input.stopId, p_amount: input.amount, p_method: input.method,
    p_reference: input.reference ?? null, p_notes: input.notes ?? null, p_request_id: input.requestId,
  });
  return { ...r, amount: num(r.amount), allocations: (r.allocations || []).map((a: any) => ({ ...a, amount: num(a.amount), balance_after: num(a.balance_after) })) };
}

/** A credit refusal from the order command ("CREDIT_LIMIT: ..."), with the reason text. */
export function creditRefusal(message: string): string | null {
  const m = /CREDIT_(LIMIT|HOLD|OVERDUE):\s*([\s\S]*)$/.exec(message || '');
  return m ? m[2].trim() : null;
}

/* ---------------------------------------------------------------- cash handover and reports (step 3) */

export interface CustodyReceipt { receipt_id: string; receipt_number: string; amount: number; method: string; customer: string | null; date: string }

export interface Custody {
  cash: number;
  cheque: number;
  cheque_count: number;
  upi_today: number;
  shortage_open: number;
  receipts: CustodyReceipt[];
}

export interface HandoverEvent { action: 'recorded' | 'paid' | 'salary_deduction' | 'write_off'; amount: number; note: string | null; evidence: string | null; at: string }

export interface Handover {
  id: string;
  member_id: string;
  member_name: string;
  created_at: string;
  cash_expected: number;
  cash_counted: number;
  cheques_amount: number;
  cheques_count: number;
  difference: number;
  shortage_open: number;
  status: 'settled' | 'short';
  note: string | null;
  settled_at: string | null;
  events: HandoverEvent[];
}

function toCustody(r: any): Custody {
  return {
    cash: num(r?.cash), cheque: num(r?.cheque), cheque_count: num(r?.cheque_count), upi_today: num(r?.upi_today), shortage_open: num(r?.shortage_open),
    receipts: (r?.receipts || []).map((x: any) => ({ ...x, amount: num(x.amount) })),
  };
}

function toHandover(h: any): Handover {
  return {
    ...h, cash_expected: num(h.cash_expected), cash_counted: num(h.cash_counted), cheques_amount: num(h.cheques_amount), cheques_count: num(h.cheques_count),
    difference: num(h.difference), shortage_open: num(h.shortage_open), events: (h.events || []).map((e: any) => ({ ...e, amount: num(e.amount) })),
  };
}

export async function repCash(sellerId: string): Promise<Custody & { handovers: Handover[] }> {
  const r = await rpc<any>('erp_rep_cash', { p_seller_id: sellerId });
  return { ...toCustody(r), handovers: (r.handovers || []).map(toHandover) };
}

export async function teamCash(sellerId: string): Promise<{ members: (Custody & { member_id: string; name: string; status: MemberStatus })[]; handovers: Handover[] }> {
  const r = await rpc<any>('erp_team_cash', { p_seller_id: sellerId });
  return {
    members: (r.members || []).map((m: any) => ({ ...toCustody(m), member_id: m.member_id, name: m.name, status: m.status })),
    handovers: (r.handovers || []).map(toHandover),
  };
}

export async function recordHandover(sellerId: string, input: { memberId: string; cashCounted: number; chequesReceived: boolean; note?: string | null; requestId: string }) {
  const r = await rpc<any>('erp_record_handover', {
    p_seller_id: sellerId, p_member_id: input.memberId, p_cash_counted: input.cashCounted, p_cheques_received: input.chequesReceived,
    p_note: input.note ?? null, p_request_id: input.requestId,
  });
  return { ...r, cash_expected: num(r.cash_expected), difference: num(r.difference), shortage_open: num(r.shortage_open) } as {
    handover_id: string; status: 'settled' | 'short'; cash_expected: number; difference: number; shortage_open: number;
  };
}

export async function resolveShortage(sellerId: string, input: {
  handoverId: string; action: 'paid' | 'salary_deduction' | 'write_off'; amount?: number | null; note: string; evidence?: string | null; requestId: string;
}) {
  return rpc<{ shortage_open: number; status: string }>('erp_resolve_handover_shortage', {
    p_seller_id: sellerId, p_handover_id: input.handoverId, p_action: input.action, p_amount: input.amount ?? null,
    p_note: input.note, p_evidence: input.evidence ?? null, p_request_id: input.requestId,
  });
}

export interface RepReportRow {
  member_id: string; name: string; status: MemberStatus;
  assigned_stops: number; visits: number; visited_shops: number; ordering_shops: number; conversion: number | null;
  orders: number; held_orders: number; booked: number; delivered: number; returns: number;
  collected: Record<string, number>; collected_total: number; handed_cash: number; handed_cheques: number;
  cash_in_hand: number; shortage_open: number;
}

export async function fieldReport(sellerId: string, from: string, to: string): Promise<{ members: RepReportRow[]; unassigned: { visits: number; visited_shops: number } }> {
  const r = await rpc<any>('erp_field_report', { p_seller_id: sellerId, p_from: from, p_to: to });
  const numeric = ['assigned_stops', 'visits', 'visited_shops', 'ordering_shops', 'orders', 'held_orders', 'booked', 'delivered', 'returns',
    'collected_total', 'handed_cash', 'handed_cheques', 'cash_in_hand', 'shortage_open'];
  return {
    members: (r.members || []).map((m: any) => ({
      ...m, ...Object.fromEntries(numeric.map((k) => [k, num(m[k])])),
      conversion: m.conversion === null || m.conversion === undefined ? null : Number(m.conversion),
      collected: Object.fromEntries(Object.entries(m.collected || {}).map(([k, v]) => [k, num(v)])),
    })),
    unassigned: { visits: num(r.unassigned?.visits), visited_shops: num(r.unassigned?.visited_shops) },
  };
}
