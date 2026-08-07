import { createClient } from '@/lib/supabase'
import { OiDataset } from './types'

const TABLES = [
  ['retailers', 'oi_retailers'], ['orders', 'oi_orders'], ['invoices', 'oi_invoices'],
  ['reps', 'oi_reps'], ['routes', 'oi_routes'], ['visits', 'oi_visits'],
  ['stock', 'oi_stock'], ['movements', 'oi_stock_movements'], ['schemes', 'oi_schemes'],
  ['signals', 'oi_market_signals'], ['memories', 'oi_memory_notes']
] as const

let liveCache: { data: OiDataset; at: number } | null = null

// Loads the full OI dataset from Supabase tables.
// If tables are not set up, returns empty arrays for each key.
export async function loadOiDataset(): Promise<OiDataset> {
  if (liveCache && Date.now() - liveCache.at < 60000) return liveCache.data
  try {
    const supabase = createClient()
    const results = await Promise.all(TABLES.map(([, table]) => supabase.from(table as any).select('*').limit(5000)))
    const data: any = { source: 'supabase' }
    TABLES.forEach(([key], idx) => {
      const result = results[idx]
      data[key] = (result.error ? [] : result.data) || []
    })
    liveCache = { data: data as OiDataset, at: Date.now() }
    return liveCache.data
  } catch (e) {
    console.warn('[OI] Supabase unavailable:', e)
    // Return empty dataset
    const empty: any = { source: 'empty' }
    TABLES.forEach(([key]) => { empty[key] = [] })
    return empty as OiDataset
  }
}

export async function addMemoryNote(retailerId: string, note: string, tag: string, author: string) {
  const record = {
    id: `MEM-${retailerId}-${Date.now()}`,
    retailer_id: retailerId,
    date: new Date().toISOString().slice(0, 10),
    author,
    note,
    tag
  }
  try {
    const supabase = createClient()
    const { error } = await supabase.from('oi_memory_notes' as any).insert(record as any)
    if (!error) { liveCache = null; return record }
  } catch (e) { /* fall through */ }
  return record
}

export interface VisitInput {
  route_id: string
  rep_id: string
  retailer_id: string
  status: 'productive' | 'no_order' | 'missed'
  order_amount: number
  collected_amount: number
  no_order_reason?: string
}

export async function recordVisit(input: VisitInput) {
  const record = {
    id: `VIS-${Date.now()}`,
    date: new Date().toISOString().slice(0, 10),
    ...input,
    no_order_reason: input.no_order_reason || undefined
  }
  try {
    const supabase = createClient()
    const { error } = await supabase.from('oi_visits' as any).insert({ ...record, no_order_reason: record.no_order_reason || null } as any)
    if (!error) { liveCache = null; return record }
  } catch (e) { /* fall through */ }
  return record
}

export async function addMarketSignal(signal: { area: string; type: string; note: string; severity: string; rep_id: string }) {
  const record = {
    id: `SIG-${Date.now()}`,
    date: new Date().toISOString().slice(0, 10),
    ...signal
  }
  try {
    const supabase = createClient()
    const { error } = await supabase.from('oi_market_signals' as any).insert(record as any)
    if (!error) { liveCache = null; return record }
  } catch (e) { /* fall through */ }
  return record
}
