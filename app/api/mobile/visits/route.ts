/**
 * POST /api/mobile/visits — record (or replay) a field visit check-in.
 *
 * Upserts field_visits by (seller_id, client_visit_id), so the offline queue can retry
 * the same visit safely. Only the fields present in the body are written, so replaying a
 * check-in after the check-out synced does not clear the check-out.
 *
 * Body (VisitCheckInScreen via syncService): { client_visit_id, customer_id,
 *   check_in_time, check_in_latitude, check_in_longitude, accuracy?, purpose?, notes?,
 *   outcome?, order_id? }  (column names check_in_at / check_in_lat / ... also accepted;
 *   order_id may be a sales order uuid or the device order id).
 */
import { NextRequest } from 'next/server'
import { requireMobileUser } from '@/lib/services/mobile/auth'
import {
  WRITE_LIMIT,
  dbErrorResponse,
  limitMobile,
  mobileError,
  mobileJson,
  readJsonObject,
} from '@/lib/services/mobile/http'
import { VISIT_COLUMNS, findSalesOrder } from '@/lib/services/mobile/lookup'
import { parseClientVisitId, parseVisitFields } from '@/lib/services/mobile/mapping'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const auth = await requireMobileUser(request)
  if (!auth.ok) return auth.response
  const { supabase, userId } = auth.context

  const limited = await limitMobile('mobile:write', userId, WRITE_LIMIT, supabase)
  if (limited) return limited

  const parsed = await readJsonObject(request, 32 * 1024)
  if (!parsed.ok) return parsed.response

  const clientVisitId = parseClientVisitId(parsed.body)
  if (!clientVisitId) {
    return mobileError(400, 'VALIDATION_ERROR', 'client_visit_id (the visit id generated on the device) is required')
  }
  const fields = parseVisitFields(parsed.body, 'create')
  if (!fields.ok) return mobileError(400, 'VALIDATION_ERROR', fields.message)

  const { order_ref: orderRef, ...columns } = fields.value
  const row: Record<string, unknown> = { ...columns, seller_id: userId, client_visit_id: clientVisitId }
  if (orderRef === null) row.order_id = null
  else if (orderRef) {
    const { data: order, error } = await findSalesOrder<{ id: string }>(supabase, userId, orderRef, 'id')
    if (error) return dbErrorResponse('mobile/visits', error, 'Visit')
    // An order that has not synced yet is simply not linked; the link can be set later.
    if (order) row.order_id = order.id
  }

  const { data, error } = await supabase
    .from('field_visits')
    .upsert(row, { onConflict: 'seller_id,client_visit_id' })
    .select(VISIT_COLUMNS)
    .single()
  if (error) return dbErrorResponse('mobile/visits', error, 'Visit')

  return mobileJson(data)
}
