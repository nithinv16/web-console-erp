/**
 * Request parsing / payload mapping for app/api/mobile/*.
 *
 * The mobile app's offline queue (mobile-app/src/services/syncService.ts) sends the
 * payloads its screens build, in camelCase or snake_case depending on the screen
 * (CartScreen: `customerId`, `items[].productId`; VisitCheckInScreen: `check_in_time`,
 * `check_in_latitude`). The server accepts both spellings and maps them onto the real
 * columns here, so older app builds keep syncing.
 */
import { isClientId, isUuid } from './ids'

type Body = Record<string, unknown>
export type Parsed<T> = { ok: true; value: T } | { ok: false; message: string }

const fail = (message: string): { ok: false; message: string } => ({ ok: false, message })

/** First key of `keys` present (not undefined) in `body`. */
function pick(body: Body, ...keys: string[]): unknown {
  for (const key of keys) {
    if (body[key] !== undefined) return body[key]
  }
  return undefined
}

function has(body: Body, ...keys: string[]): boolean {
  return keys.some(key => body[key] !== undefined)
}

// ---------------------------------------------------------------------------
// Lists: ?updated_since=ISO&limit<=500&cursor=<last id>
// ---------------------------------------------------------------------------

export interface ListQuery {
  limit: number
  updatedSince: string | null
  cursor: string | null
}

export const MAX_PAGE = 500
const DEFAULT_PAGE = 200

/**
 * Keyset pagination on `id` (uuid order). `updated_since` is a plain filter, so a client
 * doing incremental sync should send the X-Server-Time of its previous full pass.
 */
export function parseListQuery(url: URL): Parsed<ListQuery> {
  const rawLimit = url.searchParams.get('limit')
  let limit = DEFAULT_PAGE
  if (rawLimit !== null) {
    const n = Number(rawLimit)
    if (!Number.isInteger(n) || n < 1) return fail('limit must be a positive integer')
    limit = Math.min(n, MAX_PAGE)
  }
  const rawSince = url.searchParams.get('updated_since')
  let updatedSince: string | null = null
  if (rawSince) {
    const iso = toIsoTimestamp(rawSince)
    if (!iso) return fail('updated_since must be an ISO 8601 timestamp')
    updatedSince = iso
  }
  const cursor = url.searchParams.get('cursor')
  if (cursor && !isUuid(cursor)) return fail('cursor is invalid')
  return { ok: true, value: { limit, updatedSince, cursor: cursor || null } }
}

/** Apply seller-independent list filters to a PostgREST query builder. */
export function applyListQuery<Q>(query: Q, list: ListQuery): Q {
  let q: any = query
  if (list.updatedSince) q = q.gte('updated_at', list.updatedSince)
  if (list.cursor) q = q.gt('id', list.cursor)
  return q.order('id', { ascending: true }).limit(list.limit) as Q
}

export function pageHeaders(rows: ReadonlyArray<object>, list: ListQuery, serverTime: string) {
  const headers: Record<string, string> = { 'X-Server-Time': serverTime }
  const lastId = (rows[rows.length - 1] as { id?: unknown } | undefined)?.id
  if (rows.length === list.limit && typeof lastId === 'string') {
    headers['X-Next-Cursor'] = lastId
  }
  return headers
}

// ---------------------------------------------------------------------------
// Scalars
// ---------------------------------------------------------------------------

const MIN_TS = Date.UTC(2000, 0, 1)

/** ISO timestamp, or null when absent/invalid. Rejects dates before 2000 or > 1 day ahead. */
export function toIsoTimestamp(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  if (typeof value === 'string' && (value.length < 10 || value.length > 40)) return null
  const t = new Date(value).getTime()
  if (!Number.isFinite(t) || t < MIN_TS || t > Date.now() + 86_400_000) return null
  return new Date(t).toISOString()
}

const IST_OFFSET_MS = 330 * 60_000

