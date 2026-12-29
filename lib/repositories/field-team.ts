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
    e.message = e.message.replace(/^(MEMBER_[A-Z_]+|ROUTE_[A-Z_]+|STOP_[A-Z_]+):\s*/, '');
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
}

export interface RepDay {
  member: { id: string; name: string; role: MemberRole };
  date: string;
  location_mode: LocationMode;
  route: { id: string; name: string | null; status: 'planned' | 'started' | 'finished'; collection_target: number; started_at: string | null; finished_at: string | null; notes: string | null } | null;
  stops: RepStop[];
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
    })),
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
    routes: (r.routes || []).map((x: any) => ({ ...x, collection_target: num(x.collection_target) })),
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
