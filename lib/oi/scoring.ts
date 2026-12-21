/**
 * Operational Intelligence calculations on the seller's real data (see oi-data.ts).
 * Pure functions: no I/O, so pages can recompute freely in useMemo.
 */
import { localDate } from '@/lib/services/print-document'
import type { Grade, OiDataset, Receivable, Retailer, StockItem, TrustScore, Visit } from './types'

const DAY = 86400000
const todayStr = () => localDate()
/** Whole days from b to a (both yyyy-mm-dd). */
export const dayDiff = (a: string, b: string) => Math.round((new Date(a).getTime() - new Date(b).getTime()) / DAY)
const daysAgo = (n: number) => localDate(new Date(Date.now() - n * DAY))
const sum = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((a, x) => a + f(x), 0)

export const fmtINR = (n: number) => {
  const sign = n < 0 ? '−' : ''
  const a = Math.abs(n)
  if (a >= 10000000) return `${sign}₹${(a / 10000000).toFixed(2)}Cr`
  if (a >= 100000) return `${sign}₹${(a / 100000).toFixed(1)}L`
  if (a >= 1000) return `${sign}₹${(a / 1000).toFixed(1)}K`
  return `${sign}₹${Math.round(a)}`
}

export const gradeLabel = (g: Grade) => (g === 'New' ? 'No credit history' : g)

// ---------------------------------------------------------------------------
// Trust score
// ---------------------------------------------------------------------------

/**
 * Trust score from behaviour, not ratings. Components (weights renormalised over the
 * ones that apply):
 *   on-time rate 40   bills settled by due date + 1 day, against all bills that fell due
 *   payment speed 20  average days late (30+ days late = 0)
 *   consistency 20    weeks with a sale in the last 12 weeks
 *   credit headroom 10  only when a credit limit is set
 *   nothing overdue 10
 * A retailer with no bill that has fallen due yet has no credit history: grade 'New'.
 */
export function computeTrustScores(data: OiDataset): TrustScore[] {
  const t = todayStr()
  const d90 = daysAgo(90)
  const d84 = daysAgo(84)
  const recBy = groupBy(data.receivables, (r) => r.retailer_id)
  const salesBy = groupBy(data.sales, (s) => s.retailer_id)
  const lastVisit = new Map<string, string>()
  for (const v of data.visits) if (v.retailer_id && (!lastVisit.has(v.retailer_id) || v.date > lastVisit.get(v.retailer_id)!)) lastVisit.set(v.retailer_id, v.date)

  return data.retailers.map((r) => {
    const recs = recBy.get(r.id) || []
    const open = recs.filter((i) => i.balance > 0)
    const overdueBills = open.filter((i) => i.due_date < t)
    const settledDated = recs.filter((i) => i.settled && i.paid_date)
    const matured = settledDated.length + overdueBills.length
    const onTime = settledDated.filter((i) => dayDiff(i.paid_date!, i.due_date) <= 1).length
    const delays = [
      ...settledDated.map((i) => Math.max(0, dayDiff(i.paid_date!, i.due_date))),
      ...overdueBills.map((i) => Math.max(0, dayDiff(t, i.due_date))),
    ]
    const onTimeRate = matured ? onTime / matured : null
    const avgDelay = delays.length ? sum(delays, (d) => d) / delays.length : null

    const sales = salesBy.get(r.id) || []
    const sales90 = sales.filter((s) => s.date >= d90)
    const weeks = new Set(sales.filter((s) => s.date >= d84 && s.amount > 0).map((s) => Math.floor(dayDiff(t, s.date) / 7)))
    const consistency = Math.min(1, weeks.size / 12)

    const outstanding = sum(open, (i) => i.balance)
    const overdue = sum(overdueBills, (i) => i.balance)
    const utilization = r.credit_limit > 0 ? outstanding / r.credit_limit : null

    let score: number | null = null
    let grade: Grade = 'New'
    if (matured > 0) {
      const parts: Array<[number, number]> = [
        [40, onTimeRate!],
        [20, Math.max(0, 1 - avgDelay! / 30)],
        [20, consistency],
        [10, overdue > 0 ? 0 : 1],
      ]
      if (utilization != null) parts.push([10, Math.max(0, 1 - Math.min(1, utilization))])
      score = Math.round((sum(parts, ([w, v]) => w * v) / sum(parts, ([w]) => w)) * 100)
      grade = score >= 85 ? 'Platinum' : score >= 70 ? 'Gold' : score >= 55 ? 'Silver' : score >= 40 ? 'Watch' : 'Risk'
    }
    const lastSale = sales.length ? sales[sales.length - 1].date : null
    return {
      retailer_id: r.id,
      score,
      grade,
      on_time_rate: onTimeRate == null ? null : Math.round(onTimeRate * 100),
      avg_delay_days: avgDelay == null ? null : Math.round(avgDelay * 10) / 10,
      order_consistency: Math.round(consistency * 100),
      credit_utilization: utilization == null ? null : Math.round(utilization * 100),
      outstanding,
      overdue,
      total_business_90d: sum(sales90, (s) => s.amount),
      orders_90d: sales90.filter((s) => s.amount > 0).length,
      open_invoices: open.length,
      settled_invoices: recs.filter((i) => i.settled).length,
      last_sale: lastSale,
      last_visit: lastVisit.get(r.id) || null,
    }
  })
}

