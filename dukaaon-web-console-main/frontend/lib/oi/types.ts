export interface Retailer {
  id: string
  name: string
  owner: string
  area: string
  phone: string
  credit_limit: number
  credit_days: number
  segment: 'A' | 'B' | 'C'
  archetype: 'reliable' | 'average' | 'risky'
  since: string
}

export interface Order {
  id: string
  retailer_id: string
  date: string
  amount: number
  items: number
  status: 'delivered' | 'pending' | 'cancelled'
}

export interface Invoice {
  id: string
  order_id: string
  retailer_id: string
  amount: number
  issue_date: string
  due_date: string
  paid_date: string | null
  paid_amount: number
}

export interface Rep {
  id: string
  name: string
  phone: string
  joined: string
}

export interface RouteBeat {
  id: string
  name: string
  area: string
  day: number
  rep_id: string
  retailer_ids: string[]
}

export interface Visit {
  id: string
  date: string
  route_id: string
  rep_id: string
  retailer_id: string
  status: 'productive' | 'no_order' | 'missed'
  order_amount: number
  collected_amount: number
  no_order_reason?: string
}

export interface StockItem {
  sku: string
  name: string
  category: string
  warehouse: string
  qty: number
  unit_cost: number
  mrp: number
  avg_daily_sales: number
  last_sold_days_ago: number
  reorder_level: number
}

export interface StockMovement {
  id: string
  sku: string
  type: 'in' | 'out' | 'adjust'
  qty: number
  date: string
  ref: string
  warehouse: string
}

export interface Scheme {
  id: string
  name: string
  type: 'qty_discount' | 'free_goods' | 'display' | 'cashback'
  product_focus: string
  start_date: string
  end_date: string
  budget: number
  spent: number
  target_count: number
  participating_ids: string[]
  baseline_sales: number
  scheme_sales: number
}

export interface MarketSignal {
  id: string
  date: string
  area: string
  rep_id: string
  type: 'competitor' | 'demand' | 'price' | 'stockout'
  note: string
  severity: 'low' | 'medium' | 'high'
}

export interface MemoryNote {
  id: string
  retailer_id: string
  date: string
  author: string
  note: string
  tag: 'preference' | 'credit' | 'complaint' | 'opportunity' | 'general'
}

export interface OiDataset {
  retailers: Retailer[]
  orders: Order[]
  invoices: Invoice[]
  reps: Rep[]
  routes: RouteBeat[]
  visits: Visit[]
  stock: StockItem[]
  movements: StockMovement[]
  schemes: Scheme[]
  signals: MarketSignal[]
  memories: MemoryNote[]
  source: 'demo' | 'supabase'
}

export interface TrustScore {
  retailer_id: string
  score: number
  grade: 'Platinum' | 'Gold' | 'Silver' | 'Watch' | 'Risk'
  on_time_rate: number
  avg_delay_days: number
  order_consistency: number
  credit_utilization: number
  outstanding: number
  overdue: number
  total_business_90d: number
  open_invoices: number
}
