'use client'

import React, { useMemo, useState } from 'react'
import {
  Box, Card, CardContent, Grid, Typography, Stack, Chip, Table, TableHead, TableRow,
  TableCell, TableBody, Tabs, Tab, TextField, MenuItem
} from '@mui/material'
import { useOiData, PageHeader, LoadingGrid, KpiCard, DemoBanner } from '@/components/oi/OiWidgets'
import { stockIntelligence, fmtINR } from '@/lib/oi/scoring'

export default function StockIntelligencePage() {
  const data = useOiData()
  const [tab, setTab] = useState(0)
  const [warehouse, setWarehouse] = useState('all')

  const si = useMemo(() => (data ? stockIntelligence(data) : null), [data])
  if (!data || !si) return <LoadingGrid />

  const stock = data.stock.filter(s => warehouse === 'all' || s.warehouse === warehouse)
  const warehouses = [...new Set(data.stock.map(s => s.warehouse))]

  const rowsByTab = [
    // All stock
    stock.map(s => ({ ...s, cover: s.avg_daily_sales > 0 ? Math.round((s.qty / s.avg_daily_sales) * 10) / 10 : Infinity })),
    // Reorder now
    si.reorder,
    // Dead stock
    si.dead_items,
    // Overstocked
    si.overstocked
  ]

  return (
    <Box data-testid="oi-stock-page">
      <DemoBanner source={data.source} />
      <PageHeader
        title="Stock Intelligence"
        subtitle="Internal warehouse control — movement velocity, days of cover, dead capital and reorder signals"
      />

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} md={3}><KpiCard testId="stock-kpi-value" label="Stock value at cost" value={fmtINR(si.totalValue)} color="#3B82F6" sub={`${data.stock.length} SKUs · ${warehouses.length} warehouses`} /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="stock-kpi-fast" label="Fast movers" value={String(si.fast)} color="#10B981" sub="≥10 units/day velocity" /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="stock-kpi-reorder" label="Reorder now" value={String(si.reorder.length)} color="#FF7D00" sub="under 7 days of cover" /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="stock-kpi-dead" label="Dead stock capital" value={fmtINR(si.dead_items.reduce((a, d) => a + d.value, 0))} color="#EF4444" sub={`${si.dead} SKUs not moving`} /></Grid>
      </Grid>

      <Card>
        <CardContent>
          <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
            <Tabs value={tab} onChange={(_, v) => setTab(v)}>
              <Tab label={`All SKUs (${stock.length})`} data-testid="stock-tab-all" />
              <Tab label={`Reorder (${si.reorder.length})`} data-testid="stock-tab-reorder" />
              <Tab label={`Dead stock (${si.dead_items.length})`} data-testid="stock-tab-dead" />
              <Tab label={`Overstocked (${si.overstocked.length})`} data-testid="stock-tab-overstocked" />
            </Tabs>
            <TextField data-testid="warehouse-filter" size="small" select value={warehouse} onChange={e => setWarehouse(e.target.value)} sx={{ minWidth: 170 }}>
              <MenuItem value="all">All warehouses</MenuItem>
              {warehouses.map(w => <MenuItem key={w} value={w}>{w}</MenuItem>)}
            </TextField>
          </Stack>

          {tab === 0 && (
            <Table size="small" sx={{ mt: 1 }} data-testid="stock-table-all">
              <TableHead>
                <TableRow>
                  <TableCell>SKU</TableCell><TableCell>Category</TableCell><TableCell>Warehouse</TableCell>
                  <TableCell align="right">Qty</TableCell><TableCell align="right">Velocity/day</TableCell>
                  <TableCell align="right">Days cover</TableCell><TableCell align="right">Value</TableCell><TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {(rowsByTab[0] as any[]).sort((a, b) => b.avg_daily_sales - a.avg_daily_sales).map(s => (
                  <TableRow key={s.sku} hover>
                    <TableCell><Typography variant="body2" sx={{ fontWeight: 600 }}>{s.name}</Typography><Typography variant="caption" color="text.secondary">{s.sku}</Typography></TableCell>
                    <TableCell>{s.category}</TableCell>
                    <TableCell>{s.warehouse}</TableCell>
                    <TableCell align="right">{s.qty}</TableCell>
                    <TableCell align="right">{s.avg_daily_sales}</TableCell>
                    <TableCell align="right">{s.cover === Infinity ? '∞' : s.cover}</TableCell>
                    <TableCell align="right">{fmtINR(s.qty * s.unit_cost)}</TableCell>
                    <TableCell>
                      {s.avg_daily_sales < 1
                        ? <Chip size="small" label="Dead" color="error" variant="outlined" />
                        : s.cover < 7 ? <Chip size="small" label="Reorder" color="warning" />
                          : s.cover > 45 ? <Chip size="small" label="Overstock" color="info" variant="outlined" />
                            : <Chip size="small" label="Healthy" color="success" variant="outlined" />}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {tab === 1 && (
            <Table size="small" sx={{ mt: 1 }} data-testid="stock-table-reorder">
              <TableHead>
                <TableRow><TableCell>SKU</TableCell><TableCell align="right">Qty left</TableCell><TableCell align="right">Days of cover</TableCell><TableCell align="right">Suggested reorder qty (14d)</TableCell></TableRow>
              </TableHead>
              <TableBody>
                {si.reorder.map(r => (
                  <TableRow key={r.sku} hover>
                    <TableCell sx={{ fontWeight: 600 }}>{r.name}</TableCell>
                    <TableCell align="right">{r.qty}</TableCell>
                    <TableCell align="right" sx={{ color: r.coverDays < 3 ? 'error.main' : 'warning.main', fontWeight: 700 }}>{r.coverDays}</TableCell>
                    <TableCell align="right"><Chip size="small" color="primary" label={`+${r.suggestion} units`} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {tab === 2 && (
            <Table size="small" sx={{ mt: 1 }} data-testid="stock-table-dead">
              <TableHead>
                <TableRow><TableCell>SKU</TableCell><TableCell align="right">Qty</TableCell><TableCell align="right">Locked capital</TableCell><TableCell align="right">Last sold</TableCell><TableCell>Suggestion</TableCell></TableRow>
              </TableHead>
              <TableBody>
                {si.dead_items.map(d => (
                  <TableRow key={d.sku} hover>
                    <TableCell sx={{ fontWeight: 600 }}>{d.name}</TableCell>
                    <TableCell align="right">{d.qty}</TableCell>
                    <TableCell align="right" sx={{ color: 'error.main', fontWeight: 700 }}>{fmtINR(d.value)}</TableCell>
                    <TableCell align="right">{d.lastSold} days ago</TableCell>
                    <TableCell><Chip size="small" variant="outlined" label="Bundle into scheme / liquidate" /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}

          {tab === 3 && (
            <Table size="small" sx={{ mt: 1 }} data-testid="stock-table-overstocked">
              <TableHead>
                <TableRow><TableCell>SKU</TableCell><TableCell align="right">Days of cover</TableCell><TableCell align="right">Value held</TableCell><TableCell>Suggestion</TableCell></TableRow>
              </TableHead>
              <TableBody>
                {si.overstocked.map(o => (
                  <TableRow key={o.sku} hover>
                    <TableCell sx={{ fontWeight: 600 }}>{o.name}</TableCell>
                    <TableCell align="right">{o.coverDays}</TableCell>
                    <TableCell align="right">{fmtINR(o.value)}</TableCell>
                    <TableCell><Chip size="small" variant="outlined" label="Pause purchase / push on beats" /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </Box>
  )
}
