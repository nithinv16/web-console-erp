/**
 * /api/mobile/orders/:id   (:id = sales order uuid, or the device order id sent on create)
 *
 * GET     the seller's sales order with its items.
 * PUT     { notes?, delivery_date?, status?: 'cancelled' } while the order is 'draft' or
 *         'confirmed' and not invoiced. Line edits are not supported (409).
 * DELETE  cancel (status 'cancelled') if not invoiced. Repeating it is a no-op.
 */
import { NextRequest } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { requireMobileUser } from '@/lib/services/mobile/auth'
import {
  READ_LIMIT,
  WRITE_LIMIT,
  dbErrorResponse,
  isClientId,
  limitMobile,
  mobileError,
  mobileJson,
  readJsonObject,
} from '@/lib/services/mobile/http'
import { findSalesOrder } from '@/lib/services/mobile/lookup'
import { parseOrderUpdate, type OrderUpdate } from '@/lib/services/mobile/mapping'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

const HEADER_COLUMNS =
  'id, so_number, reference_number, customer_id, order_date, delivery_date, status, subtotal, discount_amount, tax_amount, total_amount, notes, invoice_id, invoiced_at, created_at, updated_at'
const ITEM_COLUMNS =
  'id, product_id, description, hsn_code, unit, quantity, unit_price, discount_percentage, discount_amount, taxable_amount, tax_rate, tax_amount, total_amount, sort_order'
const EDITABLE_STATUSES = ['draft', 'confirmed']

interface OrderHeader {
  id: string
  status: string
  invoice_id: string | null
  [key: string]: unknown
}

function notFound() {
  return mobileError(404, 'NOT_FOUND', 'Order not found')
}

async function resolveId(params: Params['params']): Promise<string | null> {
  const { id } = await params
  const ref = decodeURIComponent(id || '')
  return isClientId(ref) ? ref : null
}

export async function GET(request: NextRequest, { params }: Params) {
  const auth = await requireMobileUser(request)
  if (!auth.ok) return auth.response
  const { supabase, userId } = auth.context

  const limited = await limitMobile('mobile:read', userId, READ_LIMIT, supabase)
  if (limited) return limited

  const ref = await resolveId(params)
  if (!ref) return notFound()

  const { data: order, error } = await findSalesOrder<OrderHeader>(supabase, userId, ref, HEADER_COLUMNS)
  if (error) return dbErrorResponse('mobile/orders/get', error, 'Order')
  if (!order) return notFound()

  const { data: items, error: itemsError } = await supabase
    .from('sales_order_items')
    .select(ITEM_COLUMNS)
    .eq('sales_order_id', order.id)
    .order('sort_order', { ascending: true })
  if (itemsError) return dbErrorResponse('mobile/orders/get', itemsError, 'Order')

  return mobileJson({ ...order, client_order_id: order.reference_number ?? null, items: items || [] })
}

/**
 * Conditional update: only rows still editable change, so a concurrent invoice conversion
 * or status change cannot be overwritten.
 */
async function applyPatch(
  supabase: SupabaseClient,
  userId: string,
  order: OrderHeader,
  patch: OrderUpdate,
  scope: string
) {
  if (order.invoice_id) {
    return mobileError(409, 'ORDER_INVOICED', 'This order has already been invoiced and cannot be changed')
  }
  if (!EDITABLE_STATUSES.includes(order.status)) {
    return mobileError(409, 'ORDER_NOT_EDITABLE', `Orders in status '${order.status}' cannot be changed`)
  }
  const { data, error } = await supabase
    .from('sales_orders')
    .update(patch)
    .eq('id', order.id)
    .eq('seller_id', userId)
    .in('status', EDITABLE_STATUSES)
    .is('invoice_id', null)
    .select('id, so_number, status, notes, delivery_date, total_amount, updated_at')
  if (error) return dbErrorResponse(scope, error, 'Order')
  const updated = (data as Array<Record<string, unknown>> | null)?.[0]
  if (!updated) {
    return mobileError(409, 'ORDER_NOT_EDITABLE', 'The order changed on the server and can no longer be edited')
  }
  return mobileJson(updated)
}

export async function PUT(request: NextRequest, { params }: Params) {
  const auth = await requireMobileUser(request)
  if (!auth.ok) return auth.response
  const { supabase, userId } = auth.context

  const limited = await limitMobile('mobile:write', userId, WRITE_LIMIT, supabase)
  if (limited) return limited

  const ref = await resolveId(params)
  if (!ref) return notFound()

  const parsed = await readJsonObject(request, 16 * 1024)
  if (!parsed.ok) return parsed.response
  const patch = parseOrderUpdate(parsed.body)
  if (!patch.ok) return mobileError(patch.status, patch.code, patch.message)

  const { data: order, error } = await findSalesOrder<OrderHeader>(
    supabase, userId, ref, 'id, status, invoice_id'
  )
  if (error) return dbErrorResponse('mobile/orders/put', error, 'Order')
  if (!order) return notFound()

  // Replayed cancel from the offline queue: already done.
  const onlyCancel = patch.value.status === 'cancelled' && Object.keys(patch.value).length === 1
  if (onlyCancel && order.status === 'cancelled' && !order.invoice_id) {
    return mobileJson({ id: order.id, status: 'cancelled' })
  }
  return applyPatch(supabase, userId, order, patch.value, 'mobile/orders/put')
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const auth = await requireMobileUser(request)
  if (!auth.ok) return auth.response
  const { supabase, userId } = auth.context

  const limited = await limitMobile('mobile:write', userId, WRITE_LIMIT, supabase)
  if (limited) return limited

  const ref = await resolveId(params)
  if (!ref) return notFound()

  const { data: order, error } = await findSalesOrder<OrderHeader>(
    supabase, userId, ref, 'id, status, invoice_id'
  )
  if (error) return dbErrorResponse('mobile/orders/delete', error, 'Order')
  if (!order) return notFound()

  if (order.status === 'cancelled' && !order.invoice_id) {
    return mobileJson({ id: order.id, status: 'cancelled' })
  }
  return applyPatch(supabase, userId, order, { status: 'cancelled' }, 'mobile/orders/delete')
}