function groupBy<T>(xs: T[], key: (x: T) => string | null): Map<string, T[]> {
  const m = new Map<string, T[]>()
  for (const x of xs) {
    const k = key(x)
    if (!k) continue
    const arr = m.get(k)
    if (arr) arr.push(x)
    else m.set(k, [x])
  }
  return m
}

// ---------------------------------------------------------------------------
// Credit
// ---------------------------------------------------------------------------

export interface AgingBucket { label: string; amount: number; count: number }

/** Open sales invoices by days past due. */
export function agingBuckets(receivables: Receivable[]): AgingBucket[] {
  const t = todayStr()
  const buckets: AgingBucket[] = ['Not due', '1-7 days', '8-15 days', '16-30 days', '31-60 days', '60+ days']
    .map((label) => ({ label, amount: 0, count: 0 }))
  for (const i of receivables) {
    if (i.balance <= 0) continue
    const od = dayDiff(t, i.due_date)
    const b = od <= 0 ? 0 : od <= 7 ? 1 : od <= 15 ? 2 : od <= 30 ? 3 : od <= 60 ? 4 : 5
    buckets[b].amount += i.balance
    buckets[b].count += 1
  }
  return buckets
}

export interface ForecastPoint { window: string; expected: number; atRisk: number }

/**
 * When open balances will realistically come in: each bill's due date is moved by the
 * retailer's average delay, and the amount is weighted by their on-time record
 * (no history = 50% reliability, 7 days late). Already-overdue bills land in the first window.
 */
export function creditForecast(data: OiDataset, scores: TrustScore[]): ForecastPoint[] {
  const t = todayStr()
  const scoreMap = new Map(scores.map((s) => [s.retailer_id, s]))
  const windows: Array<[string, number, number]> = [['Next 7 days', -100000, 7], ['8-14 days', 7, 14], ['15-30 days', 14, 30]]
  return windows.map(([label, from, to]) => {
    let expected = 0
    let atRisk = 0
    for (const i of data.receivables) {
      if (i.balance <= 0) continue
      const s = i.retailer_id ? scoreMap.get(i.retailer_id) : undefined
      const known = s && s.on_time_rate != null && s.avg_delay_days != null
      const reliability = known ? Math.min(1, (s!.on_time_rate! / 100) * 0.7 + 0.3 * Math.max(0, 1 - s!.avg_delay_days! / 30)) : 0.5
      const delay = known ? s!.avg_delay_days! : 7
      const dd = Math.max(0, dayDiff(i.due_date, t) + Math.round(delay))
      if (dd > from && dd <= to) {
        expected += i.balance * reliability
        atRisk += i.balance * (1 - reliability)
      }
    }
    return { window: label, expected: Math.round(expected), atRisk: Math.round(atRisk) }
  })
}

// ---------------------------------------------------------------------------
// Stock
// ---------------------------------------------------------------------------

