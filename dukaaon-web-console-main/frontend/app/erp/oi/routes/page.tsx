'use client'

import React, { useMemo, useState } from 'react'
import {
  Box, Card, CardContent, Grid, Typography, Stack, Chip, Tabs, Tab, Table, TableHead,
  TableRow, TableCell, TableBody, Avatar
} from '@mui/material'
import { useRouter } from 'next/navigation'
import { useOiData, PageHeader, LoadingGrid, KpiCard, DemoBanner } from '@/components/oi/OiWidgets'
import { computeTrustScores, fmtINR } from '@/lib/oi/scoring'

const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export default function RoutesPage() {
  const data = useOiData()
  const router = useRouter()
  const todayDow = new Date().getDay()
  const [selectedDay, setSelectedDay] = useState(todayDow === 0 ? 1 : todayDow)

  const view = useMemo(() => {
    if (!data) return null
    const scores = new Map(computeTrustScores(data).map(s => [s.retailer_id, s]))
    const routes = data.routes.filter(r => r.day === selectedDay)
    const lastVisitByRetailer = new Map<string, (typeof data.visits)[number]>()
    data.visits.forEach(v => {
      const prev = lastVisitByRetailer.get(v.retailer_id)
      if (!prev || v.date > prev.date) lastVisitByRetailer.set(v.retailer_id, v)
    })
    return { scores, routes, lastVisitByRetailer }
  }, [data, selectedDay])

  if (!data || !view) return <LoadingGrid />

  const weekStats = data.routes.map(r => {
    const vs = data.visits.filter(v => v.route_id === r.id)
    const productive = vs.filter(v => v.status === 'productive')
    return {
      route: r,
      rep: data.reps.find(x => x.id === r.rep_id),
      outlets: r.retailer_ids.length,
      strike: vs.filter(v => v.status !== 'missed').length ? Math.round((productive.length / vs.filter(v => v.status !== 'missed').length) * 100) : 0,
      booked: vs.reduce((a, v) => a + v.order_amount, 0),
      collected: vs.reduce((a, v) => a + v.collected_amount, 0)
    }
  })

  return (
    <Box data-testid="oi-routes-page">
      <DemoBanner source={data.source} />
      <PageHeader
        title="Routes & Beats"
        subtitle="Weekly beat plan by area — manpower, coverage, orders and collections under one control board"
        action={<Chip data-testid="open-beat-execution-btn" color="primary" label="▶ Run today's beat" onClick={() => router.push('/erp/oi/beat')} sx={{ fontWeight: 600, px: 1 }} />}
      />

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} md={3}><KpiCard testId="routes-kpi-total" label="Active beats" value={String(data.routes.length)} color="#3B82F6" sub={`${data.reps.length} field reps`} /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="routes-kpi-outlets" label="Outlets covered" value={String(data.retailers.length)} color="#FF7D00" sub={`across ${new Set(data.routes.map(r => r.area)).size} areas`} /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="routes-kpi-booked" label="Booked on beats (2 wks)" value={fmtINR(weekStats.reduce((a, w) => a + w.booked, 0))} color="#10B981" /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="routes-kpi-collected" label="Collected on beats (2 wks)" value={fmtINR(weekStats.reduce((a, w) => a + w.collected, 0))} color="#7C3AED" /></Grid>
      </Grid>

      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Typography variant="h6" sx={{ mb: 1 }}>Weekly Beat Performance</Typography>
          <Table size="small" data-testid="weekly-beats-table">
            <TableHead>
              <TableRow>
                <TableCell>Beat</TableCell><TableCell>Day</TableCell><TableCell>Rep</TableCell>
                <TableCell align="right">Outlets</TableCell><TableCell align="right">Strike rate</TableCell>
                <TableCell align="right">Booked</TableCell><TableCell align="right">Collected</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {weekStats.map(w => (
                <TableRow key={w.route.id} hover sx={{ cursor: 'pointer' }} onClick={() => setSelectedDay(w.route.day)}>
                  <TableCell sx={{ fontWeight: 600 }}>{w.route.name}</TableCell>
                  <TableCell>{DOW[w.route.day]}</TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Avatar sx={{ width: 24, height: 24, fontSize: 12, bgcolor: '#FF7D00' }}>{w.rep?.name[0]}</Avatar>
                      <span>{w.rep?.name}</span>
                    </Stack>
                  </TableCell>
                  <TableCell align="right">{w.outlets}</TableCell>
                  <TableCell align="right">
                    <Chip size="small" label={`${w.strike}%`} color={w.strike >= 60 ? 'success' : w.strike >= 40 ? 'warning' : 'error'} variant="outlined" />
                  </TableCell>
                  <TableCell align="right">{fmtINR(w.booked)}</TableCell>
                  <TableCell align="right">{fmtINR(w.collected)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap">
            <Typography variant="h6">Beat Execution Board</Typography>
            <Tabs value={selectedDay} onChange={(_, v) => setSelectedDay(v)} variant="scrollable">
              {[1, 2, 3, 4, 5, 6].map(d => <Tab key={d} value={d} label={DOW[d].slice(0, 3)} data-testid={`day-tab-${d}`} />)}
            </Tabs>
          </Stack>

          {view.routes.length === 0 && <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>No beats on {DOW[selectedDay]}.</Typography>}

          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            {view.routes.map(route => {
              const rep = data.reps.find(x => x.id === route.rep_id)
              return (
                <Grid item xs={12} md={6} key={route.id}>
                  <Card variant="outlined" data-testid={`route-card-${route.id}`}>
                    <CardContent>
                      <Stack direction="row" justifyContent="space-between" sx={{ mb: 1 }}>
                        <Typography sx={{ fontWeight: 700 }}>{route.name}</Typography>
                        <Chip size="small" label={rep?.name} avatar={<Avatar sx={{ bgcolor: '#FF7D00' }}>{rep?.name[0]}</Avatar>} />
                      </Stack>
                      {route.retailer_ids.map(rid => {
                        const ret = data.retailers.find(r => r.id === rid)!
                        const score = view.scores.get(rid)!
                        const lastVisit = view.lastVisitByRetailer.get(rid)
                        return (
                          <Stack key={rid} data-testid={`beat-outlet-${rid}`} direction="row" justifyContent="space-between" alignItems="center"
                            sx={{ py: 0.75, borderBottom: '1px dashed #F1F5F9', cursor: 'pointer', '&:hover': { bgcolor: 'action.hover' } }}
                            onClick={() => router.push(`/erp/oi/retailers/${rid}`)}>
                            <Box>
                              <Typography variant="body2" sx={{ fontWeight: 600 }}>{ret.name}</Typography>
                              <Typography variant="caption" color="text.secondary">
                                {lastVisit ? (lastVisit.status === 'productive' ? `Last visit: order ${fmtINR(lastVisit.order_amount)}` : lastVisit.status === 'no_order' ? `Last visit: no order — ${lastVisit.no_order_reason}` : 'Last visit missed') : 'No visits yet'}
                              </Typography>
                            </Box>
                            <Stack direction="row" spacing={1} alignItems="center">
                              {score.overdue > 0 && <Chip size="small" color="error" variant="outlined" label={`Collect ${fmtINR(score.overdue)}`} />}
                              <Chip size="small" label={`Trust ${score.score}`} sx={{ bgcolor: score.score >= 70 ? '#ECFDF5' : score.score >= 55 ? '#FFF7ED' : '#FEE2E2' }} />
                            </Stack>
                          </Stack>
                        )
                      })}
                    </CardContent>
                  </Card>
                </Grid>
              )
            })}
          </Grid>
        </CardContent>
      </Card>
    </Box>
  )
}
