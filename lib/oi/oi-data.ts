/**
 * Operational Intelligence data layer, on the seller's real ERP data.
 *
 * Every read is filtered by seller_id (RLS also enforces it). Sources:
 *   retailers  <- customers (DukaaOn app buyers are linked first, like ERP Customers does)
 *   sales      <- issued sales invoices (credit notes negative) + accepted DukaaOn app
 *                 orders that have not been invoiced (an invoiced order counts once)
 *   credit     <- invoices.balance_amount, payments
 *   visits     <- field_visits (field app + console), order value from sales_orders
 *   staff      <- employees
 *   stock      <- inventory_stock + products; velocity from the sales lines above
 *
 * The old oi_* tables (no seller_id, shared by every seller) are no longer read.
 */
import { createClient } from '@/lib/supabase'
import { localDate } from '@/lib/services/print-document'
import { syncMarketplaceCustomers } from '@/lib/repositories/marketplace-customers'
import { buyerIdOf } from '@/lib/repositories/order-buyers'
import type { OiDataset, Payment, Receivable, Retailer, Sale, Staff, StockItem, Visit } from './types'

const DAY = 86400000
/** History window for sales, payments and visits. */
export const HISTORY_DAYS = 180
const PAGE = 1000
const MAX_ROWS = 20000

/** Marketplace order statuses that are not (yet) a sale. */
const PENDING_APP_STATUSES = new Set(['pending', 'placed'])
const DEAD_APP_STATUSES = new Set(['rejected', 'cancelled'])

const num = (v: unknown) => {
  const n = Number(v)
  return Number.isFinite(n) ? n : 0
}
const dateOnly = (v: string | null | undefined) => (v ? (v.length > 10 ? localDate(new Date(v)) : v) : '')

async function fetchAll(make: (from: number, to: number) => any): Promise<any[]> {
  const rows: any[] = []
  for (let from = 0; from < MAX_ROWS; from += PAGE) {
    const { data, error } = await make(from, from + PAGE - 1)
    if (error) throw error
    rows.push(...(data || []))
    if (!data || data.length < PAGE) break
  }
  return rows
}

const STATE_WORDS = /^(india|kerala|tamil nadu|karnataka|andhra pradesh|telangana|maharashtra|goa|gujarat|delhi|punjab|haryana|rajasthan|uttar pradesh|bihar|west bengal|odisha|assam|madhya pradesh|chhattisgarh|jharkhand|uttarakhand|himachal pradesh|jammu and kashmir|puducherry)$/i

/** Area of a customer: address.city/area/locality if present, else the locality in the address text. */
export function areaOf(address: any, locationAddress?: string | null): string {
  const a = address && typeof address === 'object' ? address : {}
  const direct = a.area || a.locality || a.city || a.town || a.district
  if (typeof direct === 'string' && direct.trim()) return direct.trim()
  const text = [typeof a.street === 'string' ? a.street : '', typeof address === 'string' ? address : '', locationAddress || '']
    .find((s) => s && s.trim())
  if (!text) return 'No area'
  const parts = String(text).split(',').map((p: string) => p.trim()).filter(Boolean)
    .filter((p: string) => !p.includes('+') && !/^\d{6}$/.test(p) && !STATE_WORDS.test(p))
  // The locality is usually the last remaining part before state/pincode.
  return parts.length ? parts[parts.length - 1] : 'No area'
}

/** Credit days from free-text payment terms: 'cash'/'COD'/'immediate' = 0, 'Net 30'/'30 days' = 30. */
export function creditDaysOf(terms: string | null | undefined): number | null {
  const t = String(terms || '').trim().toLowerCase()
  if (!t) return null
  if (/^(cash|cod|immediate|advance|due on receipt)/.test(t)) return 0
  const m = t.match(/(\d{1,3})/)
  return m ? Number(m[1]) : null
}

const cache = new Map<string, { at: number; data: OiDataset }>()
const synced = new Set<string>()

export function invalidateOiData(sellerId?: string) {
  if (sellerId) cache.delete(sellerId)
  else cache.clear()
}

