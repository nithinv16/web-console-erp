'use client'

import React, { useMemo, useState } from 'react'
import {
  Box, Card, CardContent, Grid, Typography, Table, TableHead, TableRow, TableCell,
  TableBody, TextField, MenuItem, Stack, Chip
} from '@mui/material'
import { useRouter } from 'next/navigation'
import { useOiData, PageHeader, LoadingGrid, TrustRing, GradeChip, KpiCard, DemoBanner } from '@/components/oi/OiWidgets'
import { computeTrustScores, fmtINR } from '@/lib/oi/scoring'

export default function RetailerIntelligencePage() {
  const data = useOiData()
  const router = useRouter()
  const [gradeFilter, setGradeFilter] = useState('all')
  const [areaFilter, setAreaFilter] = useState('all')
  const [search, setSearch] = useState('')

  const rows = useMemo(() => {
    if (!data) return []
    const scores = computeTrustScores(data)
    const map = new Map(scores.map(s => [s.retailer_id, s]))
    return data.retailers
      .map(r => ({ retailer: r, score: map.get(r.id)! }))
      .filter(x => gradeFilter === 'all' || x.score.grade === gradeFilter)
      .filter(x => areaFilter === 'all' || x.retailer.area === areaFilter)
      .filter(x => !search || x.retailer.name.toLowerCase().includes(search.toLowerCase()) || x.retailer.owner.toLowerCase().includes(search.toLowerCase()))
      .sort((a, b) => b.score.score - a.score.score)
  }, [data, gradeFilter, areaFilter, search])

  if (!data) return <LoadingGrid />

  const allScores = computeTrustScores(data)
  const gradeCounts = allScores.reduce((acc: Record<string, number>, s) => {
    acc[s.grade] = (acc[s.grade] || 0) + 1
    return acc
  }, {})

  return (
    <Box data-testid="oi-retailers-page">
      <DemoBanner source={data.source} />
      <PageHeader
        title="Retailer Intelligence"
        subtitle="Trust scores measure actual reliability — on-time credit payments, order consistency and exposure. Not ratings."
      />

      <Grid container spacing={2} sx={{ mb: 3 }}>
        {(['Platinum', 'Gold', 'Silver', 'Watch', 'Risk'] as const).map(g => (
          <Grid item xs={6} md={2.4} key={g}>
            <KpiCard testId={`grade-count-${g.toLowerCase()}`} label={`${g} retailers`} value={String(gradeCounts[g] || 0)}
              color={{ Platinum: '#334155', Gold: '#B45309', Silver: '#64748B', Watch: '#D97706', Risk: '#DC2626' }[g]} />
          </Grid>
        ))}
      </Grid>

      <Card>
        <CardContent>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} sx={{ mb: 2 }}>
            <TextField data-testid="retailer-search-input" size="small" label="Search retailer / owner" value={search} onChange={e => setSearch(e.target.value)} sx={{ minWidth: 240 }} />
            <TextField data-testid="grade-filter-select" size="small" select label="Trust grade" value={gradeFilter} onChange={e => setGradeFilter(e.target.value)} sx={{ minWidth: 160 }}>
              <MenuItem value="all">All grades</MenuItem>
              {['Platinum', 'Gold', 'Silver', 'Watch', 'Risk'].map(g => <MenuItem key={g} value={g}>{g}</MenuItem>)}
            </TextField>
            <TextField data-testid="area-filter-select" size="small" select label="Area" value={areaFilter} onChange={e => setAreaFilter(e.target.value)} sx={{ minWidth: 180 }}>
              <MenuItem value="all">All areas</MenuItem>
              {[...new Set(data.retailers.map(r => r.area))].map(a => <MenuItem key={a} value={a}>{a}</MenuItem>)}
            </TextField>
          </Stack>

          <Table size="small" data-testid="retailers-table">
            <TableHead>
              <TableRow>
                <TableCell>Trust</TableCell>
                <TableCell>Retailer</TableCell>
                <TableCell>Area</TableCell>
                <TableCell align="right">On-time %</TableCell>
                <TableCell align="right">Avg delay</TableCell>
                <TableCell align="right">90d business</TableCell>
                <TableCell align="right">Outstanding</TableCell>
                <TableCell align="right">Overdue</TableCell>
                <TableCell align="right">Credit used</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map(({ retailer, score }) => (
                <TableRow
                  key={retailer.id} hover sx={{ cursor: 'pointer' }}
                  data-testid={`retailer-row-${retailer.id}`}
                  onClick={() => router.push(`/erp/oi/retailers/${retailer.id}`)}
                >
                  <TableCell>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <TrustRing score={score.score} size={44} />
                      <GradeChip grade={score.grade} />
                    </Stack>
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{retailer.name}</Typography>
                    <Typography variant="caption" color="text.secondary">{retailer.owner} · Seg {retailer.segment}</Typography>
                  </TableCell>
                  <TableCell>{retailer.area}</TableCell>
                  <TableCell align="right">{score.on_time_rate}%</TableCell>
                  <TableCell align="right">{score.avg_delay_days}d</TableCell>
                  <TableCell align="right">{fmtINR(score.total_business_90d)}</TableCell>
                  <TableCell align="right">{fmtINR(score.outstanding)}</TableCell>
                  <TableCell align="right" sx={{ color: score.overdue > 0 ? 'error.main' : 'inherit', fontWeight: score.overdue > 0 ? 600 : 400 }}>
                    {fmtINR(score.overdue)}
                  </TableCell>
                  <TableCell align="right">
                    <Chip size="small" label={`${score.credit_utilization}%`} color={score.credit_utilization > 90 ? 'error' : score.credit_utilization > 70 ? 'warning' : 'default'} variant="outlined" />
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
