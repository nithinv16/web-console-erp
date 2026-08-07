'use client'

import React, { useMemo, useState } from 'react'
import {
  Box, Grid, Card, CardContent, Typography, Chip, Stack, Button, List, ListItem,
  ListItemText, Divider, CircularProgress
} from '@mui/material'
import { AutoAwesome, ArrowForward } from '@mui/icons-material'
import { useRouter } from 'next/navigation'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, LineChart, Line, CartesianGrid
} from 'recharts'
import { useOiData, KpiCard, PageHeader, LoadingGrid, SeverityChip, DemoBanner } from '@/components/oi/OiWidgets'
import {
  computeTrustScores, buildAlerts, ruleInsights, commandKpis, agingBuckets, creditForecast, fmtINR
} from '@/lib/oi/scoring'

export default function CommandCenterPage() {
  const data = useOiData()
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
      aging: agingBuckets(data.invoices),
      forecast: creditForecast(data, scores)
    }
  }, [data])

  const salesTrend = useMemo(() => {
    if (!data) return []
    const byDay = new Map<string, number>()
    data.orders.forEach(o => byDay.set(o.date, (byDay.get(o.date) || 0) + o.amount))
    return [...byDay.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-30)
      .map(([date, amount]) => ({ date: date.slice(5), amount: Math.round(amount / 1000) }))
  }, [data])

  const generateBriefing = async () => {
    if (!computed) return
    setAiLoading(true)
    setAiMessage(null)
    try {
      const res = await fetch('/oi-api/insights', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ metrics: computed.kpis, ruleInsights: computed.insights })
      })
      const json = await res.json()
      if (json.narrative) setAiNarrative(json.narrative)
      else setAiMessage(json.message || json.error || 'AI narrative unavailable')
    } catch {
      setAiMessage('Could not reach the insights service')
    } finally {
      setAiLoading(false)
    }
  }

  if (!data || !computed) return <LoadingGrid />
  const { kpis, alerts, insights, aging, forecast } = computed

  const todayDow = new Date().getDay()
  const todaysRoutes = data.routes.filter(r => r.day === todayDow)

  return (
    <Box data-testid="oi-command-center">
      <DemoBanner source={data.source} />
      <PageHeader
        title="Command Center"
        subtitle="Cross-module operational intelligence — sales, credit, field force, stock, schemes and market in one cockpit"
        action={
          <Button data-testid="generate-ai-briefing-btn" variant="contained" startIcon={aiLoading ? <CircularProgress size={16} color="inherit" /> : <AutoAwesome />} onClick={generateBriefing} disabled={aiLoading}>
            AI Morning Briefing
          </Button>
        }
      />

      {(aiNarrative || aiMessage) && (
        <Card data-testid="ai-briefing-panel" sx={{
          mb: 3, borderRadius: 0, border: '2px solid var(--brutal)', boxShadow: 'var(--shadow-brutal)',
          bgcolor: aiNarrative ? '#0A0B10' : '#FFCC00', color: aiNarrative ? '#fff' : '#0A0B10'
        }}>
          <CardContent>
            <Typography variant="subtitle2" sx={{ opacity: 0.7, mb: 1 }}>
              {aiNarrative ? 'AI MORNING BRIEFING' : 'AI NARRATIVE UNAVAILABLE'}
            </Typography>
            <Typography variant="body1" sx={{ whiteSpace: 'pre-line' }}>{aiNarrative || aiMessage}</Typography>
          </CardContent>
        </Card>
      )}

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} md={3}>
          <KpiCard testId="kpi-sales-7d" label="Sales (last 7 days)" value={fmtINR(kpis.sales7)} color="#FF7D00"
            sub={<span style={{ color: kpis.salesGrowth >= 0 ? '#10B981' : '#EF4444' }}>{kpis.salesGrowth >= 0 ? '▲' : '▼'} {Math.abs(kpis.salesGrowth)}% vs prev week</span>} />
        </Grid>
        <Grid item xs={6} md={3}>
          <KpiCard testId="kpi-outstanding" label="Outstanding credit" value={fmtINR(kpis.outstanding)} color="#EF4444"
            sub={`${fmtINR(kpis.overdue)} overdue`} />
        </Grid>
        <Grid item xs={6} md={3}>
          <KpiCard testId="kpi-collections" label="Collected (7 days)" value={fmtINR(kpis.collected7)} color="#10B981"
            sub={`Forecast next 7d: ${fmtINR(forecast[0].expected)}`} />
        </Grid>
        <Grid item xs={6} md={3}>
          <KpiCard testId="kpi-retailers" label="Active retailers" value={`${kpis.activeRetailers}/${kpis.totalRetailers}`} color="#3B82F6"
            sub={`Avg trust score ${kpis.avgTrust}`} />
        </Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid item xs={12} md={7}>
          <Card sx={{ mb: 2 }} data-testid="sales-momentum-chart">
            <CardContent>
              <Typography variant="h6" sx={{ mb: 1 }}>Sales Momentum (30 days, ₹K/day)</Typography>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={salesTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(138,147,163,0.25)" />
                  <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#8A93A3" }} interval={4} />
                  <YAxis tick={{ fontSize: 11, fill: "#8A93A3" }} />
                  <Tooltip formatter={(v: any) => [`₹${v}K`, 'Sales']} />
                  <Line type="monotone" dataKey="amount" stroke="#FF7D00" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          <Card data-testid="receivables-aging-chart">
            <CardContent>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                <Typography variant="h6">Receivables Aging</Typography>
                <Button data-testid="goto-credit-btn" size="small" endIcon={<ArrowForward />} onClick={() => router.push('/erp/oi/credit')}>Credit desk</Button>
              </Stack>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={aging.map(b => ({ ...b, amountL: Math.round(b.amount / 1000) }))}>
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#8A93A3" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#8A93A3" }} />
                  <Tooltip formatter={(v: any) => [`₹${v}K`, 'Amount']} />
                  <Bar dataKey="amountL" fill="#EF4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={5}>
          <Card sx={{ mb: 2, borderRadius: 0, border: '2px solid var(--brutal)', boxShadow: 'var(--shadow-brutal)' }} data-testid="alerts-feed">
            <CardContent>
              <Typography variant="h6" sx={{ mb: 1 }}>Live Alerts ({alerts.length})</Typography>
              <List dense sx={{ maxHeight: 280, overflow: 'auto' }}>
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
              <Typography variant="h6" sx={{ mb: 1 }}>Detected Insights</Typography>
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
                <Typography variant="h6">Today&apos;s Beats</Typography>
                <Button size="small" endIcon={<ArrowForward />} onClick={() => router.push('/erp/oi/routes')}>Route board</Button>
              </Stack>
              {todaysRoutes.length === 0 && <Typography variant="body2" color="text.secondary">No beats scheduled today (Sunday off).</Typography>}
              {todaysRoutes.map(r => {
                const rep = data.reps.find(x => x.id === r.rep_id)
                return (
                  <Stack key={r.id} direction="row" justifyContent="space-between" sx={{ py: 0.75 }}>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{r.name}</Typography>
                    <Typography variant="body2" color="text.secondary">{rep?.name} · {r.retailer_ids.length} outlets</Typography>
                  </Stack>
                )
              })}
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  )
}