/**
 * Business date (YYYY-MM-DD). A bare date is taken as written; a full timestamp (the app
 * sends `new Date().toISOString()`, i.e. UTC) is converted to the Indian calendar date,
 * matching the commands, which run in Asia/Kolkata.
 */
export function toIsoDate(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const v = value.trim()
  if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
    const t = Date.parse(`${v}T00:00:00Z`)
    return Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === v ? v : null
  }
  // Future dates are fine here (delivery dates), unlike toIsoTimestamp.
  if (v.length < 10 || v.length > 40) return null
  const t = Date.parse(v)
  if (!Number.isFinite(t) || t < MIN_TS || t > Date.UTC(2100, 0, 1)) return null
  return new Date(t + IST_OFFSET_MS).toISOString().slice(0, 10)
}

function toNumber(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'string' && value.trim() !== '') {
    const n = Number(value)
    return Number.isFinite(n) ? n : null
  }
  return null
}

function coordinate(value: unknown, bound: number): number | null | 'invalid' {
  if (value === null || value === undefined || value === '') return null
  const n = toNumber(value)
  if (n === null || Math.abs(n) > bound) return 'invalid'
  return Math.round(n * 1e6) / 1e6
}

function text(value: unknown, max: number): string | null | 'invalid' {
  if (value === null || value === undefined) return null
  if (typeof value !== 'string') return 'invalid'
  const trimmed = value.trim()
  if (trimmed.length > max) return 'invalid'
  return trimmed
}

// ---------------------------------------------------------------------------
// Orders (sales orders from the field)
// ---------------------------------------------------------------------------

export interface OrderLine {
  product_id?: string
  description?: string
  quantity: number
  unit_price?: number
  discount_percentage?: number
  hsn_code?: string
  unit?: string
}

export interface OrderCreate {
  clientOrderId: string
  customerId: string
  lines: OrderLine[]
  notes: string | null
  orderDate: string | null
  deliveryDate: string | null
  createdOfflineAt: string | null
}

const MAX_LINES = 200

/** CartScreen payload: { id, customerId, orderDate, notes, items: [{ productId, productName, quantity, price, unit, hsnCode }] }. */
export function parseOrderCreate(body: Body): Parsed<OrderCreate> {
  const clientOrderId = pick(body, 'id', 'client_order_id', 'clientOrderId')
  if (!isClientId(clientOrderId)) return fail('id (the order id generated on the device) is required')

  const customerId = pick(body, 'customerId', 'customer_id')
  if (!isUuid(customerId)) return fail('customerId must be a customer id')

  const rawLines = pick(body, 'items', 'lines')
  if (!Array.isArray(rawLines) || rawLines.length === 0) return fail('An order needs at least one item')
  if (rawLines.length > MAX_LINES) return fail(`An order can have at most ${MAX_LINES} items`)

  const lines: OrderLine[] = []
  for (let i = 0; i < rawLines.length; i++) {
    const raw = rawLines[i]
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fail(`Item ${i + 1} is invalid`)
    const item = raw as Body
    const productId = pick(item, 'productId', 'product_id')
    const quantity = toNumber(pick(item, 'quantity', 'qty'))
    if (quantity === null || quantity <= 0 || quantity > 1_000_000) {
      return fail(`Item ${i + 1}: quantity must be greater than 0`)
    }
    const line: OrderLine = { quantity }
    if (productId !== undefined && productId !== null && productId !== '') {
      if (!isUuid(productId)) return fail(`Item ${i + 1}: productId is invalid`)
      line.product_id = productId
    }
    const price = pick(item, 'price', 'unit_price', 'unitPrice')
    if (price !== undefined && price !== null) {
      const n = toNumber(price)
      if (n === null || n < 0 || n > 100_000_000) return fail(`Item ${i + 1}: price is invalid`)
      line.unit_price = n
    }
    const discount = pick(item, 'discount_percentage', 'discountPercentage')
    if (discount !== undefined && discount !== null) {
      const n = toNumber(discount)
      if (n === null || n < 0 || n > 100) return fail(`Item ${i + 1}: discount must be 0-100`)
      line.discount_percentage = n
    }
    const description = text(pick(item, 'productName', 'description', 'name'), 500)
    if (description === 'invalid') return fail(`Item ${i + 1}: name is invalid`)
    if (description) line.description = description
    if (!line.product_id && !line.description) return fail(`Item ${i + 1}: product is required`)
    const hsn = text(pick(item, 'hsnCode', 'hsn_code'), 20)
    if (hsn === 'invalid') return fail(`Item ${i + 1}: HSN code is invalid`)
    if (hsn) line.hsn_code = hsn
    const unit = text(item.unit, 30)
    if (unit === 'invalid') return fail(`Item ${i + 1}: unit is invalid`)
    if (unit) line.unit = unit
    lines.push(line)
  }

  const notes = text(body.notes, 2000)
  if (notes === 'invalid') return fail('notes is invalid')

  const rawOrderDate = pick(body, 'orderDate', 'order_date')
  const orderDate = rawOrderDate === undefined || rawOrderDate === null ? null : toIsoDate(rawOrderDate)
  if (rawOrderDate && !orderDate) return fail('orderDate is invalid')

  const rawDelivery = pick(body, 'deliveryDate', 'delivery_date')
  const deliveryDate = rawDelivery === undefined || rawDelivery === null || rawDelivery === '' ? null : toIsoDate(rawDelivery)
  if (rawDelivery && !deliveryDate) return fail('deliveryDate is invalid')

  // Booked on the device before it reached the server: keep the device timestamp as
  // provenance (only when it is a full, plausible timestamp in the past).
  const createdAt = toIsoTimestamp(pick(body, 'createdAt', 'created_at', 'orderDate', 'order_date'))
  const createdOfflineAt =
    createdAt && new Date(createdAt).getTime() < Date.now() - 60_000 ? createdAt : null

  return {
    ok: true,
    value: {
      clientOrderId,
      customerId,
      lines,
      notes: notes || null,
      orderDate,
      deliveryDate,
      createdOfflineAt,
    },
  }
}

