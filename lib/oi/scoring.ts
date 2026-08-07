// @ts-nocheck
import { OiDataset, TrustScore, Invoice, Retailer } from './types'

const DAY = 86400000
const today = () => { const d = new Date(); d.setHours(12, 0, 0, 0); return d }
const dayDiff = (a: string, b: string) => Math.round((new Date(a).getTime() - new Date(b).getTime()) / DAY)

export function computeTrustScores(data: OiDataset): TrustScore[] {
  return data.retailers.map(r => {
    const inv = data.invoices.filter(i => i.retailer_id === r.id)
    const paid = inv.filter(i => i.paid_date)
    const open = inv.filter(i => !i.paid_date)
    const onTime = paid.filter(i => dayDiff(i.paid_date!, i.due_date) <= 1)
    const onTimeRate = paid.length ? onTime.length / paid.length : 0.5
    const delays = paid.map(i => Math.max(0, dayDiff(i.paid_date!, i.due_date)))
    const avgDelay = delays.length ? delays.reduce((a, b) => a + b, 0) / delays.length : 10

    // order consistency: weeks with at least one order in last 12 weeks
    const orders = data.orders.filter(o => o.retailer_id === r.id)
    const weeks = new Set(orders.map(o => Math.floor((today().getTime() - new Date(o.date).getTime()) / (DAY * 7))))
    const consistency = Math.min(1, weeks.size / 12)

    const outstanding = open.reduce((a, i) => a + i.amount, 0)
    const overdue = open.filter(i => new Date(i.due_date) < today()).reduce((a, i) => a + i.amount, 0)
    const utilization = r.credit_limit ? Math.min(1.5, outstanding / r.credit_limit) : 0

    const score = Math.round(
      onTimeRate * 40 +
      Math.max(0, 1 - avgDelay / 30) * 20 +
      consistency * 20 +
      Math.max(0, 1 - utilization) * 10 +
      (overdue > 0 ? 0 : 10)
    )
    const grade: TrustScore['grade'] = score >= 85 ? 'Platinum' : score >= 70 ? 'Gold' : score >= 55 ? 'Silver' : score >= 40 ? 'Watch' : 'Risk'
    const total90 = orders.reduce((a, o) => a + o.amount, 0)
    return {
      retailer_id: r.id, score, grade,
      on_time_rate: Math.round(onTimeRate * 100),
      avg_delay_days: Math.round(avgDelay * 10) / 10,
      order_consistency: Math.round(consistency * 100),
      credit_utilization: Math.round(utilization * 100),
      outstanding, overdue,
      total_business_90d: total90,
      open_invoices: open.length
    }
  })
}

export interface AgingBucket { label: string; amount: number; count: number }

export function agingBuckets(invoices: Invoice[]): AgingBucket[] {
  const t = today()
  const buckets: AgingBucket[] = [
    { label: 'Not due', amount: 0, count: 0 },
    { label: '1-7 days', amount: 0, count: 0 },
    { label: '8-15 days', amount: 0, count: 0 },
    { label: '16-30 days', amount: 0, count: 0 },
    { label: '30+ days', amount: 0, count: 0 }
  ]
  invoices.filter(i => !i.paid_date).forEach(i => {
    const od = Math.round((t.getTime() - new Date(i.due_date).getTime()) / DAY)
    const b = od <= 0 ? 0 : od <= 7 ? 1 : od <= 15 ? 2 : od <= 30 ? 3 : 4
    buckets[b].amount += i.amount
    buckets[b].count += 1
  })
  return buckets
}

export interface ForecastPoint { window: string; expected: number; atRisk: number }

export function creditForecast(data: OiDataset, scores: TrustScore[]): ForecastPoint[] {
  const t = today()
  const scoreMap = new Map(scores.map(s => [s.retailer_id, s]))
  const open = data.invoices.filter(i => !i.paid_date)
  const windows: Array<[string, number, number]> = [['Next 7 days', -3650, 7], ['8-14 days', 7, 14], ['15-30 days', 14, 30]]
  return windows.map(([label, from, to]) => {
    let expected = 0, atRisk = 0
    open.forEach(i => {
      const s = scoreMap.get(i.retailer_id)
      const reliability = s ? Math.min(1, (s.on_time_rate / 100) * 0.7 + 0.3 * Math.max(0, 1 - s.avg_delay_days / 30)) : 0.5
      const shiftedDue = new Date(new Date(i.due_date).getTime() + (s ? s.avg_delay_days : 7) * DAY)
      const dd = Math.round((shiftedDue.getTime() - t.getTime()) / DAY)
      if (dd > from && dd <= to) {
        expected += i.amount * reliability
        atRisk += i.amount * (1 - reliability)
      }
    })
    return { window: label, expected: Math.round(expected), atRisk: Math.round(atRisk) }
  })
}

export interface StockInsight {
  fast: number; slow: number; dead: number
  totalValue: number
  reorder: Array<{ sku: string; name: string; qty: number; coverDays: number; suggestion: number }>
  dead_items: Array<{ sku: string; name: string; qty: number; value: number; lastSold: number }>
  overstocked: Array<{ sku: string; name: string; coverDays: number; value: number }>
}