export async function loadOiDataset(sellerId: string, opts: { force?: boolean } = {}): Promise<OiDataset> {
  const hit = cache.get(sellerId)
  if (!opts.force && hit && Date.now() - hit.at < 60000) return hit.data
  const db = createClient() as any

  // DukaaOn app buyers become customers once per session (same as ERP Customers / POS),
  // so their orders are attributed to a retailer here.
  if (!synced.has(sellerId)) {
    synced.add(sellerId)
    await syncMarketplaceCustomers(db, sellerId).catch(() => undefined)
  }

  const since = localDate(new Date(Date.now() - HISTORY_DAYS * DAY))
  const sinceTs = new Date(Date.now() - HISTORY_DAYS * DAY).toISOString()

  const [customers, invoices, payments, orders, visits, salesOrders, employees, stockRows, products] = await Promise.all([
    fetchAll((f, t) => db.from('customers')
      .select('id, business_name, owner_name, phone_number, address, location_address, credit_limit, payment_terms, notes, customer_type, retailer_profile_id, status, created_at')
      .eq('seller_id', sellerId).order('created_at').range(f, t)),
    // Open invoices of any age, plus everything issued in the history window.
    fetchAll((f, t) => db.from('invoices')
      .select('id, invoice_number, customer_id, invoice_date, due_date, total_amount, balance_amount, status, reverses_invoice_id, source_order_id, items:invoice_items(product_id, quantity)')
      .eq('seller_id', sellerId).eq('invoice_type', 'sales').not('status', 'in', '(draft,cancelled)')
      .or(`balance_amount.gt.0,invoice_date.gte.${since}`).order('invoice_date').range(f, t)),
    fetchAll((f, t) => db.from('payments')
      .select('id, customer_id, invoice_id, amount, payment_date, payment_method, status')
      .eq('seller_id', sellerId).eq('payment_type', 'received').neq('status', 'cancelled')
      .gte('payment_date', since).order('payment_date').range(f, t)),
    fetchAll((f, t) => db.from('orders')
      .select('id, order_number, user_id, retailer_id, status, total_amount, items, order_date, created_at')
      .eq('seller_id', sellerId).gte('created_at', sinceTs).order('created_at').range(f, t)),
    fetchAll((f, t) => db.from('field_visits')
      .select('id, customer_id, client_visit_id, check_in_at, check_out_at, purpose, outcome, notes, order_id, created_at')
      .eq('seller_id', sellerId).gte('created_at', sinceTs).order('created_at').range(f, t)),
    fetchAll((f, t) => db.from('sales_orders')
      .select('id, total_amount').eq('seller_id', sellerId).gte('created_at', sinceTs).range(f, t)),
    fetchAll((f, t) => db.from('employees')
      .select('id, full_name, designation, department, phone, status')
      .eq('seller_id', sellerId).eq('status', 'active').order('full_name').range(f, t)),
    fetchAll((f, t) => db.from('inventory_stock')
      .select('product_id, warehouse_id, quantity, average_cost').eq('seller_id', sellerId).range(f, t)),
    fetchAll((f, t) => db.from('products')
      .select('id, name, category, unit, status, is_active').eq('seller_id', sellerId).range(f, t)),
  ])

  // ---- retailers
  const retailers: Retailer[] = customers
    .filter((c) => c.status !== 'inactive' && c.status !== 'blocked')
    .map((c) => ({
      id: c.id,
      name: c.business_name || c.owner_name || c.phone_number || 'Unnamed customer',
      owner: c.owner_name || '',
      phone: c.phone_number || '',
      area: areaOf(c.address, c.location_address),
      credit_limit: num(c.credit_limit),
      credit_days: creditDaysOf(c.payment_terms),
      payment_terms: c.payment_terms || '',
      channel: c.retailer_profile_id ? 'app' : 'direct',
      since: dateOnly(c.created_at),
      notes: c.notes || '',
    }))
  const customerByBuyer = new Map<string, string>()
  for (const c of customers) if (c.retailer_profile_id) customerByBuyer.set(c.retailer_profile_id, c.id)

  // ---- payments
  const pays: Payment[] = payments.map((p) => ({
    id: p.id,
    retailer_id: p.customer_id || null,
    invoice_id: p.invoice_id || null,
    amount: num(p.amount),
    date: dateOnly(p.payment_date),
    method: String(p.payment_method || 'other').toLowerCase(),
  }))
  const lastPaymentByInvoice = new Map<string, string>()
  for (const p of pays) {
    if (!p.invoice_id) continue
    const prev = lastPaymentByInvoice.get(p.invoice_id)
    if (!prev || p.date > prev) lastPaymentByInvoice.set(p.invoice_id, p.date)
  }

  // ---- receivables + invoice sales
  const lines = (items: any): Sale['lines'] => (Array.isArray(items) ? items : [])
    .filter((it: any) => it && it.product_id)
    .map((it: any) => ({ product_id: String(it.product_id), quantity: num(it.quantity) }))

  const receivables: Receivable[] = []
  const sales: Sale[] = []
  const invoicedOrders = new Set<string>()
  for (const i of invoices) {
    if (i.source_order_id) invoicedOrders.add(i.source_order_id)
    const invDate = dateOnly(i.invoice_date)
    if (invDate >= since) {
      sales.push({ id: i.id, retailer_id: i.customer_id || null, date: invDate, amount: num(i.total_amount), source: 'invoice', ref: i.invoice_number, lines: lines(i.items) })
    }
    if (i.reverses_invoice_id) continue // credit notes are not receivables
    const balance = Math.max(0, num(i.balance_amount))
    const settled = balance <= 0.005
    receivables.push({
      id: i.id,
      number: i.invoice_number,
      retailer_id: i.customer_id || null,
      invoice_date: invDate,
      due_date: dateOnly(i.due_date) || invDate,
      total: num(i.total_amount),
      balance,
      settled,
      paid_date: settled ? lastPaymentByInvoice.get(i.id) || null : null,
    })
  }

  // ---- app orders
  let pendingCount = 0
  let pendingAmount = 0
  let pendingOldest: string | null = null
  for (const o of orders) {
    const status = String(o.status || '').toLowerCase()
    const date = dateOnly(o.order_date || o.created_at)
    if (PENDING_APP_STATUSES.has(status)) {
      pendingCount++
      pendingAmount += num(o.total_amount)
      if (!pendingOldest || date < pendingOldest) pendingOldest = date
      continue
    }
    if (DEAD_APP_STATUSES.has(status) || invoicedOrders.has(o.id)) continue
    const buyer = buyerIdOf(o)
    sales.push({
      id: o.id,
      retailer_id: buyer ? customerByBuyer.get(buyer) || null : null,
      date,
      amount: num(o.total_amount),
      source: 'app_order',
      ref: o.order_number || `App order ${String(o.id).slice(0, 8)}`,
      lines: lines(o.items),
    })
  }
  sales.sort((a, b) => a.date.localeCompare(b.date))

  // ---- visits
  const soAmount = new Map<string, number>(salesOrders.map((s) => [s.id, num(s.total_amount)]))
  const vis: Visit[] = visits.map((v) => {
    const outcome = v.outcome || ''
    return {
      id: v.id,
      retailer_id: v.customer_id || null,
      date: dateOnly(v.check_in_at || v.created_at),
      check_in_at: v.check_in_at,
      check_out_at: v.check_out_at,
      purpose: v.purpose || '',
      outcome,
      notes: v.notes || '',
      order_id: v.order_id || null,
      order_amount: v.order_id ? soAmount.get(v.order_id) || 0 : 0,
      productive: !!v.order_id || /^order/i.test(outcome),
      source: String(v.client_visit_id || '').startsWith('console-') ? 'console' : 'field_app',
    }
  })

  // ---- staff
  const staff: Staff[] = employees.map((e) => ({
    id: e.id, name: e.full_name, designation: e.designation || '', department: e.department || '', phone: e.phone || '',
  }))

  // ---- stock
  const productById = new Map<string, any>(products.map((p) => [p.id, p]))
  const today = localDate()
  const d30 = localDate(new Date(Date.now() - 30 * DAY))
  const sold30 = new Map<string, number>()
  const lastSold = new Map<string, string>()
  for (const s of sales) for (const l of s.lines) {
    if (s.date >= d30) sold30.set(l.product_id, (sold30.get(l.product_id) || 0) + l.quantity)
    if (l.quantity > 0 && (!lastSold.has(l.product_id) || s.date > lastSold.get(l.product_id)!)) lastSold.set(l.product_id, s.date)
  }
  const agg = new Map<string, { qty: number; value: number; warehouses: number }>()
  for (const r of stockRows) {
    const a = agg.get(r.product_id) || { qty: 0, value: 0, warehouses: 0 }
    a.qty += num(r.quantity)
    a.value += num(r.quantity) * num(r.average_cost)
    a.warehouses += 1
    agg.set(r.product_id, a)
  }
  const stock: StockItem[] = []
  for (const [productId, a] of Array.from(agg.entries())) {
    const p = productById.get(productId)
    if (!p) continue
    const s30 = Math.max(0, sold30.get(productId) || 0)
    const last = lastSold.get(productId)
    const active = p.is_active !== false && !['inactive', 'discontinued'].includes(String(p.status || '').toLowerCase())
    if (a.qty <= 0 && s30 === 0) continue
    stock.push({
      product_id: productId,
      name: p.name || 'Unnamed product',
      category: p.category || '',
      unit: p.unit || '',
      qty: a.qty,
      unit_cost: a.qty > 0 ? a.value / a.qty : 0,
      value: Math.max(0, a.value),
      warehouses: a.warehouses,
      sold30: s30,
      avg_daily_sales: Math.round((s30 / 30) * 100) / 100,
      last_sold_days_ago: last ? Math.round((new Date(today).getTime() - new Date(last).getTime()) / DAY) : null,
      active,
    })
  }

  const data: OiDataset = {
    sellerId,
    retailers,
    sales,
    receivables,
    payments: pays,
    visits: vis,
    staff,
    stock,
    pendingAppOrders: { count: pendingCount, amount: pendingAmount, oldest: pendingOldest },
    loadedAt: Date.now(),
  }
  cache.set(sellerId, { at: Date.now(), data })
  return data
}