export interface OrderUpdate {
  notes?: string | null
  delivery_date?: string | null
  status?: 'cancelled'
}

export type OrderUpdateParsed =
  | { ok: true; value: OrderUpdate }
  | { ok: false; status: 400 | 409 | 422; code: string; message: string }

/** PUT body: notes / delivery_date / status ('cancelled' only). Line edits are refused. */
export function parseOrderUpdate(body: Body): OrderUpdateParsed {
  if (has(body, 'items', 'lines')) {
    return {
      ok: false,
      status: 409,
      code: 'LINE_EDIT_NOT_SUPPORTED',
      message: 'Order lines cannot be changed after the order is placed. Cancel it and place a new order.',
    }
  }
  const patch: OrderUpdate = {}
  if (has(body, 'notes')) {
    const notes = text(body.notes, 2000)
    if (notes === 'invalid') return { ok: false, status: 400, code: 'VALIDATION_ERROR', message: 'notes is invalid' }
    patch.notes = notes || null
  }
  if (has(body, 'delivery_date', 'deliveryDate')) {
    const raw = pick(body, 'delivery_date', 'deliveryDate')
    if (raw === null || raw === '') patch.delivery_date = null
    else {
      const date = toIsoDate(raw)
      if (!date) return { ok: false, status: 400, code: 'VALIDATION_ERROR', message: 'delivery_date is invalid' }
      patch.delivery_date = date
    }
  }
  if (has(body, 'status')) {
    if (body.status !== 'cancelled') {
      return {
        ok: false,
        status: 422,
        code: 'UNSUPPORTED_STATUS',
        message: "Only status 'cancelled' can be set from the app",
      }
    }
    patch.status = 'cancelled'
  }
  if (Object.keys(patch).length === 0) {
    return { ok: false, status: 400, code: 'VALIDATION_ERROR', message: 'Nothing to update' }
  }
  return { ok: true, value: patch }
}

// ---------------------------------------------------------------------------
// Visits
// ---------------------------------------------------------------------------

