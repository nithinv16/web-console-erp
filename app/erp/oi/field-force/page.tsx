'use client'

import React, { useMemo, useState } from 'react'
import {
  Box, Card, CardContent, Grid, Typography, Stack, LinearProgress, Table,
  TableHead, TableRow, TableCell, TableBody, Avatar, ToggleButtonGroup, ToggleButton, Alert, Button, TableContainer
} from '@mui/material'
import { useRouter } from 'next/navigation'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import PageShell from '@/components/erp/PageShell'
import { useOiData, OiLoading, OiEmpty, KpiCard } from '@/components/oi/OiWidgets'
import { visitStats, fmtINR } from '@/lib/oi/scoring'

export default function FieldForcePage() {
  const { data, error, reload } = useOiData()
  const router = useRouter()
  const [days, setDays] = useState(14)

  const stats = useMemo(() => (data ? visitStats(data.visits, days) : null), [data, days])
  const recent = useMemo(() => {
    if (!data) return []
    const names = new Map(data.retailers.map(r => [r.id, r.name]))
    return [...data.visits].sort((a, b) => (b.check_in_at || b.date).localeCompare(a.check_in_at || a.date)).slice(0, 25)
      .map(v => ({ ...v, name: v.retailer_id ? names.get(v.retailer_id) || 'Customer' : 'No customer' }))
  }, [data])

  if (!data || !stats) return <PageShell title="Field Force"><OiLoading error={error} onRetry={() => reload(true)} /></PageShell>
  const maxOutcome = stats.outcomes[0]?.[1] || 1

  return (
    <PageShell title="Field Force"
      subtitle="Customer visits checked in from the DukaaOn field app or logged here, with the orders they produced."
      actions={
        <ToggleButtonGroup size="small" exclusive value={days} onChange={(_, v) => v && setDays(v)}>
          <ToggleButton value={7}>7 days</ToggleButton>
          <ToggleButton value={14}>14 days</ToggleButton>
          <ToggleButton value={30}>30 days</ToggleButton>
        </ToggleButtonGroup>
      }>
      <Box data-testid="oi-field-force-page">
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={6} md={3}><KpiCard testId="ff-kpi-visits" label="Visits" value={String(stats.total)} color="#3B82F6" sub={`${stats.retailersVisited} customers`} /></Grid>
          <Grid item xs={6} md={3}><KpiCard testId="ff-kpi-strike" label="Visits with an order" value={stats.strikeRate == null ? '—' : `${stats.strikeRate}%`} color="#FF7D00" sub={`${stats.productive} of ${stats.total}`} /></Grid>
          <Grid item xs={6} md={3}><KpiCard testId="ff-kpi-booked" label="Orders booked on visits" value={fmtINR(stats.booked)} color="#10B981" sub="sales orders linked to a visit" /></Grid>
          <Grid item xs={6} md={3}><KpiCard testId="ff-kpi-staff" label="Active staff" value={String(data.staff.length)} color="#7C3AED" sub="from HR" /></Grid>
        </Grid>

        <Alert severity="info" sx={{ mb: 2 }}>
          These numbers are for the whole team. Reps who sign in to the rep app on their own phone record visits under their name
          (see Rep Routes &amp; Visits); visits logged with your own login count as Unassigned.
        </Alert>

        {data.visits.length === 0 ? (
          <Card><CardContent>
            <OiEmpty title="No visits recorded" text="Visits checked in on the DukaaOn field app, or logged from the Visit plan here, show up on this page."
              action={<Button size="small" onClick={() => router.push('/erp/oi/beat')}>Open visit plan</Button>} />
          </CardContent></Card>
        ) : (
          <Grid container spacing={2}>
            <Grid item xs={12} md={7}>
              <Card sx={{ mb: 2 }} data-testid="visits-by-day-chart">
                <CardContent>
                  <Typography variant="h6" sx={{ mb: 1 }}>Visits per day</Typography>
                  <ResponsiveContainer width="100%" height={240}>
                    <BarChart data={stats.byDay}>
                      <XAxis dataKey="date" tick={{ fontSize: 11, fill: '#8A93A3' }} interval={days > 14 ? 3 : 0} />
                      <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#8A93A3' }} />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="Visits" fill="#3B82F6" radius={[4, 4, 0, 0]} />
                      <Bar dataKey="With order" fill="#10B981" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardContent>
                  <Typography variant="h6" sx={{ mb: 1 }}>Latest visits</Typography>
                  <TableContainer sx={{ overflowX: 'auto' }}>
                    <Table size="small" data-testid="recent-visits-table">
                      <TableHead>
                        <TableRow><TableCell>Date</TableCell><TableCell>Customer</TableCell><TableCell>Outcome</TableCell><TableCell align="right">Order</TableCell><TableCell>From</TableCell></TableRow>
                      </TableHead>
                      <TableBody>
                        {recent.map(v => (
                          <TableRow key={v.id} hover sx={{ cursor: v.retailer_id ? 'pointer' : 'default' }} onClick={() => v.retailer_id && router.push(`/erp/oi/retailers/${v.retailer_id}`)}>
                            <TableCell>{v.date}</TableCell>
                            <TableCell>
                              <Typography variant="body2" sx={{ fontWeight: 600 }}>{v.name}</Typography>
                              {v.purpose && <Typography variant="caption" color="text.secondary">{v.purpose}</Typography>}
                            </TableCell>
                            <TableCell>{v.outcome || (v.order_id ? 'Order booked' : '—')}</TableCell>
                            <TableCell align="right">{v.order_id ? fmtINR(v.order_amount) : '—'}</TableCell>
                            <TableCell>{v.source === 'console' ? 'Console' : 'Field app'}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </TableContainer>
                </CardContent>
              </Card>
            </Grid>

            <Grid item xs={12} md={5}>
              <Card sx={{ mb: 2 }} data-testid="no-order-reasons-panel">
                <CardContent>
                  <Typography variant="h6" sx={{ mb: 0.5 }}>How visits ended</Typography>
                  <Typography variant="caption" color="text.secondary">Outcome recorded on each visit in the period</Typography>
                  <Box sx={{ mt: 2 }}>
                    {stats.outcomes.length === 0 && <Typography variant="body2" color="text.secondary">No visits in this period.</Typography>}
                    {stats.outcomes.map(([label, count]) => (
                      <Box key={label} sx={{ mb: 1.5 }}>
                        <Stack direction="row" justifyContent="space-between">
                          <Typography variant="body2">{label}</Typography>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>{count}</Typography>
                        </Stack>
                        <LinearProgress variant="determinate" value={(count / maxOutcome) * 100} sx={{ height: 8, borderRadius: 4 }}
                          color={/^order/i.test(label) ? 'success' : 'primary'} />
                      </Box>
                    ))}
                  </Box>
                </CardContent>
              </Card>

              <Card>
                <CardContent>
                  <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                    <Typography variant="h6">Staff</Typography>
                    <Button size="small" onClick={() => router.push('/erp/hr')}>HR</Button>
                  </Stack>
                  {data.staff.length === 0 && <Typography variant="body2" color="text.secondary">No active employees in HR yet.</Typography>}
                  {data.staff.map(s => (
                    <Stack key={s.id} direction="row" spacing={1} alignItems="center" sx={{ py: 0.75 }}>
                      <Avatar sx={{ width: 28, height: 28, fontSize: 13, bgcolor: '#FF7D00' }}>{s.name?.[0] || '?'}</Avatar>
                      <Box>
                        <Typography variant="body2" sx={{ fontWeight: 600 }}>{s.name}</Typography>
                        <Typography variant="caption" color="text.secondary">{[s.designation, s.department, s.phone].filter(Boolean).join(' · ')}</Typography>
                      </Box>
                    </Stack>
                  ))}
                </CardContent>
              </Card>
            </Grid>
          </Grid>
        )}
      </Box>
    </PageShell>
  )
}
