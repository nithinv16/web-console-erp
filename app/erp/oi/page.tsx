'use client'

import React, { useMemo, useState } from 'react'
import {
  Box, Grid, Card, CardContent, Typography, Chip, Stack, Button, List, ListItem,
  ListItemText, Divider, CircularProgress
} from '@mui/material'
import { AutoAwesome, ArrowForward, Refresh } from '@mui/icons-material'
import { useRouter } from 'next/navigation'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid
} from 'recharts'
import PageShell from '@/components/erp/PageShell'
import { useOiData, KpiCard, OiLoading, OiEmpty, SeverityChip } from '@/components/oi/OiWidgets'
import {
  computeTrustScores, buildAlerts, ruleInsights, commandKpis, agingBuckets, creditForecast, salesTrend, visitPlan, stockIntelligence, fmtINR
} from '@/lib/oi/scoring'
import { localDate } from '@/lib/services/print-document'

/**
 * The panel shows plain text. Drop Markdown the model may still add (bold markers,
 * # headings, a "Morning briefing" style title line) so no raw ** reaches the seller.
 */
function plainText(s: string): string {
  return s
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/__(.+?)__/g, '$1')
    .replace(/^#{1,6}\s*/gm, '')
    .replace(/^\s*[-*]\s+/gm, '• ')
    .replace(/^(?:good\s+\w+[,!.]?\s*)?(?:\w+\s+)?briefing:?\s*$/im, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export default function CommandCenterPage() {
  const { data, error, reload } = useOiData()
  const router = useRouter()
  const [aiNarrative, setAiNarrative] = useState<string | null>(null)
  const [aiMessage, setAiMessage] = useState<string | null>(null)
  const [aiLoading, setAiLoading] = useState(false)

  const computed = useMemo(() => {
    if (!data) return null
    const scores = computeTrustScores(data)
    return {
      scores,
      kpis: commandKpis(data, scores),
      alerts: buildAlerts(data, scores),
      insights: ruleInsights(data, scores),
      aging: agingBuckets(data.receivables),
      forecast: creditForecast(data, scores),
      trend: salesTrend(data, 30),
      plan: visitPlan(data, scores).filter(p => p.priority > 0).slice(0, 5),
    }
  }, [data])

  const generateBriefing = async () => {
    if (!computed) return
    setAiLoading(true)
    setAiMessage(null)
    try {
      const { kpis, forecast, aging } = computed
      // Amounts go out already formatted in rupees with plain labels. Given bare numbers
      // the model guessed units (₹360 became "360K", ₹3,000 became "3L").
      const rupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`
      const metrics = {
        'Sales, last 7 days': rupees(kpis.sales7),
        'Sales, the 7 days before that': rupees(kpis.salesPrev7),
        'Sales, last 30 days': rupees(kpis.sales30),
        'Sales change vs previous 7 days': kpis.salesGrowth == null ? 'not comparable (no sales in the previous 7 days)' : `${kpis.salesGrowth}%`,
        'Outstanding credit (unpaid invoices)': rupees(kpis.outstanding),
        'Overdue credit': rupees(kpis.overdue),
        'Payments collected, last 7 days': rupees(kpis.collected7),
        'Customers who bought in the last 30 days': `${kpis.activeRetailers} of ${kpis.totalRetailers}`,
        'Average trust score': kpis.avgTrust == null ? 'no customer has credit history yet' : `${kpis.avgTrust} (${kpis.scoredRetailers} customers scored)`,
        'Stock value at cost': rupees(kpis.stockValue),
        'Customer visits, last 7 days': String(kpis.visits7),
        'DukaaOn app orders waiting to be accepted': `${kpis.pendingAppOrders} (${rupees(kpis.pendingAppAmount)})`,
        'Expected collections': forecast.map(f => `${f.window}: ${rupees(f.expected)} expected, ${rupees(f.atRisk)} at risk`),
        'Unpaid invoices by days overdue': aging.map(b => `${b.label}: ${rupees(b.amount)} in ${b.count} bills`),
      }
      // The seller's own named records, so the briefing can say which customer and which
      // product. The server keeps only these fields and caps each list.
      const retailerById = new Map(data!.retailers.map(r => [r.id, r]))
      const daysAgo = (d: string | null) => {
        if (!d) return 'never'
        const n = Math.round((new Date(localDate()).getTime() - new Date(d).getTime()) / 86400000)
        return n <= 0 ? 'today' : `${n} days ago`
      }
      const qty = (n: number, unit: string) => `${Math.round(n * 100) / 100}${unit ? ` ${unit}` : ''}`
      const stock = stockIntelligence(data!)
      const details = {
        topCustomers: computed.scores.filter(s => s.total_business_90d > 0)
          .sort((a, b) => b.total_business_90d - a.total_business_90d).slice(0, 5)
          .map(s => {
            const r = retailerById.get(s.retailer_id)!
            return {
              name: r.name, area: r.area, channel: r.channel === 'app' ? 'DukaaOn app' : 'direct',
              business90: rupees(s.total_business_90d), outstanding: rupees(s.outstanding), overdue: rupees(s.overdue),
              lastOrder: daysAgo(s.last_sale), lastVisit: daysAgo(s.last_visit),
              trust: s.score == null ? 'no credit history' : `${s.score} (${s.grade})`,
            }
          }),
        toChase: computed.scores.filter(s => s.outstanding > 0)
          .sort((a, b) => b.overdue - a.overdue || b.outstanding - a.outstanding).slice(0, 5)
          .map(s => ({
            name: retailerById.get(s.retailer_id)!.name, overdue: rupees(s.overdue), outstanding: rupees(s.outstanding),
            avgDaysLate: s.avg_delay_days, lastVisit: daysAgo(s.last_visit),
          })),
        visitNext: computed.plan.map(p => ({ name: p.retailer.name, area: p.retailer.area, why: p.reasons.join('; ') })),
        reorder: stock.reorder.slice(0, 5).map(r => ({
          product: r.name, inStock: qty(r.qty, r.unit), soldLast30Days: qty(r.sold30, r.unit),
          daysOfStockLeft: r.cover, suggestedOrder: qty(r.suggestion, r.unit),
        })),
        notMoving: stock.dead_items.slice(0, 3).map(d => ({ product: d.name, inStock: qty(d.qty, d.unit), valueAtCost: rupees(d.value) })),
        alerts: computed.alerts.slice(0, 6).map(a => ({ severity: a.severity, message: a.message })),
      }
      const res = await fetch('/oi-api/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ metrics, details, staffCount: data!.staff.length, ruleInsights: computed.insights })
      })
      const json = await res.json()
      if (json.narrative) setAiNarrative(plainText(json.narrative))
      else setAiMessage(json.message || json.error || 'AI briefing unavailable')
    } catch {
      setAiMessage('Could not reach the insights service')
    } finally {
      setAiLoading(false)
    }
  }

  if (!data || !computed) return <PageShell title="Command Center"><OiLoading error={error} onRetry={() => reload(true)} /></PageShell>
  const { kpis, alerts, insights, aging, forecast, trend, plan } = computed
  const hasSales = trend.some(t => t.amount !== 0)
  const hasReceivables = aging.some(b => b.count > 0)

  return (
    <PageShell
      title="Command Center"
      subtitle="Sales, credit, stock and field visits from your own invoices, DukaaOn app orders, payments and stock."
      actions={
        <>
          <Button variant="outlined" startIcon={<Refresh />} onClick={() => reload(true)}>Refresh</Button>
          <Button data-testid="generate-ai-briefing-btn" variant="contained" startIcon={aiLoading ? <CircularProgress size={16} color="inherit" /> : <AutoAwesome />} onClick={generateBriefing} disabled={aiLoading}>
            AI briefing
          </Button>
        </>
      }
    >
      <Box data-testid="oi-command-center">
        {(aiNarrative || aiMessage) && (
          <Card data-testid="ai-briefing-panel" sx={{ mb: 3, borderLeft: `4px solid ${aiNarrative ? '#00B8D4' : '#F59E0B'}` }}>
            <CardContent>
              <Typography variant="subtitle2" color="text.secondary" sx={{ mb: 1 }}>
                {aiNarrative ? 'AI BRIEFING (from the numbers on this page)' : 'AI BRIEFING UNAVAILABLE'}
              </Typography>
              <Typography variant="body1" sx={{ whiteSpace: 'pre-line' }}>{aiNarrative || aiMessage}</Typography>
            </CardContent>
          </Card>
        )}

        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={6} md={3}>
            <KpiCard testId="kpi-sales-7d" label="Sales (last 7 days)" value={fmtINR(kpis.sales7)} color="#FF7D00"
              sub={kpis.salesGrowth == null
                ? `Previous 7 days: ${fmtINR(kpis.salesPrev7)}`
                : <Box component="span" sx={{ color: kpis.salesGrowth >= 0 ? '#10B981' : '#EF4444' }}>{kpis.salesGrowth >= 0 ? '▲' : '▼'} {Math.abs(kpis.salesGrowth)}% vs previous 7 days</Box>} />
          </Grid>
          <Grid item xs={6} md={3}>
            <KpiCard testId="kpi-outstanding" label="Outstanding credit" value={fmtINR(kpis.outstanding)} color="#EF4444"
              sub={`${fmtINR(kpis.overdue)} overdue`} />
          </Grid>
          <Grid item xs={6} md={3}>
            <KpiCard testId="kpi-collections" label="Collected (7 days)" value={fmtINR(kpis.collected7)} color="#10B981"
              sub={kpis.outstanding > 0 ? `Expected next 7 days: ${fmtINR(forecast[0].expected)}` : 'Payments recorded in ERP'} />
          </Grid>
          <Grid item xs={6} md={3}>
            <KpiCard testId="kpi-retailers" label="Customers buying (30 days)" value={`${kpis.activeRetailers}/${kpis.totalRetailers}`} color="#3B82F6"
              sub={kpis.avgTrust == null ? 'No credit history yet' : `Avg trust ${kpis.avgTrust} (${kpis.scoredRetailers} scored)`} />
          </Grid>
        </Grid>

        <Grid container spacing={2}>
          <Grid item xs={12} md={7}>
            <Card sx={{ mb: 2 }} data-testid="sales-momentum-chart">
              <CardContent>
                <Typography variant="h6">Sales, last 30 days</Typography>
                <Typography variant="caption" color="text.secondary">Issued invoices (net of credit notes) plus accepted DukaaOn app orders not yet invoiced. {fmtINR(kpis.sales30)} in total.</Typography>
                {hasSales ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <LineChart data={trend} margin={{ top: 12 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(138,147,163,0.25)" />
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#8A93A3' }} interval={4} />
                      <YAxis tick={{ fontSize: 11, fill: '#8A93A3' }} tickFormatter={(v) => fmtINR(Number(v))} width={64} />
                      <Tooltip formatter={(v: any) => [fmtINR(Number(v)), 'Sales']} />
                      <Line type="monotone" dataKey="amount" stroke="#FF7D00" strokeWidth={2} dot={false} />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <OiEmpty title="No sales in the last 30 days" text="Sales appear here when you issue invoices (ERP, POS) or accept DukaaOn app orders."
                    action={<Button size="small" onClick={() => router.push('/erp/accounting/invoices/new')}>Create invoice</Button>} />
                )}
              </CardContent>
            </Card>

            <Card data-testid="receivables-aging-chart">
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Typography variant="h6">Receivables by days overdue</Typography>
                  <Button data-testid="goto-credit-btn" size="small" endIcon={<ArrowForward />} onClick={() => router.push('/erp/oi/credit')}>Credit desk</Button>
                </Stack>
                {hasReceivables ? (
                  <ResponsiveContainer width="100%" height={200}>
                    <BarChart data={aging}>
                      <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#8A93A3' }} />
                      <YAxis tick={{ fontSize: 11, fill: '#8A93A3' }} tickFormatter={(v) => fmtINR(Number(v))} width={64} />
                      <Tooltip formatter={(v: any) => [fmtINR(Number(v)), 'Outstanding']} />
                      <Bar dataKey="amount" fill="#EF4444" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <OiEmpty title="Nothing outstanding" text="Unpaid balances on issued sales invoices show up here, grouped by how many days past the due date they are." />
                )}
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} md={5}>
            <Card sx={{ mb: 2 }} data-testid="alerts-feed">
              <CardContent>
                <Typography variant="h6" sx={{ mb: 1 }}>Alerts ({alerts.length})</Typography>
                {alerts.length === 0 && <Typography variant="body2" color="text.secondary">Nothing needs attention right now.</Typography>}
                <List dense sx={{ maxHeight: 300, overflow: 'auto' }}>
                  {alerts.map((a, i) => (
                    <ListItem key={i} data-testid={`alert-item-${i}`} sx={{ cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }} onClick={() => router.push(a.link)}>
                      <ListItemText
                        primary={<Stack direction="row" spacing={1} alignItems="center"><SeverityChip severity={a.severity} /><Chip size="small" variant="outlined" label={a.category} /></Stack>}
                        secondary={a.message}
                      />
                    </ListItem>
                  ))}
                </List>
              </CardContent>
            </Card>

            <Card sx={{ mb: 2 }} data-testid="insights-panel">
              <CardContent>
                <Typography variant="h6" sx={{ mb: 1 }}>What the numbers say</Typography>
                {insights.length === 0 && <Typography variant="body2" color="text.secondary">Not enough activity yet to draw conclusions.</Typography>}
                {insights.map((ins, i) => (
                  <Box key={i} sx={{ py: 1 }}>
                    <Typography variant="body2">• {ins}</Typography>
                    {i < insights.length - 1 && <Divider sx={{ mt: 1 }} />}
                  </Box>
                ))}
              </CardContent>
            </Card>

            <Card data-testid="todays-routes">
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Typography variant="h6">Visit next</Typography>
                  <Button size="small" endIcon={<ArrowForward />} onClick={() => router.push('/erp/oi/beat')}>Visit plan</Button>
                </Stack>
                {plan.length === 0 && <Typography variant="body2" color="text.secondary">No customer needs a visit right now.</Typography>}
                {plan.map(p => (
                  <Box key={p.retailer.id} sx={{ py: 0.75, cursor: 'pointer' }} onClick={() => router.push(`/erp/oi/retailers/${p.retailer.id}`)}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{p.retailer.name} <Typography component="span" variant="caption" color="text.secondary">· {p.retailer.area}</Typography></Typography>
                    <Typography variant="caption" color="text.secondary">{p.reasons.join(' · ')}</Typography>
                  </Box>
                ))}
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </Box>
    </PageShell>
  )
}
