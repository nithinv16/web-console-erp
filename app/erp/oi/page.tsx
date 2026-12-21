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
  computeTrustScores, buildAlerts, ruleInsights, commandKpis, agingBuckets, creditForecast, salesTrend, visitPlan, fmtINR
} from '@/lib/oi/scoring'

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
      const res = await fetch('/oi-api/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          metrics: { ...kpis, collectionsForecast: forecast, receivablesAging: aging.map(b => ({ bucket: b.label, amount: Math.round(b.amount), bills: b.count })) },
          ruleInsights: computed.insights,
        })
      })
      const json = await res.json()
      if (json.narrative) setAiNarrative(json.narrative)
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
