/**
 * Operational Intelligence works on the seller's own ERP data (seller_id = auth.uid()):
 * customers are the retailers, invoices + payments are the credit book, DukaaOn app
 * orders and invoices are the sales, field_visits are the visits, employees are the
 * staff and inventory_stock is the stock. Nothing here is shared between sellers.
 */

export interface Retailer {
  id: string // customers.id
  name: string
  owner: string
  phone: string
  area: string // derived from the address; 'No area' when unknown
  credit_limit: number // 0 = no limit set
  credit_days: number | null // parsed from payment_terms ('cash' = 0)
  payment_terms: string
  channel: 'app' | 'direct' // 'app' = DukaaOn buyer linked by retailer_profile_id
  since: string // yyyy-mm-dd
  notes: string
}

/** One sale: an issued sales invoice (credit notes negative) or an accepted app order not yet invoiced. */
export interface Sale {
  id: string
  retailer_id: string | null
  date: string // yyyy-mm-dd
  amount: number
  source: 'invoice' | 'app_order'
  ref: string
  lines: Array<{ product_id: string; quantity: number }>
}

/** An issued sales invoice (not a credit note). */
export interface Receivable {
  id: string
  number: string
  retailer_id: string | null
  invoice_date: string
  due_date: string // falls back to invoice_date
  total: number
  balance: number // clamped at 0
  settled: boolean
  paid_date: string | null // last payment date once settled; null when open or unknown
}

export interface Payment {
  id: string
  retailer_id: string | null
  invoice_id: string | null
  amount: number
  date: string
  method: string
}

export interface Visit {
  id: string
  retailer_id: string | null
  date: string // local yyyy-mm-dd of check-in
  check_in_at: string | null
  check_out_at: string | null
  purpose: string
  outcome: string
  notes: string
  order_id: string | null
  order_amount: number
  productive: boolean // a sales order is linked, or the outcome says an order was taken
  source: 'field_app' | 'console'
}

export interface Staff {
  id: string
  name: string
  designation: string
  department: string
  phone: string
}

export interface StockItem {
  product_id: string
  name: string
  category: string
  unit: string
  qty: number
  unit_cost: number // weighted average cost across warehouses
  value: number
  warehouses: number
  sold30: number
  avg_daily_sales: number // sold30 / 30
  last_sold_days_ago: number | null // null = no sale in the history window (180 days)
  active: boolean
}

export interface PendingAppOrders {
  count: number
  amount: number
  oldest: string | null
}

export interface OiDataset {
  sellerId: string
  retailers: Retailer[]
  sales: Sale[]
  receivables: Receivable[]
  payments: Payment[]
  visits: Visit[]
  staff: Staff[]
  stock: StockItem[]
  pendingAppOrders: PendingAppOrders
  loadedAt: number
}

export type Grade = 'Platinum' | 'Gold' | 'Silver' | 'Watch' | 'Risk' | 'New'

export interface TrustScore {
  retailer_id: string
  score: number | null // null = not enough history (grade 'New')
  grade: Grade
  on_time_rate: number | null
  avg_delay_days: number | null
  order_consistency: number
  credit_utilization: number | null // null = no credit limit set
  outstanding: number
  overdue: number
  total_business_90d: number
  orders_90d: number
  open_invoices: number
  settled_invoices: number
  last_sale: string | null
  last_visit: string | null
}
