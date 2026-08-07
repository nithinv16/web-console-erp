'use client'

import React, { useMemo } from 'react'
import {
  Box, Card, CardContent, Grid, Typography, Stack, Chip, Table, TableHead, TableRow,
  TableCell, TableBody
} from '@mui/material'
import { useRouter } from 'next/navigation'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import { useOiData, PageHeader, LoadingGrid, KpiCard, GradeChip, DemoBanner } from '@/components/oi/OiWidgets'
import { computeTrustScores, agingBuckets, creditForecast, fmtINR } from '@/lib/oi/scoring'

export default function CreditDeskPage() {
  const data = useOiData()
  const router = useRouter()

  const view = useMemo(() => {
    if (!data) return null
    const scores = computeTrustScores(data)
    const aging = agingBuckets(data.invoices)
    const forecast = creditForecast(data, scores)
    const retMap = new Map(data.retailers.map(r => [r.id, r]))
    const repByRetailer = new Map<string, string>()
    data.routes.forEach(rt => rt.retailer_ids.forEach(rid => {
      const rep = data.reps.find(x => x.id === rt.rep_id)
      if (rep) repByRetailer.set(rid, rep.name)
    }))
    const overdueList = scores.filter(s => s.overdue > 0)
      .sort((a, b) => b.overdue - a.overdue)
      .map(s => ({ ...s, retailer: retMap.get(s.retailer_id)!, rep: repByRetailer.get(s.retailer_id) || '—' }))
    return { scores, aging, forecast, overdueList }
  }, [data])

  if (!data || !view) return <LoadingGrid />
  const { aging, forecast, overdueList } = view

  const totalOutstanding = view.scores.reduce((a, s) => a + s.outstanding, 0)
  const totalOverdue = view.scores.reduce((a, s) => a + s.overdue, 0)

  return (
    <Box data-testid="oi-credit-page">
      <DemoBanner source={data.source} />
      <PageHeader
        title="Credit & Collections Desk"
        subtitle="Who owes what, when it will realistically come in, and who to chase first — forecast weighted by each retailer's payment reliability"
      />

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} md={3}><KpiCard testId="credit-kpi-outstanding" label="Total outstanding" value={fmtINR(totalOutstanding)} color="#EF4444" sub={`${view.scores.reduce((a, s) => a + s.open_invoices, 0)} open invoices`} /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="credit-kpi-overdue" label="Overdue" value={fmtINR(totalOverdue)} color="#DC2626" sub={`${overdueList.length} retailers`} /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="credit-kpi-forecast7" label="Expected in 7 days" value={fmtINR(forecast[0].expected)} color="#10B981" sub={`${fmtINR(forecast[0].atRisk)} at risk`} /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="credit-kpi-forecast30" label="Expected in 30 days" value={fmtINR(forecast.reduce((a, f) => a + f.expected, 0))} color="#3B82F6" /></Grid>
      </Grid>

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={12} md={6}>
          <Card data-testid="aging-chart">
            <CardContent>
              <Typography variant="h6" sx={{ mb: 1 }}>Receivables Aging (₹K)</Typography>
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={aging.map(b => ({ label: b.label, Amount: Math.round(b.amount / 1000), Bills: b.count }))}>
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#8A93A3" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#8A93A3" }} />
                  <Tooltip formatter={(v: any, n: any) => [n === 'Amount' ? `₹${v}K` : v, n]} />
                  <Bar dataKey="Amount" fill="#EF4444" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={6}>
          <Card data-testid="reliability-forecast-chart">
            <CardContent>
              <Typography variant="h6" sx={{ mb: 1 }}>Collection Forecast (reliability-weighted, ₹K)</Typography>
              <ResponsiveContainer width="100%" height={230}>
                <BarChart data={forecast.map(f => ({ window: f.window, Expected: Math.round(f.expected / 1000), 'At risk': Math.round(f.atRisk / 1000) }))}>
                  <XAxis dataKey="window" tick={{ fontSize: 11, fill: "#8A93A3" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#8A93A3" }} />
                  <Tooltip formatter={(v: any) => [`₹${v}K`]} />
                  <Legend />
                  <Bar dataKey="Expected" stackId="a" fill="#10B981" />
                  <Bar dataKey="At risk" stackId="a" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Card>
        <CardContent>
          <Typography variant="h6" sx={{ mb: 1 }}>Collection Priority List</Typography>
          <Typography variant="caption" color="text.secondary">Sorted by overdue exposure. Assign to the rep who runs that retailer&apos;s beat.</Typography>
          <Table size="small" data-testid="collection-priority-table" sx={{ mt: 1 }}>
            <TableHead>
              <TableRow>
                <TableCell>Retailer</TableCell><TableCell>Trust</TableCell><TableCell>Beat rep</TableCell>
                <TableCell align="right">Overdue</TableCell><TableCell align="right">Total outstanding</TableCell>
                <TableCell align="right">Avg delay</TableCell><TableCell>Action</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {overdueList.map(o => (
                <TableRow key={o.retailer_id} hover sx={{ cursor: 'pointer' }} data-testid={`overdue-row-${o.retailer_id}`}
                  onClick={() => router.push(`/erp/oi/retailers/${o.retailer_id}`)}>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{o.retailer.name}</Typography>
                    <Typography variant="caption" color="text.secondary">{o.retailer.area}</Typography>
                  </TableCell>
                  <TableCell><GradeChip grade={o.grade} /></TableCell>
                  <TableCell>{o.rep}</TableCell>
                  <TableCell align="right" sx={{ color: 'error.main', fontWeight: 700 }}>{fmtINR(o.overdue)}</TableCell>
                  <TableCell align="right">{fmtINR(o.outstanding)}</TableCell>
                  <TableCell align="right">{o.avg_delay_days}d</TableCell>
                  <TableCell>
                    <Chip size="small"
                      label={o.grade === 'Risk' ? 'Stop supply + collect' : o.avg_delay_days > 15 ? 'Visit + firm reminder' : 'Remind on next beat'}
                      color={o.grade === 'Risk' ? 'error' : o.avg_delay_days > 15 ? 'warning' : 'default'}
                      variant="outlined" />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </Box>
  )
}
