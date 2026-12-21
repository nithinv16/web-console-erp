'use client'

import React, { useMemo, useState } from 'react'
import {
  Box, Card, CardContent, Grid, Typography, Table, TableHead, TableRow, TableCell,
  TableBody, TextField, MenuItem, Stack, Chip, Button, TableContainer
} from '@mui/material'
import { useRouter } from 'next/navigation'
import PageShell from '@/components/erp/PageShell'
import { useOiData, OiLoading, OiEmpty, TrustRing, GradeChip, KpiCard } from '@/components/oi/OiWidgets'
import { computeTrustScores, fmtINR, gradeLabel } from '@/lib/oi/scoring'

const GRADES = ['Platinum', 'Gold', 'Silver', 'Watch', 'Risk', 'New'] as const
const GRADE_COLORS: Record<string, string> = { Platinum: '#334155', Gold: '#B45309', Silver: '#64748B', Watch: '#D97706', Risk: '#DC2626', New: '#94A3B8' }

export default function RetailerIntelligencePage() {
  const { data, error, reload } = useOiData()
  const router = useRouter()
  const [gradeFilter, setGradeFilter] = useState('all')
  const [areaFilter, setAreaFilter] = useState('all')
  const [channel, setChannel] = useState('all')
  const [search, setSearch] = useState('')

  const scores = useMemo(() => (data ? computeTrustScores(data) : []), [data])

  const rows = useMemo(() => {
    if (!data) return []
    const map = new Map(scores.map(s => [s.retailer_id, s]))
    const q = search.trim().toLowerCase()
    return data.retailers
      .map(r => ({ retailer: r, score: map.get(r.id)! }))
      .filter(x => gradeFilter === 'all' || x.score.grade === gradeFilter)
      .filter(x => areaFilter === 'all' || x.retailer.area === areaFilter)
      .filter(x => channel === 'all' || x.retailer.channel === channel)
      .filter(x => !q || x.retailer.name.toLowerCase().includes(q) || x.retailer.owner.toLowerCase().includes(q) || x.retailer.phone.includes(q))
      .sort((a, b) => (b.score.score ?? -1) - (a.score.score ?? -1) || b.score.total_business_90d - a.score.total_business_90d)
  }, [data, scores, gradeFilter, areaFilter, channel, search])

  if (!data) return <PageShell title="Retailer Intelligence"><OiLoading error={error} onRetry={() => reload(true)} /></PageShell>

  const gradeCounts = scores.reduce((acc: Record<string, number>, s) => { acc[s.grade] = (acc[s.grade] || 0) + 1; return acc }, {})
  const areas = Array.from(new Set(data.retailers.map(r => r.area))).sort()

  return (
    <PageShell title="Retailer Intelligence"
      subtitle="Your customers ranked by how they actually pay and order: on-time payment of bills that fell due, days late, weeks with an order, and credit used.">
      <Box data-testid="oi-retailers-page">
        <Grid container spacing={2} sx={{ mb: 3 }}>
          {GRADES.map(g => (
            <Grid item xs={6} sm={4} md={2} key={g}>
              <KpiCard testId={`grade-count-${g.toLowerCase()}`} label={gradeLabel(g)} value={String(gradeCounts[g] || 0)} color={GRADE_COLORS[g]} />
            </Grid>
          ))}
        </Grid>

        <Card>
          <CardContent>
            <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ mb: 2 }}>
              <TextField data-testid="retailer-search-input" size="small" label="Search name, owner or phone" value={search} onChange={e => setSearch(e.target.value)} sx={{ minWidth: 240 }} />
              <TextField data-testid="grade-filter-select" size="small" select label="Trust grade" value={gradeFilter} onChange={e => setGradeFilter(e.target.value)} sx={{ minWidth: 170 }}>
                <MenuItem value="all">All grades</MenuItem>
                {GRADES.map(g => <MenuItem key={g} value={g}>{gradeLabel(g)}</MenuItem>)}
              </TextField>
              <TextField data-testid="area-filter-select" size="small" select label="Area" value={areaFilter} onChange={e => setAreaFilter(e.target.value)} sx={{ minWidth: 180 }}>
                <MenuItem value="all">All areas</MenuItem>
                {areas.map(a => <MenuItem key={a} value={a}>{a}</MenuItem>)}
              </TextField>
              <TextField size="small" select label="Channel" value={channel} onChange={e => setChannel(e.target.value)} sx={{ minWidth: 160 }}>
                <MenuItem value="all">All customers</MenuItem>
                <MenuItem value="app">DukaaOn app buyers</MenuItem>
                <MenuItem value="direct">Direct customers</MenuItem>
              </TextField>
            </Stack>

            {data.retailers.length === 0 ? (
              <OiEmpty title="No customers yet" text="Customers you add in ERP or POS, and shops that order from you on the DukaaOn app, appear here."
                action={<Button size="small" onClick={() => router.push('/erp/sales/customers')}>Go to Customers</Button>} />
            ) : (
              <TableContainer sx={{ overflowX: 'auto' }}>
                <Table size="small" data-testid="retailers-table">
                  <TableHead>
                    <TableRow>
                      <TableCell>Trust</TableCell>
                      <TableCell>Customer</TableCell>
                      <TableCell>Area</TableCell>
                      <TableCell align="right">On time</TableCell>
                      <TableCell align="right">Avg days late</TableCell>
                      <TableCell align="right">90-day business</TableCell>
                      <TableCell align="right">Outstanding</TableCell>
                      <TableCell align="right">Overdue</TableCell>
                      <TableCell align="right">Credit used</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {rows.map(({ retailer, score }) => (
                      <TableRow key={retailer.id} hover sx={{ cursor: 'pointer' }} data-testid={`retailer-row-${retailer.id}`}
                        onClick={() => router.push(`/erp/oi/retailers/${retailer.id}`)}>
                        <TableCell>
                          <Stack direction="row" spacing={1} alignItems="center">
                            <TrustRing score={score.score} size={44} />
                            <GradeChip grade={score.grade} />
                          </Stack>
                        </TableCell>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 600 }}>{retailer.name}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            {[retailer.owner, retailer.channel === 'app' ? 'DukaaOn app' : 'Direct'].filter(Boolean).join(' · ')}
                          </Typography>
                        </TableCell>
                        <TableCell>{retailer.area}</TableCell>
                        <TableCell align="right">{score.on_time_rate == null ? '—' : `${score.on_time_rate}%`}</TableCell>
                        <TableCell align="right">{score.avg_delay_days == null ? '—' : `${score.avg_delay_days}d`}</TableCell>
                        <TableCell align="right">{fmtINR(score.total_business_90d)}</TableCell>
                        <TableCell align="right">{fmtINR(score.outstanding)}</TableCell>
                        <TableCell align="right" sx={{ color: score.overdue > 0 ? 'error.main' : 'inherit', fontWeight: score.overdue > 0 ? 600 : 400 }}>
                          {fmtINR(score.overdue)}
                        </TableCell>
                        <TableCell align="right">
                          {score.credit_utilization == null
                            ? <Typography variant="caption" color="text.secondary">No limit</Typography>
                            : <Chip size="small" label={`${score.credit_utilization}%`} color={score.credit_utilization > 90 ? 'error' : score.credit_utilization > 70 ? 'warning' : 'default'} variant="outlined" />}
                        </TableCell>
                      </TableRow>
                    ))}
                    {rows.length === 0 && (
                      <TableRow><TableCell colSpan={9}><Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>No customers match these filters.</Typography></TableCell></TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>
      </Box>
    </PageShell>
  )
}