/** Thrown when an OI write did not reach the database. */
export class OiPersistenceError extends Error {
  readonly cause?: unknown
  constructor(entity: string, cause?: unknown) {
    super(`Failed to save ${entity}`)
    this.name = 'OiPersistenceError'
    this.cause = cause
  }
}

export interface ConsoleVisitInput {
  customer_id: string
  outcome: string
  purpose?: string
  notes?: string
}

/** Log a visit from the console into field_visits (the same table the field app syncs to). */
export async function logVisit(sellerId: string, input: ConsoleVisitInput) {
  const db = createClient() as any
  const { data, error } = await db.from('field_visits').insert({
    seller_id: sellerId,
    customer_id: input.customer_id,
    client_visit_id: `console-${crypto.randomUUID()}`,
    check_in_at: new Date().toISOString(),
    purpose: input.purpose?.trim().slice(0, 500) || null,
    outcome: input.outcome.trim().slice(0, 500) || null,
    notes: input.notes?.trim().slice(0, 5000) || null,
  }).select('id').single()
  if (error) throw new OiPersistenceError('visit', error)
  invalidateOiData(sellerId)
  return data
}

/** Add a dated line to the top of customers.notes. Returns the new notes text. */
export async function addCustomerNote(sellerId: string, customerId: string, note: string): Promise<string> {
  const text = note.trim()
  if (!text) throw new OiPersistenceError('note')
  const db = createClient() as any
  const { data: row, error: readError } = await db.from('customers').select('notes')
    .eq('id', customerId).eq('seller_id', sellerId).single()
  if (readError) throw new OiPersistenceError('note', readError)
  const next = `[${localDate()}] ${text}${row?.notes ? `\n${row.notes}` : ''}`
  const { error } = await db.from('customers').update({ notes: next, updated_at: new Date().toISOString() })
    .eq('id', customerId).eq('seller_id', sellerId)
  if (error) throw new OiPersistenceError('note', error)
  invalidateOiData(sellerId)
  return next
}