export type StockStatus = 'reorder' | 'out' | 'dead' | 'overstock' | 'healthy' | 'slow'

export interface StockRow extends StockItem { cover: number | null; status: StockStatus; suggestion: number }

export interface StockInsight {
  rows: StockRow[]
  fast: number; slow: number; dead: number
  totalValue: number
  reorder: StockRow[]
  dead_items: StockRow[]
  overstocked: StockRow[]
}

/**
 * Velocity = units sold in the last 30 days (invoices net of credit notes, plus accepted
 * app orders not yet invoiced) / 30.
 *   reorder:   sold in 30 days and under 7 days of cover (suggest 14 days of cover)
 *   dead:      in stock, no sale in 60 days
 *   overstock: selling, but more than 60 days of cover
 *   fast:      1 unit a day or more
 */
export function stockIntelligence(data: OiDataset): StockInsight {
  const rows: StockRow[] = data.stock.map((s) => {
    const cover = s.avg_daily_sales > 0 ? Math.max(0, s.qty) / s.avg_daily_sales : null
    let status: StockStatus = 'healthy'
    if (s.sold30 > 0 && s.qty <= 0) status = 'out'
    else if (cover != null && cover < 7) status = 'reorder'
    else if (s.qty > 0 && (s.last_sold_days_ago == null || s.last_sold_days_ago > 60)) status = 'dead'
    else if (cover != null && cover > 60) status = 'overstock'
    else if (s.sold30 === 0) status = 'slow'
    const suggestion = status === 'reorder' || status === 'out' ? Math.max(1, Math.ceil(s.avg_daily_sales * 14 - Math.max(0, s.qty))) : 0
    return { ...s, cover: cover == null ? null : Math.round(cover * 10) / 10, status, suggestion }
  })
  const reorder = rows.filter((r) => r.status === 'reorder' || r.status === 'out').sort((a, b) => (a.cover ?? 0) - (b.cover ?? 0))
  const dead_items = rows.filter((r) => r.status === 'dead').sort((a, b) => b.value - a.value)
  const overstocked = rows.filter((r) => r.status === 'overstock').sort((a, b) => b.value - a.value)
  return {
    rows,
    fast: rows.filter((r) => r.avg_daily_sales >= 1).length,
    slow: rows.filter((r) => r.avg_daily_sales > 0 && r.avg_daily_sales < 1).length,
    dead: dead_items.length,
    totalValue: sum(rows, (r) => r.value),
    reorder,
    dead_items,
    overstocked,
  }
}

// ---------------------------------------------------------------------------
// Visits / field force
// ---------------------------------------------------------------------------

export interface VisitStats {
  total: number
  productive: number
  strikeRate: number | null
  booked: number
  retailersVisited: number
  byDay: Array<{ date: string; Visits: number; 'With order': number }>
  outcomes: Array<[string, number]>
  fromConsole: number
}

export function visitStats(visits: Visit[], days = 14): VisitStats {
  const from = daysAgo(days - 1)
  const vs = visits.filter((v) => v.date >= from)
  const productive = vs.filter((v) => v.productive).length
  const byDayMap = new Map<string, { v: number; p: number }>()
  for (let i = days - 1; i >= 0; i--) byDayMap.set(daysAgo(i), { v: 0, p: 0 })
  for (const v of vs) {
    const d = byDayMap.get(v.date)
    if (d) { d.v++; if (v.productive) d.p++ }
  }
  const outcomes = new Map<string, number>()
  for (const v of vs) {
    const key = v.order_id ? 'Order booked (sales order)' : v.outcome.trim() || 'No outcome recorded'
    outcomes.set(key, (outcomes.get(key) || 0) + 1)
  }
  return {
    total: vs.length,
    productive,
    strikeRate: vs.length ? Math.round((productive / vs.length) * 100) : null,
    booked: sum(vs, (v) => v.order_amount),
    retailersVisited: new Set(vs.map((v) => v.retailer_id).filter(Boolean)).size,
    byDay: Array.from(byDayMap.entries()).map(([date, d]) => ({ date: date.slice(5), Visits: d.v, 'With order': d.p })),
    outcomes: Array.from(outcomes.entries()).sort((a, b) => b[1] - a[1]),
    fromConsole: vs.filter((v) => v.source === 'console').length,
  }
}

