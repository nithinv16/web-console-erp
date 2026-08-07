'use client'

import React, { useMemo, useState } from 'react'
import {
  Box, Card, CardContent, Grid, Typography, Stack, Chip, TextField, MenuItem, Button
} from '@mui/material'
import { CampaignOutlined, TrendingUp, PriceChange, RemoveShoppingCart } from '@mui/icons-material'
import { useOiData, PageHeader, LoadingGrid, KpiCard, SeverityChip, DemoBanner } from '@/components/oi/OiWidgets'
import { addMarketSignal } from '@/lib/oi/oi-api'
import { MarketSignal } from '@/lib/oi/types'

const typeIcon: Record<string, React.ReactNode> = {
  competitor: <CampaignOutlined fontSize="small" />, demand: <TrendingUp fontSize="small" />,
  price: <PriceChange fontSize="small" />, stockout: <RemoveShoppingCart fontSize="small" />
}

export default function MarketIntelligencePage() {
  const data = useOiData()
  const [typeFilter, setTypeFilter] = useState('all')
  const [added, setAdded] = useState<MarketSignal[]>([])
  const [form, setForm] = useState({ type: 'competitor', area: '', note: '', severity: 'medium' })

  const signals = useMemo(() => {
    if (!data) return []
    return [...added, ...data.signals.filter(s => !added.find(a => a.id === s.id))]
      .filter(s => typeFilter === 'all' || s.type === typeFilter)
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [data, typeFilter, added])

  if (!data) return <LoadingGrid />

  const counts = data.signals.reduce((acc: Record<string, number>, s) => { acc[s.type] = (acc[s.type] || 0) + 1; return acc }, {})
  const areas = [...new Set(data.retailers.map(r => r.area))]

  const submit = async () => {
    if (!form.note.trim() || !form.area) return
    const rec = await addMarketSignal({ ...form, note: form.note.trim(), rep_id: 'CONSOLE' })
    setAdded(prev => [rec as MarketSignal, ...prev])
    setForm({ ...form, note: '' })
  }

  return (
    <Box data-testid="oi-market-page">
      <DemoBanner source={data.source} />
      <PageHeader
        title="Market Intelligence"
        subtitle="Structured field signals from your reps — competitor moves, demand shifts, price pressure and stockouts by area"
      />

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} md={3}><KpiCard testId="market-kpi-competitor" label="Competitor signals" value={String(counts.competitor || 0)} color="#EF4444" /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="market-kpi-demand" label="Demand signals" value={String(counts.demand || 0)} color="#10B981" /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="market-kpi-price" label="Price signals" value={String(counts.price || 0)} color="#F59E0B" /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="market-kpi-stockout" label="Stockout reports" value={String(counts.stockout || 0)} color="#3B82F6" /></Grid>
      </Grid>

      <Card sx={{ mb: 2 }} data-testid="log-signal-card">
        <CardContent>
          <Typography variant="h6" sx={{ mb: 1.5 }}>Log a Field Signal</Typography>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={1.5}>
            <TextField data-testid="signal-type-select" size="small" select label="Type" value={form.type} onChange={e => setForm({ ...form, type: e.target.value })} sx={{ minWidth: 150 }}>
              {['competitor', 'demand', 'price', 'stockout'].map(t => <MenuItem key={t} value={t}>{t}</MenuItem>)}
            </TextField>
            <TextField data-testid="signal-area-select" size="small" select label="Area" value={form.area} onChange={e => setForm({ ...form, area: e.target.value })} sx={{ minWidth: 170 }}>
              {areas.map(a => <MenuItem key={a} value={a}>{a}</MenuItem>)}
            </TextField>
            <TextField data-testid="signal-severity-select" size="small" select label="Severity" value={form.severity} onChange={e => setForm({ ...form, severity: e.target.value })} sx={{ minWidth: 130 }}>
              {['low', 'medium', 'high'].map(s => <MenuItem key={s} value={s}>{s}</MenuItem>)}
            </TextField>
            <TextField data-testid="signal-note-input" size="small" fullWidth label="What did you observe in the market?" value={form.note} onChange={e => setForm({ ...form, note: e.target.value })} />
            <Button data-testid="submit-signal-btn" variant="contained" onClick={submit}>Log Signal</Button>
          </Stack>
        </CardContent>
      </Card>

      <Card data-testid="signal-feed">
        <CardContent>
          <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
            <Typography variant="h6">Signal Feed ({signals.length})</Typography>
            <TextField data-testid="signal-filter-select" size="small" select value={typeFilter} onChange={e => setTypeFilter(e.target.value)} sx={{ minWidth: 160 }}>
              <MenuItem value="all">All types</MenuItem>
              {['competitor', 'demand', 'price', 'stockout'].map(t => <MenuItem key={t} value={t}>{t}</MenuItem>)}
            </TextField>
          </Stack>
          {signals.map(s => {
            const rep = data.reps.find(r => r.id === s.rep_id)
            return (
              <Stack key={s.id} direction="row" spacing={2} alignItems="flex-start" sx={{ py: 1.25, borderBottom: '1px dashed #F1F5F9' }} data-testid={`signal-item-${s.id}`}>
                <Chip size="small" icon={typeIcon[s.type] as any} label={s.type} variant="outlined" sx={{ minWidth: 110 }} />
                <Box sx={{ flexGrow: 1 }}>
                  <Typography variant="body2">{s.note}</Typography>
                  <Typography variant="caption" color="text.secondary">{s.date} · {s.area} · reported by {rep?.name || 'Console'}</Typography>
                </Box>
                <SeverityChip severity={s.severity} />
              </Stack>
            )
          })}
        </CardContent>
      </Card>
    </Box>
  )
}