export function stockIntelligence(data: OiDataset): StockInsight {
  let fast = 0, slow = 0, dead = 0, totalValue = 0
  const reorder: StockInsight['reorder'] = []
  const dead_items: StockInsight['dead_items'] = []
  const overstocked: StockInsight['overstocked'] = []
  data.stock.forEach(s => {
    totalValue += s.qty * s.unit_cost
    const cover = s.avg_daily_sales > 0 ? s.qty / s.avg_daily_sales : 999
    if (s.avg_daily_sales >= 10) fast++
    else if (s.avg_daily_sales < 1) { dead++; dead_items.push({ sku: s.sku, name: s.name, qty: s.qty, value: s.qty * s.unit_cost, lastSold: s.last_sold_days_ago }) }
    else slow++
    if (cover < 7 && s.avg_daily_sales >= 1) {
      reorder.push({ sku: s.sku, name: s.name, qty: s.qty, coverDays: Math.round(cover * 10) / 10, suggestion: Math.ceil(s.avg_daily_sales * 14 - s.qty) })
    }
    if (cover > 45 && cover < 999) {
      overstocked.push({ sku: s.sku, name: s.name, coverDays: Math.round(cover), value: s.qty * s.unit_cost })
    }
  })
  reorder.sort((a, b) => a.coverDays - b.coverDays)
  dead_items.sort((a, b) => b.value - a.value)
  overstocked.sort((a, b) => b.value - a.value)
  return { fast, slow, dead, totalValue, reorder, dead_items, overstocked }
}

export interface Alert { severity: 'high' | 'medium' | 'low'; category: string; message: string; link: string }

export function buildAlerts(data: OiDataset, scores: TrustScore[]): Alert[] {
  const alerts: Alert[] = []
  const retMap = new Map(data.retailers.map(r => [r.id, r]))

  scores.filter(s => s.overdue > 0 && s.grade === 'Risk').slice(0, 4).forEach(s => {
    alerts.push({ severity: 'high', category: 'Credit', message: `${retMap.get(s.retailer_id)?.name} has ₹${(s.overdue / 1000).toFixed(1)}K overdue with trust score ${s.score} — stop supply until collection`, link: `/erp/oi/retailers/${s.retailer_id}` })
  })
  scores.filter(s => s.credit_utilization > 95).slice(0, 3).forEach(s => {
    alerts.push({ severity: 'medium', category: 'Credit', message: `${retMap.get(s.retailer_id)?.name} at ${s.credit_utilization}% credit limit utilisation`, link: `/erp/oi/retailers/${s.retailer_id}` })
  })

  const si = stockIntelligence(data)
  si.reorder.slice(0, 3).forEach(r => {
    alerts.push({ severity: r.coverDays < 3 ? 'high' : 'medium', category: 'Stock', message: `${r.name} has only ${r.coverDays} days of cover — reorder ${r.suggestion} units`, link: '/erp/oi/stock' })
  })
  if (si.dead > 0) {
    const v = si.dead_items.reduce((a, d) => a + d.value, 0)
    alerts.push({ severity: 'medium', category: 'Stock', message: `${si.dead} dead SKUs locking ₹${(v / 1000).toFixed(0)}K in working capital`, link: '/erp/oi/stock' })
  }

  data.signals.filter(s => s.severity === 'high').slice(0, 3).forEach(s => {
    alerts.push({ severity: 'high', category: 'Market', message: s.note, link: '/erp/oi/market' })
  })

  // missed visits yesterday/last route day
  const missed = data.visits.filter(v => v.status === 'missed')
  const recent = missed.filter(v => dayDiff(new Date().toISOString().slice(0, 10), v.date) <= 7)
  if (recent.length > 3) {
    alerts.push({ severity: 'medium', category: 'Field Force', message: `${recent.length} planned outlet visits missed in the last 7 days`, link: '/erp/oi/field-force' })
  }

  const order = { high: 0, medium: 1, low: 2 }
  return alerts.sort((a, b) => order[a.severity] - order[b.severity])
}

export interface RepStats {
  rep_id: string; name: string
  planned: number; visited: number; productive: number; missed: number
  strikeRate: number; orderValue: number; collected: number; avgOrderValue: number
}

export function repPerformance(data: OiDataset): RepStats[] {
  return data.reps.map(rep => {
    const vs = data.visits.filter(v => v.rep_id === rep.id)
    const visited = vs.filter(v => v.status !== 'missed').length
    const productive = vs.filter(v => v.status === 'productive').length
    const orderValue = vs.reduce((a, v) => a + v.order_amount, 0)
    const collected = vs.reduce((a, v) => a + v.collected_amount, 0)
    return {
      rep_id: rep.id, name: rep.name,
      planned: vs.length, visited, productive,
      missed: vs.filter(v => v.status === 'missed').length,
      strikeRate: visited ? Math.round((productive / visited) * 100) : 0,
      orderValue, collected,
      avgOrderValue: productive ? Math.round(orderValue / productive) : 0
    }
  })
}