export interface AreaCoverage {
  area: string
  retailers: number
  business90: number
  outstanding: number
  overdue: number
  visits30: number
  notVisited30: number
  lastVisit: string | null
}

export function areaCoverage(data: OiDataset, scores: TrustScore[]): AreaCoverage[] {
  const d30 = daysAgo(30)
  const scoreMap = new Map(scores.map((s) => [s.retailer_id, s]))
  const byArea = groupBy(data.retailers, (r) => r.area)
  const visitsBy = groupBy(data.visits, (v) => v.retailer_id)
  return Array.from(byArea.entries()).map(([area, rs]) => {
    let visits30 = 0
    let notVisited30 = 0
    let lastVisit: string | null = null
    for (const r of rs) {
      const vs = visitsBy.get(r.id) || []
      const recent = vs.filter((v) => v.date >= d30).length
      visits30 += recent
      if (!recent) notVisited30++
      for (const v of vs) if (!lastVisit || v.date > lastVisit) lastVisit = v.date
    }
    return {
      area,
      retailers: rs.length,
      business90: sum(rs, (r) => scoreMap.get(r.id)?.total_business_90d || 0),
      outstanding: sum(rs, (r) => scoreMap.get(r.id)?.outstanding || 0),
      overdue: sum(rs, (r) => scoreMap.get(r.id)?.overdue || 0),
      visits30,
      notVisited30,
      lastVisit,
    }
  }).sort((a, b) => b.business90 - a.business90 || b.retailers - a.retailers)
}

export interface PlanItem { retailer: Retailer; score: TrustScore; priority: number; reasons: string[] }

/**
 * Who to visit next, ranked: overdue money first, then regular buyers who have gone
 * quiet, then shops nobody has visited for a while.
 */
export function visitPlan(data: OiDataset, scores: TrustScore[]): PlanItem[] {
  const t = todayStr()
  const scoreMap = new Map(scores.map((s) => [s.retailer_id, s]))
  const items: PlanItem[] = []
  for (const r of data.retailers) {
    const s = scoreMap.get(r.id)!
    const reasons: string[] = []
    let priority = 0
    if (s.overdue > 0) { priority += 50 + Math.min(30, s.overdue / 2000); reasons.push(`Collect ${fmtINR(s.overdue)} overdue`) }
    else if (s.outstanding > 0) { priority += 10; reasons.push(`${fmtINR(s.outstanding)} outstanding, not yet due`) }
    const quiet = s.last_sale ? dayDiff(t, s.last_sale) : null
    if (s.order_consistency >= 25 && quiet != null && quiet >= 14) { priority += 30; reasons.push(`Regular buyer, no order for ${quiet} days`) }
    const since = s.last_visit ? dayDiff(t, s.last_visit) : null
    if (since == null) { priority += 8; reasons.push('Never visited') }
    else if (since >= 14) { priority += 12; reasons.push(`Last visit ${since} days ago`) }
    if (s.credit_utilization != null && s.credit_utilization >= 90) reasons.push(`${s.credit_utilization}% of credit limit used`)
    if (since === 0) { priority = -1; reasons.unshift('Visited today') }
    items.push({ retailer: r, score: s, priority, reasons })
  }
  return items.sort((a, b) => b.priority - a.priority || b.score.total_business_90d - a.score.total_business_90d)
}

// ---------------------------------------------------------------------------
// Command centre
// ---------------------------------------------------------------------------

