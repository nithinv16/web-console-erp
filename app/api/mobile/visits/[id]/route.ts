/**
 * PUT /api/mobile/visits/:id   (:id = field_visits uuid, or the device visit id)
 *
 * Check-out and follow-up: { check_out_time | check_out_at, check_out_latitude |
 * check_out_lat, check_out_longitude | check_out_lng, accuracy?, notes?, outcome?,
 * purpose?, order_id? }. Check-in fields and the customer cannot be changed here.
 * 404 when the visit has not been created yet (the app retries after its create syncs).
 */
import { NextRequest } from 'next/server'
import { requireMobileUser } from '@/lib/services/mobile/auth'
import {
  WRITE_LIMIT,
  dbErrorResponse,
  isClientId,
  limitMobile,
  mobileError,
  mobileJson,
  readJsonObject,
} from '@/lib/services/mobile/http'
import { VISIT_COLUMNS, findSalesOrder, findVisit } from '@/lib/services/mobile/lookup'
import { parseVisitFields } from '@/lib/services/mobile/mapping'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

export async function PUT(request: NextRequest, { params }: Params) {
  const auth = await requireMobileUser(request)
  if (!auth.ok) return auth.response
  const { supabase, userId } = auth.context

  const limited = await limitMobile('mobile:write', userId, WRITE_LIMIT, supabase)
  if (limited) return limited

  const { id } = await params
  const ref = decodeURIComponent(id || '')
  if (!isClientId(ref)) return mobileError(404, 'NOT_FOUND', 'Visit not found')

  const parsed = await readJsonObject(request, 32 * 1024)
  if (!parsed.ok) return parsed.response
  const fields = parseVisitFields(parsed.body, 'update')
  if (!fields.ok) return mobileError(400, 'VALIDATION_ERROR', fields.message)

  const { order_ref: orderRef, ...columns } = fields.value
  const patch: Record<string, unknown> = { ...columns }
  if (orderRef === null) patch.order_id = null
  else if (orderRef) {
    const { data: order, error } = await findSalesOrder<{ id: string }>(supabase, userId, orderRef, 'id')
    if (error) return dbErrorResponse('mobile/visits/put', error, 'Visit')
    if (order) patch.order_id = order.id
  }
  if (Object.keys(patch).length === 0) {
    return mobileError(400, 'VALIDATION_ERROR', 'Nothing to update')
  }

  const { data: visit, error: findError } = await findVisit<{ id: string }>(supabase, userId, ref, 'id')
  if (findError) return dbErrorResponse('mobile/visits/put', findError, 'Visit')
  if (!visit) return mobileError(404, 'NOT_FOUND', 'Visit not found')

  const { data, error } = await supabase
    .from('field_visits')
    .update(patch)
    .eq('id', visit.id)
    .eq('seller_id', userId)
    .select(VISIT_COLUMNS)
    .maybeSingle()
  if (error) return dbErrorResponse('mobile/visits/put', error, 'Visit')
  if (!data) return mobileError(404, 'NOT_FOUND', 'Visit not found')

  return mobileJson(data)
}