export function schemeRoi(s: { budget: number; spent: number; baseline_sales: number; scheme_sales: number }) {
  const incremental = s.scheme_sales - s.baseline_sales
  const roi = s.spent > 0 ? (incremental - s.spent) / s.spent : 0
  return { incremental, roi: Math.round(roi * 100) }
}

export function ruleInsights(data: OiDataset, scores: TrustScore[]): string[] {
  const out: string[] = []
  const retMap = new Map(data.retailers.map(r => [r.id, r]))

  const risky = scores.filter(s => s.grade === 'Risk' || s.grade === 'Watch')
  const riskExposure = risky.reduce((a, s) => a + s.outstanding, 0)
  if (riskExposure > 0) out.push(`₹${(riskExposure / 100000).toFixed(1)}L of outstanding credit sits with ${risky.length} low-trust retailers. Prioritise them in this week's collection runs.`)

  const best = [...scores].sort((a, b) => b.score - a.score)[0]
  if (best) out.push(`${retMap.get(best.retailer_id)?.name} is your most reliable partner (trust ${best.score}). Consider raising their credit limit to grow share of wallet.`)

  const fc = creditForecast(data, scores)
  out.push(`Expected collections: ₹${(fc[0].expected / 100000).toFixed(1)}L in the next 7 days, with ₹${(fc[0].atRisk / 100000).toFixed(1)}L at risk based on payment reliability.`)

  const reps = repPerformance(data)
  const worst = [...reps].sort((a, b) => a.strikeRate - b.strikeRate)[0]
  const bestRep = [...reps].sort((a, b) => b.strikeRate - a.strikeRate)[0]
  if (worst && bestRep && worst.rep_id !== bestRep.rep_id) {
    out.push(`${bestRep.name} converts ${bestRep.strikeRate}% of visits to orders vs ${worst.name} at ${worst.strikeRate}%. Pair them for a route ride-along.`)
  }

  const noOrder = data.visits.filter(v => v.status === 'no_order' && v.no_order_reason)
  const reasonCount = new Map<string, number>()
  noOrder.forEach(v => reasonCount.set(v.no_order_reason!, (reasonCount.get(v.no_order_reason!) || 0) + 1))
  const topReason = [...reasonCount.entries()].sort((a, b) => b[1] - a[1])[0]
  if (topReason) out.push(`Top no-order reason on routes: "${topReason[0]}" (${topReason[1]} times in 2 weeks). This is a fixable revenue leak.`)

  const si = stockIntelligence(data)
  if (si.reorder.length) out.push(`${si.reorder.length} fast movers are under 7 days of stock cover — stockouts here directly hit route productivity.`)

  const active = data.schemes.filter(s => new Date(s.end_date) >= new Date())
  active.forEach(s => {
    const { roi } = schemeRoi(s)
    const uptake = Math.round((s.participating_ids.length / s.target_count) * 100)
    if (uptake < 50) out.push(`Scheme "${s.name}" has only ${uptake}% retailer uptake. Push it on this week's beats before it expires.`)
    else if (roi > 50) out.push(`Scheme "${s.name}" is delivering ${roi}% ROI — consider extending or widening it.`)
  })

  return out.slice(0, 8)
}

export function commandKpis(data: OiDataset, scores: TrustScore[]) {
  const t = today()
  const last7 = data.orders.filter(o => (t.getTime() - new Date(o.date).getTime()) / DAY <= 7)
  const prev7 = data.orders.filter(o => { const d = (t.getTime() - new Date(o.date).getTime()) / DAY; return d > 7 && d <= 14 })
  const sales7 = last7.reduce((a, o) => a + o.amount, 0)
  const salesPrev = prev7.reduce((a, o) => a + o.amount, 0)
  const outstanding = scores.reduce((a, s) => a + s.outstanding, 0)
  const overdue = scores.reduce((a, s) => a + s.overdue, 0)
  const collected7 = data.visits.filter(v => (t.getTime() - new Date(v.date).getTime()) / DAY <= 7).reduce((a, v) => a + v.collected_amount, 0)
  const si = stockIntelligence(data)
  return {
    sales7, salesGrowth: salesPrev ? Math.round(((sales7 - salesPrev) / salesPrev) * 100) : 0,
    outstanding, overdue, collected7,
    stockValue: si.totalValue,
    activeRetailers: new Set(last7.map(o => o.retailer_id)).size,
    totalRetailers: data.retailers.length,
    avgTrust: Math.round(scores.reduce((a, s) => a + s.score, 0) / (scores.length || 1))
  }
}

export const fmtINR = (n: number) => {
  if (Math.abs(n) >= 10000000) return `₹${(n / 10000000).toFixed(2)}Cr`
  if (Math.abs(n) >= 100000) return `₹${(n / 100000).toFixed(1)}L`
  if (Math.abs(n) >= 1000) return `₹${(n / 1000).toFixed(1)}K`
  return `₹${Math.round(n)}`
}