export function commandKpis(data: OiDataset, scores: TrustScore[]) {
  const d7 = daysAgo(6)
  const d14 = daysAgo(13)
  const d30 = daysAgo(29)
  const sales7 = sum(data.sales.filter((s) => s.date >= d7), (s) => s.amount)
  const salesPrev = sum(data.sales.filter((s) => s.date >= d14 && s.date < d7), (s) => s.amount)
  const scored = scores.filter((s) => s.score != null)
  return {
    sales7,
    salesPrev7: salesPrev,
    salesGrowth: salesPrev > 0 ? Math.round(((sales7 - salesPrev) / salesPrev) * 100) : null,
    sales30: sum(data.sales.filter((s) => s.date >= d30), (s) => s.amount),
    outstanding: sum(data.receivables, (r) => r.balance),
    overdue: sum(data.receivables.filter((r) => r.balance > 0 && r.due_date < todayStr()), (r) => r.balance),
    collected7: sum(data.payments.filter((p) => p.date >= d7), (p) => p.amount),
    activeRetailers: new Set(data.sales.filter((s) => s.date >= d30 && s.retailer_id).map((s) => s.retailer_id)).size,
    totalRetailers: data.retailers.length,
    avgTrust: scored.length ? Math.round(sum(scored, (s) => s.score!) / scored.length) : null,
    scoredRetailers: scored.length,
    stockValue: sum(data.stock, (s) => s.value),
    visits7: data.visits.filter((v) => v.date >= d7).length,
    pendingAppOrders: data.pendingAppOrders.count,
    pendingAppAmount: data.pendingAppOrders.amount,
  }
}

/** Daily sales for the last `days` days (zero-filled). */
export function salesTrend(data: OiDataset, days = 30) {
  const m = new Map<string, number>()
  for (let i = days - 1; i >= 0; i--) m.set(daysAgo(i), 0)
  for (const s of data.sales) if (m.has(s.date)) m.set(s.date, m.get(s.date)! + s.amount)
  return Array.from(m.entries()).map(([date, amount]) => ({ date: date.slice(5), amount: Math.round(amount) }))
}

export interface Alert { severity: 'high' | 'medium' | 'low'; category: string; message: string; link: string }

export function buildAlerts(data: OiDataset, scores: TrustScore[]): Alert[] {
  const alerts: Alert[] = []
  const t = todayStr()
  const ret = new Map(data.retailers.map((r) => [r.id, r]))
  const name = (id: string) => ret.get(id)?.name || 'A customer'

  const p = data.pendingAppOrders
  if (p.count > 0) {
    const age = p.oldest ? dayDiff(t, p.oldest) : 0
    alerts.push({
      severity: age >= 2 ? 'high' : 'medium', category: 'Orders',
      message: `${p.count} DukaaOn app order${p.count === 1 ? '' : 's'} (${fmtINR(p.amount)}) waiting for you to accept or reject${age >= 1 ? `, oldest ${age} days` : ''}`,
      link: '/wholesaler/orders',
    })
  }

  scores.filter((s) => s.overdue > 0 && (s.grade === 'Risk' || s.grade === 'Watch')).sort((a, b) => b.overdue - a.overdue).slice(0, 4).forEach((s) => {
    alerts.push({ severity: s.grade === 'Risk' ? 'high' : 'medium', category: 'Credit', message: `${name(s.retailer_id)} has ${fmtINR(s.overdue)} overdue (trust ${s.score}). Collect before the next supply.`, link: `/erp/oi/retailers/${s.retailer_id}` })
  })
  const old = data.receivables.filter((r) => r.balance > 0 && dayDiff(t, r.due_date) > 30)
  if (old.length) alerts.push({ severity: 'high', category: 'Credit', message: `${old.length} bill${old.length === 1 ? '' : 's'} more than 30 days overdue, ${fmtINR(sum(old, (r) => r.balance))} in total`, link: '/erp/oi/credit' })
  scores.filter((s) => s.credit_utilization != null && s.credit_utilization > 95).slice(0, 3).forEach((s) => {
    alerts.push({ severity: 'medium', category: 'Credit', message: `${name(s.retailer_id)} has used ${s.credit_utilization}% of their credit limit`, link: `/erp/oi/retailers/${s.retailer_id}` })
  })

  const si = stockIntelligence(data)
  si.reorder.slice(0, 3).forEach((r) => {
    alerts.push({
      severity: r.status === 'out' || (r.cover ?? 0) < 3 ? 'high' : 'medium', category: 'Stock',
      message: r.status === 'out' ? `${r.name} is out of stock and sold ${round1(r.sold30)} ${r.unit} in 30 days` : `${r.name} has ${r.cover} days of stock left. Reorder about ${r.suggestion} ${r.unit}`,
      link: '/erp/oi/stock',
    })
  })
  if (si.dead > 0) {
    alerts.push({ severity: 'low', category: 'Stock', message: `${si.dead} product${si.dead === 1 ? '' : 's'} with no sale in 60 days hold ${fmtINR(sum(si.dead_items, (d) => d.value))} at cost`, link: '/erp/oi/stock' })
  }

  const quiet = scores.filter((s) => s.order_consistency >= 25 && s.last_sale && dayDiff(t, s.last_sale) >= 21)
  if (quiet.length) {
    alerts.push({ severity: 'medium', category: 'Retailers', message: `${quiet.length} regular buyer${quiet.length === 1 ? ' has' : 's have'} not ordered for 3 weeks or more`, link: '/erp/oi/beat' })
  }

  const order = { high: 0, medium: 1, low: 2 }
  return alerts.sort((a, b) => order[a.severity] - order[b.severity])
}

