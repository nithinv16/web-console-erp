'use client'

import React, { useMemo } from 'react'
import {
  Box, Card, CardContent, Grid, Typography, Stack, Chip, Avatar, LinearProgress, Table,
  TableHead, TableRow, TableCell, TableBody
} from '@mui/material'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import { useOiData, PageHeader, LoadingGrid, KpiCard, DemoBanner } from '@/components/oi/OiWidgets'
import { repPerformance, fmtINR } from '@/lib/oi/scoring'

export default function FieldForcePage() {
  const data = useOiData()

  const stats = useMemo(() => (data ? repPerformance(data) : []), [data])

  const noOrderReasons = useMemo(() => {
    if (!data) return [] as [string, number][]
    const m = new Map<string, number>()
    data.visits.filter(v => v.no_order_reason).forEach(v => m.set(v.no_order_reason!, (m.get(v.no_order_reason!) || 0) + 1))
    return [...m.entries()].sort((a, b) => b[1] - a[1])
  }, [data])

  if (!data) return <LoadingGrid />

  const totals = stats.reduce((a, s) => ({
    planned: a.planned + s.planned, productive: a.productive + s.productive,
    orderValue: a.orderValue + s.orderValue, collected: a.collected + s.collected
  }), { planned: 0, productive: 0, orderValue: 0, collected: 0 })

  const chartData = stats.map(s => ({ name: s.name.split(' ')[0], Booked: Math.round(s.orderValue / 1000), Collected: Math.round(s.collected / 1000) }))


  return (
    <Box data-testid="oi-field-force-page">
      <DemoBanner source={data.source} />
      <PageHeader
        title="Field Force Control"
        subtitle="Manpower visibility — who visited, who sold, who collected, and where the leaks are (last 2 weeks)"
      />

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} md={3}><KpiCard testId="ff-kpi-visits" label="Planned visits" value={String(totals.planned)} color="#3B82F6" sub={`${totals.productive} productive`} /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="ff-kpi-strike" label="Overall strike rate" value={`${totals.planned ? Math.round((totals.productive / totals.planned) * 100) : 0}%`} color="#FF7D00" sub="orders per visit" /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="ff-kpi-booked" label="Orders booked" value={fmtINR(totals.orderValue)} color="#10B981" /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="ff-kpi-collected" label="Payments collected" value={fmtINR(totals.collected)} color="#7C3AED" /></Grid>
      </Grid>

      <Grid container spacing={2}>
        <Grid item xs={12} md={7}>
          <Card sx={{ mb: 2 }}>
            <CardContent>
              <Typography variant="h6" sx={{ mb: 1 }}>Rep Scorecards</Typography>
              <Table size="small" data-testid="rep-scorecard-table">
                <TableHead>
                  <TableRow>
                    <TableCell>Rep</TableCell><TableCell align="right">Visits</TableCell>
                    <TableCell align="right">Missed</TableCell><TableCell align="right">Strike rate</TableCell>
                    <TableCell align="right">Avg order</TableCell><TableCell align="right">Booked</TableCell>
                    <TableCell align="right">Collected</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {[...stats].sort((a, b) => b.orderValue - a.orderValue).map(s => (
                    <TableRow key={s.rep_id} data-testid={`rep-row-${s.rep_id}`}>
                      <TableCell>
                        <Stack direction="row" spacing={1} alignItems="center">
                          <Avatar sx={{ width: 28, height: 28, fontSize: 13, bgcolor: '#FF7D00' }}>{s.name[0]}</Avatar>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>{s.name}</Typography>
                        </Stack>
                      </TableCell>
                      <TableCell align="right">{s.visited}/{s.planned}</TableCell>
                      <TableCell align="right" sx={{ color: s.missed > 3 ? 'error.main' : 'inherit' }}>{s.missed}</TableCell>
                      <TableCell align="right">
                        <Chip size="small" label={`${s.strikeRate}%`} color={s.strikeRate >= 60 ? 'success' : s.strikeRate >= 40 ? 'warning' : 'error'} variant="outlined" />
                      </TableCell>
                      <TableCell align="right">{fmtINR(s.avgOrderValue)}</TableCell>
                      <TableCell align="right">{fmtINR(s.orderValue)}</TableCell>
                      <TableCell align="right">{fmtINR(s.collected)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card data-testid="booked-vs-collected-chart">
            <CardContent>
              <Typography variant="h6" sx={{ mb: 1 }}>Booked vs Collected by Rep (₹K)</Typography>
              <ResponsiveContainer width="100%" height={240}>
                <BarChart data={chartData}>
                  <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#8A93A3" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#8A93A3" }} />
                  <Tooltip formatter={(v: any) => [`₹${v}K`]} />
                  <Legend />
                  <Bar dataKey="Booked" fill="#FF7D00" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Collected" fill="#10B981" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={5}>
          <Card data-testid="no-order-reasons-panel">
            <CardContent>
              <Typography variant="h6" sx={{ mb: 0.5 }}>Why Outlets Didn&apos;t Order</Typography>
              <Typography variant="caption" color="text.secondary">Structured no-order reasons from the field — your revenue leak map</Typography>
              <Box sx={{ mt: 2 }}>
                {noOrderReasons.map(([reason, count]) => (
                  <Box key={reason} sx={{ mb: 1.5 }}>
                    <Stack direction="row" justifyContent="space-between">
                      <Typography variant="body2">{reason}</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{count}</Typography>
                    </Stack>
                    <LinearProgress variant="determinate" value={(count / noOrderReasons[0][1]) * 100} sx={{ height: 8, borderRadius: 4 }}
                      color={reason === 'Bought from competitor' ? 'error' : 'primary'} />
                  </Box>
                ))}
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>
    </Box>
  )
}
