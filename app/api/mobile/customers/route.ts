/**
 * GET /api/mobile/customers?updated_since=ISO&limit=<=500&cursor=<id>
 *
 * The signed-in seller's customers for the field app's offline cache. Body: JSON array;
 * paging headers as in /api/mobile/products.
 */
import { NextRequest } from 'next/server'
import { requireMobileUser } from '@/lib/services/mobile/auth'
import {
  READ_LIMIT,
  dbErrorResponse,
  limitMobile,
  mobileError,
  mobileJson,
} from '@/lib/services/mobile/http'
import { applyListQuery, pageHeaders, parseListQuery } from '@/lib/services/mobile/mapping'

export const dynamic = 'force-dynamic'

const COLUMNS =
  'id, business_name, owner_name, phone_number, email, gst_number, state_code, address, updated_at'

export async function GET(request: NextRequest) {
  const auth = await requireMobileUser(request)
  if (!auth.ok) return auth.response
  const { supabase, userId } = auth.context

  const limited = await limitMobile('mobile:read', userId, READ_LIMIT, supabase)
  if (limited) return limited

  const list = parseListQuery(new URL(request.url))
  if (!list.ok) return mobileError(400, 'VALIDATION_ERROR', list.message)

  const serverTime = new Date().toISOString()
  const { data, error } = await applyListQuery(
    supabase.from('customers').select(COLUMNS).eq('seller_id', userId),
    list.value
  )
  if (error) return dbErrorResponse('mobile/customers', error, 'Request')

  const rows = (data as unknown as Array<Record<string, unknown>>) || []
  return mobileJson(rows, 200, pageHeaders(rows, list.value, serverTime))
}
