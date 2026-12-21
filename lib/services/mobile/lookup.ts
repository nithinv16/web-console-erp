/**
 * Resolve records the mobile app refers to by its own device-generated ids.
 *
 * - Sales orders: POST /api/mobile/orders stores the device order id in
 *   sales_orders.reference_number, so GET/PUT/DELETE /api/mobile/orders/:id accept either
 *   the server uuid or that device id.
 * - Visits: field_visits.client_visit_id is the device visit id.
 *
 * Every lookup is filtered by seller_id explicitly as well as by RLS.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { isUuid } from './ids'
import { escapeOrValue } from '@/lib/utils/postgrest'

/** Columns returned to the app for a visit. */
export const VISIT_COLUMNS =
  'id, client_visit_id, customer_id, check_in_at, check_out_at, check_in_lat, check_in_lng, check_out_lat, check_out_lng, accuracy_m, purpose, notes, outcome, order_id, created_at, updated_at'

export async function findSalesOrder<T = Record<string, unknown>>(
  supabase: SupabaseClient,
  sellerId: string,
  ref: string,
  columns: string
): Promise<{ data: T | null; error: { code?: string } | null }> {
  let query = supabase.from('sales_orders').select(columns).eq('seller_id', sellerId)
  // ref is validated (uuid or [A-Za-z0-9_.:-]); a uuid is safe inside the or() expression.
  query = isUuid(ref)
    ? query.or(`id.eq.${escapeOrValue(ref)},reference_number.eq.${escapeOrValue(ref)}`)
    : query.eq('reference_number', ref)
  const { data, error } = await query
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  return { data: (data as T | null) ?? null, error: error ?? null }
}

export async function findVisit<T = Record<string, unknown>>(
  supabase: SupabaseClient,
  sellerId: string,
  ref: string,
  columns: string
): Promise<{ data: T | null; error: { code?: string } | null }> {
  let query = supabase.from('field_visits').select(columns).eq('seller_id', sellerId)
  query = isUuid(ref)
    ? query.or(`id.eq.${escapeOrValue(ref)},client_visit_id.eq.${escapeOrValue(ref)}`)
    : query.eq('client_visit_id', ref)
  const { data, error } = await query.limit(1).maybeSingle()
  return { data: (data as T | null) ?? null, error: error ?? null }
}
