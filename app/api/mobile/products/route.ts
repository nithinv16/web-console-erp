/**
 * GET /api/mobile/products?updated_since=ISO&limit=<=500&cursor=<id>
 *
 * The signed-in seller's catalogue for the field app's offline cache. Body: JSON array.
 * Paging: when a full page is returned, `X-Next-Cursor` holds the cursor for the next
 * page; `X-Server-Time` is the time to send as `updated_since` on the next incremental sync.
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

const BASE_COLUMNS =
  'id, name, price, mrp, unit, hsn_code, tax_rate, tax_inclusive, barcode, stock_available, category, status, updated_at'

export async function GET(request: NextRequest) {
  const auth = await requireMobileUser(request)
  if (!auth.ok) return auth.response
  const { supabase, userId } = auth.context

  const limited = await limitMobile('mobile:read', userId, READ_LIMIT, supabase)
  if (limited) return limited

  const list = parseListQuery(new URL(request.url))
  if (!list.ok) return mobileError(400, 'VALIDATION_ERROR', list.message)

  const serverTime = new Date().toISOString()
  const run = (columns: string) =>
    applyListQuery(supabase.from('products').select(columns).eq('seller_id', userId), list.value)

  // products.image_url exists in the deployed marketplace schema but is not created by our
  // migrations; fall back without it rather than failing the whole sync.
  let { data, error } = await run(`${BASE_COLUMNS}, image_url`)
  if (error?.code === '42703') ({ data, error } = await run(BASE_COLUMNS))
  if (error) return dbErrorResponse('mobile/products', error, 'Request')

  const rows = ((data as unknown as Array<Record<string, unknown>>) || []).map(row => ({
    image_url: null,
    ...row,
  }))
  return mobileJson(rows, 200, pageHeaders(rows, list.value, serverTime))
}
