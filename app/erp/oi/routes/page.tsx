'use client'

import React, { useMemo, useState } from 'react'
import {
  Box, Card, CardContent, Grid, Typography, Table, TableHead, TableRow, TableCell, TableBody,
  TableContainer, Chip, Button, Collapse, IconButton
} from '@mui/material'
import { KeyboardArrowDown, KeyboardArrowUp } from '@mui/icons-material'
import { useRouter } from 'next/navigation'
import PageShell from '@/components/erp/PageShell'
import { useOiData, OiLoading, OiEmpty, KpiCard, GradeChip } from '@/components/oi/OiWidgets'
import { areaCoverage, computeTrustScores, dayDiff, fmtINR } from '@/lib/oi/scoring'
import { localDate } from '@/lib/services/print-document'

export default function AreaCoveragePage() {
  const { data, error, reload } = useOiData()
  const router = useRouter()
  const [open, setOpen] = useState<string | null>(null)

  const view = useMemo(() => {
    if (!data) return null
    const scores = computeTrustScores(data)
    return { scores, areas: areaCoverage(data, scores), scoreMap: new Map(scores.map(s => [s.retailer_id, s])) }
  }, [data])

  if (!data || !view) return <PageShell title="Area Coverage"><OiLoading error={error} onRetry={() => reload(true)} /></PageShell>
  const { areas, scoreMap } = view
  const today = localDate()
  const notVisited = areas.reduce((a, x) => a + x.notVisited30, 0)
  const visits30 = areas.reduce((a, x) => a + x.visits30, 0)

  return (
    <PageShell title="Area Coverage"
      subtitle="Your customers grouped by the locality in their address: business, money owed and how recently each area was visited.">
      <Box data-testid="oi-routes-page">
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={6} md={3}><KpiCard testId="routes-kpi-areas" label="Areas" value={String(areas.length)} color="#3B82F6" /></Grid>
          <Grid item xs={6} md={3}><KpiCard testId="routes-kpi-customers" label="Customers" value={String(data.retailers.length)} color="#FF7D00" /></Grid>
          <Grid item xs={6} md={3}><KpiCard testId="routes-kpi-visits" label="Visits (30 days)" value={String(visits30)} color="#10B981" /></Grid>
          <Grid item xs={6} md={3}><KpiCard testId="routes-kpi-unvisited" label="Not visited in 30 days" value={String(notVisited)} color="#EF4444" sub="customers" /></Grid>
        </Grid>

        <Card>
          <CardContent>
            {areas.length === 0 ? (
              <OiEmpty title="No customers yet" text="Add customers with an address (or receive DukaaOn app orders) to see coverage by area."
                action={<Button size="small" onClick={() => router.push('/erp/sales/customers')}>Go to Customers</Button>} />
            ) : (
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="small" data-testid="area-coverage-table">
                  <TableHead>
                    <TableRow>
                      <TableCell />
                      <TableCell>Area</TableCell>
                      <TableCell align="right">Customers</TableCell>
                      <TableCell align="right">90-day business</TableCell>
                      <TableCell align="right">Outstanding</TableCell>
                      <TableCell align="right">Overdue</TableCell>
                      <TableCell align="right">Visits (30d)</TableCell>
                      <TableCell>Last visit</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {areas.map(a => (
                      <React.Fragment key={a.area}>
                        <TableRow hover sx={{ cursor: 'pointer' }} onClick={() => setOpen(open === a.area ? null : a.area)}>
                          <TableCell padding="checkbox"><IconButton size="small" aria-label="Show customers">{open === a.area ? <KeyboardArrowUp /> : <KeyboardArrowDown />}</IconButton></TableCell>
                          <TableCell sx={{ fontWeight: 600 }}>{a.area}</TableCell>
                          <TableCell align="right">{a.retailers}</TableCell>
                          <TableCell align="right">{fmtINR(a.business90)}</TableCell>
                          <TableCell align="right">{fmtINR(a.outstanding)}</TableCell>
                          <TableCell align="right" sx={{ color: a.overdue > 0 ? 'error.main' : 'inherit' }}>{fmtINR(a.overdue)}</TableCell>
                          <TableCell align="right">{a.visits30}{a.notVisited30 > 0 && <Chip size="small" variant="outlined" sx={{ ml: 1 }} label={`${a.notVisited30} not visited`} />}</TableCell>
                          <TableCell>{a.lastVisit ? `${a.lastVisit} (${dayDiff(today, a.lastVisit)}d ago)` : 'Never'}</TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell colSpan={8} sx={{ py: 0, borderBottom: open === a.area ? undefined : 'none' }}>
                            <Collapse in={open === a.area} unmountOnExit>
                              <Table size="small" sx={{ my: 1 }}>
                                <TableBody>
                                  {data.retailers.filter(r => r.area === a.area).map(r => {
                                    const s = scoreMap.get(r.id)!
                                    return (
                                      <TableRow key={r.id} hover sx={{ cursor: 'pointer' }} onClick={() => router.push(`/erp/oi/retailers/${r.id}`)}>
                                        <TableCell>{r.name}</TableCell>
                                        <TableCell><GradeChip grade={s.grade} /></TableCell>
                                        <TableCell align="right">{fmtINR(s.total_business_90d)}</TableCell>
                                        <TableCell align="right" sx={{ color: s.overdue > 0 ? 'error.main' : 'inherit' }}>{s.overdue > 0 ? `${fmtINR(s.overdue)} overdue` : s.outstanding > 0 ? `${fmtINR(s.outstanding)} due` : '—'}</TableCell>
                                        <TableCell>{s.last_visit ? `Visited ${s.last_visit}` : 'Never visited'}</TableCell>
                                      </TableRow>
                                    )
                                  })}
                                </TableBody>
                              </Table>
                            </Collapse>
                          </TableCell>
                        </TableRow>
                      </React.Fragment>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
              The area comes from the city/area field of the customer&apos;s address, or the locality in the address text. Edit the address in Customers to move a shop.
            </Typography>
          </CardContent>
        </Card>
      </Box>
    </PageShell>
  )
}
