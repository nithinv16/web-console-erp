'use client'

import React, { useMemo, useState } from 'react'
import {
  Box, Button, Card, CardContent, Grid, Typography, Chip, Table, TableHead, TableRow,
  TableCell, TableBody, TableContainer
} from '@mui/material'
import RecordCollectionDialog from '@/components/erp/RecordCollectionDialog'
import { useRouter } from 'next/navigation'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import PageShell from '@/components/erp/PageShell'
import { useOiData, OiLoading, OiEmpty, KpiCard, GradeChip } from '@/components/oi/OiWidgets'
import { computeTrustScores, agingBuckets, creditForecast, dayDiff, fmtINR } from '@/lib/oi/scoring'
import { localDate } from '@/lib/services/print-document'

export default function CreditDeskPage() {
  const { data, error, reload } = useOiData()
  const router = useRouter()
  const [collect, setCollect] = useState<{ id: string; name: string } | null>(null)

  const view = useMemo(() => {
    if (!data) return null
    const scores = computeTrustScores(data)
    const aging = agingBuckets(data.receivables)
    const forecast = creditForecast(data, scores)
    const retMap = new Map(data.retailers.map(r => [r.id, r]))
    const today = localDate()
    const chase = scores.filter(s => s.outstanding > 0)
      .sort((a, b) => b.overdue - a.overdue || b.outstanding - a.outstanding)
      .map(s => ({ ...s, retailer: retMap.get(s.retailer_id)!, sinceVisit: s.last_visit ? dayDiff(today, s.last_visit) : null }))
    const unattributed = data.receivables.filter(r => r.balance > 0 && !r.retailer_id)
    return { scores, aging, forecast, chase, unattributed }
  }, [data])

  if (!data || !view) return <PageShell title="Credit & Collections"><OiLoading error={error} onRetry={() => reload(true)} /></PageShell>
  const { aging, forecast, chase, unattributed } = view
  const totalOutstanding = data.receivables.reduce((a, r) => a + r.balance, 0)
  const totalOverdue = aging.slice(1).reduce((a, b) => a + b.amount, 0)
  const openBills = aging.reduce((a, b) => a + b.count, 0)

  return (
    <PageShell title="Credit & Collections"
      subtitle="Unpaid balances on your issued sales invoices, when they are likely to come in, and who to chase first.">
      <RecordCollectionDialog open={!!collect} customerId={collect?.id} customerName={collect?.name}
        onClose={() => setCollect(null)} onSaved={() => reload(true)} />
      <Box data-testid="oi-credit-page">
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={6} md={3}><KpiCard testId="credit-kpi-outstanding" label="Total outstanding" value={fmtINR(totalOutstanding)} color="#EF4444" sub={`${openBills} open invoice${openBills === 1 ? '' : 's'}`} /></Grid>
          <Grid item xs={6} md={3}><KpiCard testId="credit-kpi-overdue" label="Overdue" value={fmtINR(totalOverdue)} color="#DC2626" sub={`${chase.filter(c => c.overdue > 0).length} customers`} /></Grid>
          <Grid item xs={6} md={3}><KpiCard testId="credit-kpi-forecast7" label="Expected in 7 days" value={fmtINR(forecast[0].expected)} color="#10B981" sub={`${fmtINR(forecast[0].atRisk)} at risk`} /></Grid>
          <Grid item xs={6} md={3}><KpiCard testId="credit-kpi-forecast30" label="Expected in 30 days" value={fmtINR(forecast.reduce((a, f) => a + f.expected, 0))} color="#3B82F6" /></Grid>
        </Grid>

        {openBills === 0 ? (
          <Card><CardContent>
            <OiEmpty title="No unpaid invoices" text="When a sales invoice is issued and not fully paid, its balance shows up here with ageing, a collection forecast and a chase list." />
          </CardContent></Card>
        ) : (
          <>
            <Grid container spacing={2} sx={{ mb: 2 }}>
              <Grid item xs={12} md={6}>
                <Card data-testid="aging-chart">
                  <CardContent>
                    <Typography variant="h6" sx={{ mb: 1 }}>By days past due</Typography>
                    <ResponsiveContainer width="100%" height={230}>
                      <BarChart data={aging}>
                        <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#8A93A3' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#8A93A3' }} tickFormatter={(v) => fmtINR(Number(v))} width={64} />
                        <Tooltip formatter={(v: any, _n: any, p: any) => [`${fmtINR(Number(v))} (${p?.payload?.count} bills)`, 'Outstanding']} />
                        <Bar dataKey="amount" fill="#EF4444" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </CardContent>
                </Card>
              </Grid>
              <Grid item xs={12} md={6}>
                <Card data-testid="reliability-forecast-chart">
                  <CardContent>
                    <Typography variant="h6">Collection forecast</Typography>
                    <Typography variant="caption" color="text.secondary">Due dates moved by each customer&apos;s average delay and weighted by their on-time record (no history: 50%).</Typography>
                    <ResponsiveContainer width="100%" height={210}>
                      <BarChart data={forecast.map(f => ({ window: f.window, Expected: f.expected, 'At risk': f.atRisk }))}>
                        <XAxis dataKey="window" tick={{ fontSize: 11, fill: '#8A93A3' }} />
                        <YAxis tick={{ fontSize: 11, fill: '#8A93A3' }} tickFormatter={(v) => fmtINR(Number(v))} width={64} />
                        <Tooltip formatter={(v: any) => [fmtINR(Number(v))]} />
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
                <Typography variant="h6">Who to chase</Typography>
                <Typography variant="caption" color="text.secondary">Sorted by overdue amount. Collect records one payment across the customer&apos;s bills, oldest first.</Typography>
                <TableContainer sx={{ overflowX: 'auto' }}>
                  <Table size="small" data-testid="collection-priority-table" sx={{ mt: 1 }}>
                    <TableHead>
                      <TableRow>
                        <TableCell>Customer</TableCell><TableCell>Trust</TableCell>
                        <TableCell align="right">Overdue</TableCell><TableCell align="right">Outstanding</TableCell>
                        <TableCell align="right">Avg days late</TableCell><TableCell>Last visit</TableCell><TableCell>Suggested action</TableCell><TableCell />
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {chase.map(o => {
                        const action = o.overdue === 0 ? 'Not due yet'
                          : o.grade === 'Risk' ? 'Hold supply until paid'
                            : (o.avg_delay_days ?? 0) > 15 ? 'Visit and collect'
                              : 'Remind'
                        return (
                          <TableRow key={o.retailer_id} hover sx={{ cursor: 'pointer' }} data-testid={`overdue-row-${o.retailer_id}`}
                            onClick={() => router.push(`/erp/oi/retailers/${o.retailer_id}`)}>
                            <TableCell>
                              <Typography variant="body2" sx={{ fontWeight: 600 }}>{o.retailer.name}</Typography>
                              <Typography variant="caption" color="text.secondary">{[o.retailer.area, o.retailer.phone].filter(Boolean).join(' · ')}</Typography>
                            </TableCell>
                            <TableCell><GradeChip grade={o.grade} /></TableCell>
                            <TableCell align="right" sx={{ color: o.overdue > 0 ? 'error.main' : 'inherit', fontWeight: 700 }}>{fmtINR(o.overdue)}</TableCell>
                            <TableCell align="right">{fmtINR(o.outstanding)}</TableCell>
                            <TableCell align="right">{o.avg_delay_days == null ? '—' : `${o.avg_delay_days}d`}</TableCell>
                            <TableCell>{o.sinceVisit == null ? 'Never' : o.sinceVisit === 0 ? 'Today' : `${o.sinceVisit} days ago`}</TableCell>
                            <TableCell>
                              <Chip size="small" label={action} variant="outlined"
                                color={action === 'Hold supply until paid' ? 'error' : action === 'Visit and collect' ? 'warning' : 'default'} />
                            </TableCell>
                            <TableCell onClick={(ev) => ev.stopPropagation()}>
                              <Button size="small" variant="outlined" onClick={() => setCollect({ id: o.retailer_id, name: o.retailer.name })}>Collect</Button>
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </TableContainer>
                {unattributed.length > 0 && (
                  <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
                    {unattributed.length} open invoice{unattributed.length === 1 ? '' : 's'} ({fmtINR(unattributed.reduce((a, r) => a + r.balance, 0))}) have no customer attached and are not in this list.
                  </Typography>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </Box>
    </PageShell>
  )
}