const round1 = (n: number) => Math.round(n * 10) / 10

/** Plain-language findings. Only states what the data supports; empty when there is nothing to say. */
export function ruleInsights(data: OiDataset, scores: TrustScore[]): string[] {
  const out: string[] = []
  const ret = new Map(data.retailers.map((r) => [r.id, r]))
  const k = commandKpis(data, scores)

  if (k.salesGrowth != null) out.push(`Sales in the last 7 days were ${fmtINR(k.sales7)}, ${k.salesGrowth >= 0 ? 'up' : 'down'} ${Math.abs(k.salesGrowth)}% on the 7 days before (${fmtINR(k.salesPrev7)}).`)
  else if (k.sales7 > 0) out.push(`Sales in the last 7 days were ${fmtINR(k.sales7)}; there were no sales in the 7 days before.`)

  const risky = scores.filter((s) => (s.grade === 'Risk' || s.grade === 'Watch') && s.outstanding > 0)
  if (risky.length) out.push(`${fmtINR(sum(risky, (s) => s.outstanding))} of outstanding credit sits with ${risky.length} low-trust customer${risky.length === 1 ? '' : 's'}.`)

  const best = scores.filter((s) => s.score != null && s.settled_invoices >= 3).sort((a, b) => b.score! - a.score!)[0]
  if (best && best.score! >= 85) out.push(`${ret.get(best.retailer_id)?.name} pays reliably (trust ${best.score}, ${best.on_time_rate}% on time).`)

  const fc = creditForecast(data, scores)
  if (k.outstanding > 0) out.push(`Expected collections in the next 7 days: ${fmtINR(fc[0].expected)}, with ${fmtINR(fc[0].atRisk)} at risk based on payment records.`)

  const top = scores.filter((s) => s.total_business_90d > 0).sort((a, b) => b.total_business_90d - a.total_business_90d)
  const total90 = sum(top, (s) => s.total_business_90d)
  if (top.length >= 5 && total90 > 0) {
    const share = Math.round((sum(top.slice(0, 3), (s) => s.total_business_90d) / total90) * 100)
    if (share >= 50) out.push(`Your top 3 customers bring ${share}% of the last 90 days' business.`)
  }

  const unlinked = data.sales.filter((s) => !s.retailer_id && s.date >= daysAgo(89))
  if (unlinked.length) out.push(`${unlinked.length} sale${unlinked.length === 1 ? '' : 's'} in 90 days have no customer attached (walk-in or unlinked app buyers), ${fmtINR(sum(unlinked, (s) => s.amount))}.`)

  const si = stockIntelligence(data)
  if (si.reorder.length) out.push(`${si.reorder.length} selling product${si.reorder.length === 1 ? ' is' : 's are'} under 7 days of stock or out of stock.`)

  const vs = visitStats(data.visits, 14)
  if (vs.total) out.push(`${vs.total} visit${vs.total === 1 ? '' : 's'} in 14 days, ${vs.strikeRate}% ended with an order.`)

  return out.slice(0, 8)
}
