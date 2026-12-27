'use client'
/**
 * Financial reports from the seller's own books: profit & loss, GST summary,
 * receivables ageing and cash received, for a chosen period.
 *
 * Sources: sales invoices and credit notes (credit notes carry negative amounts),
 * delivered DukaaOn app orders that were not invoiced, expenses, payroll, received
 * purchase orders and customer payments. Cost of goods sold uses the cost recorded on
 * each sale's stock movement at the time of the sale (from 24 Dec 2026); older sales
 * without one fall back to the product's current average stock cost; the page says so.
 */
import { useEffect, useMemo, useState } from 'react'
import {
  Alert, Button, Card, CardContent, Divider, Grid, LinearProgress, MenuItem, Table, TableBody, TableCell, TableHead,
  TableRow, TextField, Typography, Link,
} from '@mui/material'
import { useRouter } from 'next/navigation'
import { Download } from '@mui/icons-material'
import PageShell from '@/components/erp/PageShell'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'
import { recordedUnitCosts, weightedAverageCosts } from '@/lib/services/inventory-cost'
import { fetchAllRows } from '@/lib/utils/fetch-all'

const money = (n: number) => `${Number(n) < 0 ? '−' : ''}₹${Math.abs(Number(n || 0)).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

function periodRange(key: string): [string, string] {
  const now = new Date()
  const fyStartYear = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1
  switch (key) {
    case 'last_month': return [ymd(new Date(now.getFullYear(), now.getMonth() - 1, 1)), ymd(new Date(now.getFullYear(), now.getMonth(), 0))]
    case 'this_quarter': {
      const q = Math.floor(((now.getMonth() + 9) % 12) / 3) // FY quarters from April
      const start = new Date(fyStartYear, 3 + q * 3, 1)
      return [ymd(start), ymd(new Date(start.getFullYear(), start.getMonth() + 3, 0))]
    }
    case 'this_fy': return [`${fyStartYear}-04-01`, `${fyStartYear + 1}-03-31`]
    case 'last_fy': return [`${fyStartYear - 1}-04-01`, `${fyStartYear}-03-31`]
    default: return [ymd(new Date(now.getFullYear(), now.getMonth(), 1)), ymd(new Date(now.getFullYear(), now.getMonth() + 1, 0))]
  }
}

export default function FinancialReportsPage() {
  const router = useRouter()
  const { user } = useAuth()
  const sellerId = user?.id || ''
  const [period, setPeriod] = useState('this_month')
  const [custom, setCustom] = useState<[string, string]>(periodRange('this_month'))
  const [data, setData] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [from, to] = period === 'custom' ? custom : periodRange(period)

  useEffect(() => {
    if (!sellerId) return
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setError(null)
      try {
        const db = createClient() as any
        // Every read is paged: one PostgREST response stops at 1,000 rows.
        const all = (build: () => any) => fetchAllRows(build)
        const [inv, invAll, orders, exp, pay, payroll, pos, stock] = await Promise.all([
          all(() => db.from('invoices').select('id, invoice_type, status, taxable_amount, cgst_amount, sgst_amount, igst_amount, total_amount, source_order_id, reverses_invoice_id, items:invoice_items(product_id, quantity)')
            .eq('seller_id', sellerId).not('status', 'in', '(draft,cancelled)').gte('invoice_date', from).lte('invoice_date', to).order('id')),
          all(() => db.from('invoices').select('id, invoice_number, invoice_date, due_date, balance_amount, reverses_invoice_id, customer:customers(business_name)')
            .eq('seller_id', sellerId).eq('invoice_type', 'sales').not('status', 'in', '(draft,cancelled)').is('reverses_invoice_id', null).gt('balance_amount', 0).order('id')),
          all(() => db.from('orders').select('id, status, total_amount, items, actual_delivery_date, updated_at, created_at').eq('seller_id', sellerId).eq('status', 'delivered').order('id')),
          all(() => db.from('expenses').select('amount, tax_amount, category').eq('seller_id', sellerId).gte('expense_date', from).lte('expense_date', to).order('id')),
          all(() => db.from('payments').select('amount, payment_method, payment_type').eq('seller_id', sellerId).neq('status', 'cancelled').gte('payment_date', from).lte('payment_date', to).order('id')),
          all(() => db.from('payroll_records').select('gross_pay, status, period_month').eq('seller_id', sellerId).in('status', ['approved', 'paid']).gte('period_month', from.slice(0, 8) + '01').lte('period_month', to).order('id')),
          all(() => db.from('purchase_orders').select('subtotal, tax_amount, total_amount, status, received_at').eq('seller_id', sellerId).in('status', ['received', 'partially_received']).order('id')),
          all(() => db.from('inventory_stock').select('product_id, average_cost, quantity').eq('seller_id', sellerId).order('id')),
        ])
        // Cost recorded on each sale's own stock movements (invoice lines, delivered app
        // orders, and the invoices that credit notes reverse), so a past sale keeps its
        // profit when the average cost later changes.
        const refIds = Array.from(new Set([
          ...inv.map((i: any) => i.source_order_id || i.id),
          ...inv.map((i: any) => i.reverses_invoice_id).filter(Boolean),
          ...orders.map((o: any) => o.id),
        ]))
        const moves: any[] = []
        for (let i = 0; i < refIds.length; i += 150) {
          const chunk = refIds.slice(i, i + 150)
          moves.push(...await all(() => db.from('inventory_transactions')
            .select('reference_id, product_id, quantity, unit_cost')
            .eq('seller_id', sellerId).eq('transaction_type', 'out').in('reference_type', ['invoice', 'order'])
            .in('reference_id', chunk).order('id')))
        }
        if (!cancelled) setData({ inv, invAll, orders, exp, pay, payroll, pos, stock, moves })
      } catch (e: any) {
        if (!cancelled) setError(e.message || 'Could not load the reports')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => { cancelled = true }
  }, [sellerId, from, to])

  const r = useMemo(() => {
    if (!data) return null
    const inRange = (d: string | null | undefined) => !!d && d.slice(0, 10) >= from && d.slice(0, 10) <= to
    const sales = (data.inv || []).filter((i: any) => i.invoice_type === 'sales')
    const invoicedOrders = new Set(sales.map((i: any) => i.source_order_id).filter(Boolean))
    const salesTaxable = sales.reduce((s: number, i: any) => s + Number(i.taxable_amount || 0), 0)
    const appOrders = (data.orders || [])
      .filter((o: any) => !invoicedOrders.has(o.id) && inRange(o.actual_delivery_date || o.updated_at || o.created_at))
    const appSales = appOrders.reduce((s: number, o: any) => s + Number(o.total_amount || 0), 0)
    // Fallback for sales with no recorded cost: current average cost, quantity-weighted
    // over the product's warehouse rows (a plain mean when none has stock left).
    const avgCost = weightedAverageCosts(data.stock || [])
    // Unit cost at sale, per (sale reference, product), from the recorded movements.
    const saleCost = recordedUnitCosts(data.moves || [])
    // Recorded cost first; today's average cost only as a labelled estimate (counted in
    // cogsEstimated so the report says how much of the cost is not recorded).
    let cogsEstimated = 0
    const costOf = (ref: string | null | undefined, productId: string): number | undefined =>
      (ref ? saleCost.get(`${ref}|${productId}`) : undefined) ?? avgCost.get(productId)
    const isEstimate = (ref: string | null | undefined, productId: string) => !(ref && saleCost.has(`${ref}|${productId}`))
    let cogs = 0
    let cogsUnpriced = 0
    for (const i of sales) for (const it of i.items || []) {
      if (!it.product_id) continue
      // A credit note is costed like the invoice it reverses; an invoice made from an app
      // order like the order's delivery movement.
      const ref = i.reverses_invoice_id || i.source_order_id || i.id
      const c = costOf(ref, it.product_id)
      if (c == null) { cogsUnpriced++; continue }
      cogs += Number(it.quantity) * c // credit-note lines carry negative quantities
      if (isEstimate(ref, it.product_id)) cogsEstimated += Number(it.quantity) * c
    }
    // App orders: lines linked to a product are costed the same way. Custom lines (typed
    // in by the retailer, product_id null) have no cost, so gross profit on them is overstated.
    let appUncosted = 0
    for (const o of appOrders) for (const it of (Array.isArray(o.items) ? o.items : [])) {
      const c = it?.product_id ? costOf(o.id, it.product_id) : undefined
      if (c == null) { appUncosted += Number(it?.price || 0) * Number(it?.quantity || 0); continue }
      cogs += Number(it.quantity || 0) * c
      if (isEstimate(o.id, it.product_id)) cogsEstimated += Number(it.quantity || 0) * c
    }
    const expenses = (data.exp || []).reduce((s: number, e: any) => s + Number(e.amount || 0) - Number(e.tax_amount || 0), 0)
    const expenseGst = (data.exp || []).reduce((s: number, e: any) => s + Number(e.tax_amount || 0), 0)
    const byCategory = new Map<string, number>()
    for (const e of data.exp || []) byCategory.set(e.category, (byCategory.get(e.category) || 0) + Number(e.amount || 0) - Number(e.tax_amount || 0))
    const payroll = (data.payroll || []).reduce((s: number, p: any) => s + Number(p.gross_pay || 0), 0)
    const revenue = salesTaxable + appSales
    const grossProfit = revenue - cogs
    const netProfit = grossProfit - expenses - payroll

    const cgst = sales.reduce((s: number, i: any) => s + Number(i.cgst_amount || 0), 0)
    const sgst = sales.reduce((s: number, i: any) => s + Number(i.sgst_amount || 0), 0)
    const igst = sales.reduce((s: number, i: any) => s + Number(i.igst_amount || 0), 0)
    const purchasesInRange = (data.pos || []).filter((p: any) => inRange(p.received_at))
    const purchaseGst = purchasesInRange.reduce((s: number, p: any) => s + Number(p.tax_amount || 0), 0)
    const purchases = purchasesInRange.reduce((s: number, p: any) => s + Number(p.subtotal || 0), 0)
    const outputGst = cgst + sgst + igst
    const inputGst = purchaseGst + expenseGst

    const today = new Date()
    const buckets = [0, 0, 0, 0]
    const debtors = (data.invAll || []).map((i: any) => {
      const due = new Date(i.due_date || i.invoice_date)
      const days = Math.max(0, Math.floor((today.getTime() - due.getTime()) / 86400000))
      buckets[days <= 30 ? 0 : days <= 60 ? 1 : days <= 90 ? 2 : 3] += Number(i.balance_amount)
      return { ...i, days }
    }).sort((a: any, b: any) => b.days - a.days)

    const received = (data.pay || []).filter((p: any) => p.payment_type !== 'outgoing')
    const byMethod = new Map<string, number>()
    for (const p of received) byMethod.set(String(p.payment_method || 'other').toLowerCase(), (byMethod.get(String(p.payment_method || 'other').toLowerCase()) || 0) + Number(p.amount || 0))

    return {
      salesTaxable, appSales, appUncosted, revenue, cogs, cogsUnpriced, cogsEstimated, grossProfit, expenses, byCategory: Array.from(byCategory.entries()).sort((a, b) => b[1] - a[1]),
      payroll, netProfit, cgst, sgst, igst, outputGst, inputGst, purchases, debtors, buckets,
      cashIn: received.reduce((s: number, p: any) => s + Number(p.amount || 0), 0), byMethod: Array.from(byMethod.entries()),
    }
  }, [data, from, to])

  const exportCsv = () => {
    if (!r) return
    const rows: Array<[string, number]> = [
      ['Sales (taxable value, net of credit notes)', r.salesTaxable], ['DukaaOn app sales not invoiced', r.appSales],
      ['Revenue', r.revenue], ['Cost of goods sold', r.cogs], ['Gross profit', r.grossProfit],
      ...r.byCategory.map(([k, v]) => [`Expense: ${k}`, v] as [string, number]), ['Payroll (gross)', r.payroll], ['Net profit', r.netProfit],
      ['Output GST', r.outputGst], ['Input GST (purchases + expenses)', r.inputGst], ['Net GST (indicative)', r.outputGst - r.inputGst],
    ]
    const csv = '\uFEFF' + [['Line', 'Amount'], ...rows.map(([k, v]) => [k, v.toFixed(2)])]
      .map((cols) => cols.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\r\n')
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url
    a.download = `profit-and-loss_${from}_to_${to}.csv`
    a.click()
    URL.revokeObjectURL(url)
  }

  const line = (label: string, value: number, opts: { bold?: boolean; neg?: boolean; muted?: boolean } = {}) => (
    <TableRow>
      <TableCell sx={{ fontWeight: opts.bold ? 600 : 400, color: opts.muted ? 'text.secondary' : undefined, pl: opts.muted ? 4 : 2 }}>{label}</TableCell>
      <TableCell align="right" sx={{ fontWeight: opts.bold ? 600 : 400, color: value < 0 ? 'error.main' : undefined }}>{opts.neg ? `(${money(value)})` : money(value)}</TableCell>
    </TableRow>
  )

  return (
    <PageShell title="Financial Reports" subtitle="Profit & loss, GST, receivables and cash from your invoices, expenses and payroll."
      actions={
        <>
          <TextField select size="small" label="Period" value={period} onChange={(e) => setPeriod(e.target.value)} sx={{ minWidth: 180 }}>
            <MenuItem value="this_month">This month</MenuItem><MenuItem value="last_month">Last month</MenuItem>
            <MenuItem value="this_quarter">This quarter</MenuItem><MenuItem value="this_fy">This financial year</MenuItem>
            <MenuItem value="last_fy">Last financial year</MenuItem><MenuItem value="custom">Custom…</MenuItem>
          </TextField>
          {period === 'custom' && (
            <>
              <TextField size="small" type="date" label="From" value={custom[0]} onChange={(e) => setCustom([e.target.value, custom[1]])} InputLabelProps={{ shrink: true }} />
              <TextField size="small" type="date" label="To" value={custom[1]} onChange={(e) => setCustom([custom[0], e.target.value])} InputLabelProps={{ shrink: true }} />
            </>
          )}
          <Button variant="outlined" startIcon={<Download />} disabled={!r} onClick={exportCsv}>Export P&amp;L</Button>
        </>
      }>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>{new Date(from).toLocaleDateString('en-IN')} – {new Date(to).toLocaleDateString('en-IN')}</Typography>
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {r && (
        <Grid container spacing={2}>
          <Grid item xs={12} md={7}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>Profit &amp; loss</Typography>
                <Table size="small">
                  <TableBody>
                    {line('Sales (taxable value, net of returns)', r.salesTaxable)}
                    {r.appSales > 0 && line('DukaaOn app orders delivered, not invoiced', r.appSales)}
                    {line('Revenue', r.revenue, { bold: true })}
                    {line('Cost of goods sold', r.cogs, { neg: true })}
                    {line('Gross profit', r.grossProfit, { bold: true })}
                    {r.byCategory.map(([k, v]) => <TableRow key={k}><TableCell sx={{ pl: 4, color: 'text.secondary' }}>{k}</TableCell><TableCell align="right">({money(v)})</TableCell></TableRow>)}
                    {line('Expenses (excl. GST)', r.expenses, { neg: true })}
                    {line('Payroll (gross)', r.payroll, { neg: true })}
                    {line('Net profit', r.netProfit, { bold: true })}
                  </TableBody>
                </Table>
                <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 1 }}>
                  Cost of goods sold uses the cost at the time of each sale{r.cogsEstimated ? `; ${money(r.cogsEstimated)} of it is an estimate at today's average cost, for sales with no recorded cost` : ''}{r.cogsUnpriced ? `; ${r.cogsUnpriced} line(s) had no cost and count as zero` : ''}. Profit by bill and product (which leaves unknown costs out) is under Accounting → Profit by Bill & Product. Purchases received in this period: {money(r.purchases)}.
                </Typography>
                {r.appSales > 0 && (
                  <Alert severity="info" sx={{ mt: 1 }}>
                    DukaaOn app orders are counted at their order total, which includes GST.
                    {r.appUncosted > 0 && <> {money(r.appUncosted)} of them are items the retailer typed in, not linked to your products, so they have no cost and their profit is overstated. Create GST invoices for these orders (Sales Orders → DukaaOn app orders) to account for them properly.</>}
                  </Alert>
                )}
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} md={5}>
            <Card sx={{ mb: 2 }}>
              <CardContent>
                <Typography variant="h6" gutterBottom>GST summary</Typography>
                <Table size="small">
                  <TableBody>
                    {line('CGST collected', r.cgst, { muted: true })}
                    {line('SGST collected', r.sgst, { muted: true })}
                    {line('IGST collected', r.igst, { muted: true })}
                    {line('Output GST', r.outputGst, { bold: true })}
                    {line('Input GST (purchases + expenses)', r.inputGst)}
                    {line('Net GST payable (indicative)', r.outputGst - r.inputGst, { bold: true })}
                  </TableBody>
                </Table>
                <Typography variant="caption" color="text.secondary">
                  Claim input credit only after matching GSTR-2B on{' '}
                  <Link component="button" variant="caption" onClick={() => router.push('/erp/accounting/gst-reconciliation')}>GST Reconciliation</Link>.
                </Typography>
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>Cash received</Typography>
                <Typography variant="h5">{money(r.cashIn)}</Typography>
                {r.byMethod.map(([k, v]) => <Typography key={k} variant="body2" color="text.secondary">{k.replace('_', ' ')}: {money(v)}</Typography>)}
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>Receivables (today)</Typography>
                <Grid container spacing={2} sx={{ mb: 1 }}>
                  {['0–30 days', '31–60 days', '61–90 days', 'Over 90 days'].map((k, i) => (
                    <Grid item xs={6} md={3} key={k}><Typography color="text.secondary">{k}</Typography><Typography variant="h6" color={i === 3 && r.buckets[3] > 0 ? 'error.main' : undefined}>{money(r.buckets[i])}</Typography></Grid>
                  ))}
                </Grid>
                <Divider sx={{ my: 1 }} />
                {r.debtors.length === 0 ? <Typography color="text.secondary">Nothing outstanding.</Typography> : (
                  <Table size="small">
                    <TableHead><TableRow><TableCell>Invoice</TableCell><TableCell>Customer</TableCell><TableCell align="right">Days overdue</TableCell><TableCell align="right">Balance</TableCell></TableRow></TableHead>
                    <TableBody>
                      {r.debtors.slice(0, 20).map((d: any) => (
                        <TableRow key={d.id}><TableCell>{d.invoice_number}</TableCell><TableCell>{d.customer?.business_name || 'Walk-in'}</TableCell><TableCell align="right">{d.days}</TableCell><TableCell align="right">{money(d.balance_amount)}</TableCell></TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      )}
    </PageShell>
  )
}
