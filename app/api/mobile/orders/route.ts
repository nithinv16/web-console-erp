/**
 * POST /api/mobile/orders
 *
 * A field order becomes a confirmed sales order through erp_create_sales_order (one
 * transaction: number allocation, lines, totals). Idempotent: the device order id is the
 * request id, so the offline queue can retry the same order any number of times and gets
 * the same sales order back. The device id is also stored as reference_number so
 * GET/PUT/DELETE /api/mobile/orders/:id can address the order by it.
 *
 * Body (CartScreen): { id, customerId, orderDate?, deliveryDate?, notes?,
 *   items: [{ productId, productName?, quantity, price?, unit?, hsnCode?, discount_percentage? }] }
 * Response: { id, so_number, total_amount, status, client_order_id }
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
import { parseOrderCreate } from '@/lib/services/mobile/mapping'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const auth = await requireMobileUser(request)
  if (!auth.ok) return auth.response
  const { supabase, userId } = auth.context

  const limited = await limitMobile('mobile:write', userId, WRITE_LIMIT, supabase)
  if (limited) return limited

  const parsed = await readJsonObject(request, 256 * 1024)
  if (!parsed.ok) return parsed.response
  const order = parseOrderCreate(parsed.body)
  if (!order.ok) return mobileError(400, 'VALIDATION_ERROR', order.message)
  const o = order.value

  const { data, error } = await supabase.rpc('erp_create_sales_order', {
    p_seller_id: userId,
    p_lines: o.lines,
    p_customer_id: o.customerId,
    p_status: 'confirmed',
    p_order_date: o.orderDate,
    p_delivery_date: o.deliveryDate,
    p_reference_number: o.clientOrderId,
    p_notes: o.notes,
    p_created_offline_at: o.createdOfflineAt,
    p_created_by: userId,
    // Stable per device order: retries replay instead of creating a duplicate.
    p_request_id: `mobile-order:${o.clientOrderId}`,
  })
  if (error) return dbErrorResponse('mobile/orders', error, 'Order')

  const result = (data || {}) as Record<string, unknown>
  if (typeof result.sales_order_id !== 'string') {
    console.error('[mobile/orders] unexpected command result shape')
    return mobileError(500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.')
  }
  return mobileJson(
    {
      id: result.sales_order_id,
      so_number: result.so_number ?? null,
      total_amount: result.total_amount ?? null,
      status: result.status ?? 'confirmed',
      client_order_id: o.clientOrderId,
    },
    result.idempotent_replay === true ? 200 : 201
  )
}