export interface VisitFields {
  customer_id?: string | null
  check_in_at?: string | null
  check_out_at?: string | null
  check_in_lat?: number | null
  check_in_lng?: number | null
  check_out_lat?: number | null
  check_out_lng?: number | null
  accuracy_m?: number | null
  purpose?: string | null
  notes?: string | null
  outcome?: string | null
  /** uuid of a sales order, or the device order id (resolved by the route). */
  order_ref?: string | null
}

/**
 * Visit fields from VisitCheckInScreen / VisitDetailScreen payloads
 * (`check_in_time`, `check_in_latitude`, ...) or the column names. Only keys present in
 * the body are returned, so an update never blanks fields it did not mention.
 */
export function parseVisitFields(body: Body, mode: 'create' | 'update'): Parsed<VisitFields> {
  const out: VisitFields = {}

  if (mode === 'create' && has(body, 'customer_id', 'customerId')) {
    const v = pick(body, 'customer_id', 'customerId')
    if (v === null || v === '') out.customer_id = null
    else if (!isUuid(v)) return fail('customer_id must be a customer id')
    else out.customer_id = v
  }

  const times: Array<[keyof VisitFields, string[]]> = [
    ['check_in_at', ['check_in_at', 'check_in_time', 'checkInTime']],
    ['check_out_at', ['check_out_at', 'check_out_time', 'checkOutTime']],
  ]
  for (const [field, keys] of times) {
    if (mode === 'update' && field === 'check_in_at') continue
    if (!has(body, ...keys)) continue
    const raw = pick(body, ...keys)
    if (raw === null || raw === '') {
      ;(out as Record<string, unknown>)[field] = null
      continue
    }
    const iso = toIsoTimestamp(raw)
    if (!iso) return fail(`${keys[0]} must be an ISO 8601 timestamp`)
    ;(out as Record<string, unknown>)[field] = iso
  }

  const coords: Array<[keyof VisitFields, string[], number]> = [
    ['check_in_lat', ['check_in_lat', 'check_in_latitude'], 90],
    ['check_in_lng', ['check_in_lng', 'check_in_longitude'], 180],
    ['check_out_lat', ['check_out_lat', 'check_out_latitude'], 90],
    ['check_out_lng', ['check_out_lng', 'check_out_longitude'], 180],
  ]
  for (const [field, keys, bound] of coords) {
    if (mode === 'update' && field.startsWith('check_in')) continue
    if (!has(body, ...keys)) continue
    const value = coordinate(pick(body, ...keys), bound)
    if (value === 'invalid') return fail(`${keys[0]} is out of range`)
    ;(out as Record<string, unknown>)[field] = value
  }

  if (has(body, 'accuracy_m', 'accuracy')) {
    const raw = pick(body, 'accuracy_m', 'accuracy')
    if (raw === null || raw === '') out.accuracy_m = null
    else {
      const n = toNumber(raw)
      if (n === null || n < 0 || n > 1_000_000) return fail('accuracy is invalid')
      out.accuracy_m = Math.round(n * 100) / 100
    }
  }

  const texts: Array<[keyof VisitFields, number]> = [
    ['purpose', 500],
    ['notes', 5000],
    ['outcome', 500],
  ]
  for (const [field, max] of texts) {
    if (!has(body, field)) continue
    const value = text(body[field], max)
    if (value === 'invalid') return fail(`${field} is invalid`)
    ;(out as Record<string, unknown>)[field] = value
  }

  if (has(body, 'order_id', 'orderId')) {
    const v = pick(body, 'order_id', 'orderId')
    if (v === null || v === '') out.order_ref = null
    else if (!isUuid(v) && !isClientId(v)) return fail('order_id is invalid')
    else out.order_ref = v as string
  }

  return { ok: true, value: out }
}

export function parseClientVisitId(body: Body): string | null {
  const v = pick(body, 'client_visit_id', 'clientVisitId', 'id')
  return isClientId(v) ? v : null
}
