'use client'

import React from 'react'
import {
  Box, Card, CardContent, Grid, Typography, Stack, Chip, LinearProgress, Divider
} from '@mui/material'
import { useOiData, PageHeader, LoadingGrid, KpiCard, DemoBanner } from '@/components/oi/OiWidgets'
import { schemeRoi, fmtINR } from '@/lib/oi/scoring'

const typeLabel: Record<string, string> = {
  qty_discount: 'Quantity Discount', free_goods: 'Free Goods', display: 'Display Incentive', cashback: 'Cashback'
}

export default function SchemesPage() {
  const data = useOiData()
  if (!data) return <LoadingGrid />

  const now = new Date()
  const enriched = data.schemes.map(s => {
    const { incremental, roi } = schemeRoi(s)
    const uptake = Math.round((s.participating_ids.length / Math.max(1, s.target_count)) * 100)
    const active = new Date(s.end_date) >= now && new Date(s.start_date) <= now
    const upcoming = new Date(s.start_date) > now
    return { ...s, incremental, roi, uptake, active, upcoming }
  })

  const activeSchemes = enriched.filter(s => s.active)
  const totalSpend = enriched.reduce((a, s) => a + s.spent, 0)
  const totalIncremental = enriched.reduce((a, s) => a + s.incremental, 0)

  return (
    <Box data-testid="oi-schemes-page">
      <DemoBanner source={data.source} />
      <PageHeader
        title="Scheme Intelligence"
        subtitle="Trade schemes measured like investments — uptake, incremental sales and real ROI, not just spend"
      />

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} md={3}><KpiCard testId="schemes-kpi-active" label="Active schemes" value={String(activeSchemes.length)} color="#FF7D00" sub={`${enriched.length} total tracked`} /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="schemes-kpi-spend" label="Scheme spend" value={fmtINR(totalSpend)} color="#EF4444" /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="schemes-kpi-incremental" label="Incremental sales" value={fmtINR(totalIncremental)} color="#10B981" /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="schemes-kpi-roi" label="Blended ROI" value={`${totalSpend ? Math.round(((totalIncremental - totalSpend) / totalSpend) * 100) : 0}%`} color="#3B82F6" sub="(incremental − spend) / spend" /></Grid>
      </Grid>

      <Grid container spacing={2}>
        {enriched.map(s => (
          <Grid item xs={12} md={6} key={s.id}>
            <Card data-testid={`scheme-card-${s.id}`} sx={{ height: '100%' }}>
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="flex-start" sx={{ mb: 1 }}>
                  <Box>
                    <Typography variant="h6" sx={{ lineHeight: 1.3 }}>{s.name}</Typography>
                    <Typography variant="caption" color="text.secondary">{typeLabel[s.type]} · {s.product_focus} · {s.start_date} → {s.end_date}</Typography>
                  </Box>
                  <Chip size="small" label={s.active ? 'ACTIVE' : s.upcoming ? 'UPCOMING' : 'ENDED'} color={s.active ? 'success' : s.upcoming ? 'info' : 'default'} />
                </Stack>

                <Grid container spacing={2} sx={{ my: 0.5 }}>
                  <Grid item xs={4}>
                    <Typography variant="caption" color="text.secondary">Incremental sales</Typography>
                    <Typography sx={{ fontWeight: 700 }}>{fmtINR(s.incremental)}</Typography>
                  </Grid>
                  <Grid item xs={4}>
                    <Typography variant="caption" color="text.secondary">Spend</Typography>
                    <Typography sx={{ fontWeight: 700 }}>{fmtINR(s.spent)} <Typography component="span" variant="caption" color="text.secondary">/ {fmtINR(s.budget)}</Typography></Typography>
                  </Grid>
                  <Grid item xs={4}>
                    <Typography variant="caption" color="text.secondary">ROI</Typography>
                    <Typography sx={{ fontWeight: 700, color: s.roi >= 0 ? 'success.main' : 'error.main' }}>{s.roi}%</Typography>
                  </Grid>
                </Grid>

                <Divider sx={{ my: 1 }} />

                <Stack direction="row" justifyContent="space-between">
                  <Typography variant="body2">Retailer uptake</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{s.participating_ids.length}/{s.target_count} ({s.uptake}%)</Typography>
                </Stack>
                <LinearProgress variant="determinate" value={Math.min(100, s.uptake)} sx={{ height: 8, borderRadius: 4, mt: 0.5 }}
                  color={s.uptake >= 70 ? 'success' : s.uptake >= 40 ? 'warning' : 'error'} />

                <Stack direction="row" justifyContent="space-between" sx={{ mt: 1.5 }}>
                  <Typography variant="body2">Budget burn</Typography>
                  <Typography variant="body2" sx={{ fontWeight: 600 }}>{Math.round((s.spent / Math.max(1, s.budget)) * 100)}%</Typography>
                </Stack>
                <LinearProgress variant="determinate" value={Math.min(100, (s.spent / Math.max(1, s.budget)) * 100)} sx={{ height: 8, borderRadius: 4, mt: 0.5 }} />

                {s.active && s.uptake < 50 && (
                  <Chip size="small" color="warning" variant="outlined" sx={{ mt: 1.5 }}
                    label="Low uptake — brief reps to push on this week's beats" />
                )}
                {!s.active && !s.upcoming && s.roi > 50 && (
                  <Chip size="small" color="success" variant="outlined" sx={{ mt: 1.5 }}
                    label="High ROI — strong candidate to re-run" />
                )}
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>
    </Box>
  )
}
