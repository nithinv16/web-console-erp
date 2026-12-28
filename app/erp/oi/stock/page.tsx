'use client'

import React, { useMemo, useState } from 'react'
import {
  Box, Card, CardContent, Grid, Typography, Stack, Chip, Table, TableHead, TableRow,
  TableCell, TableBody, Tabs, Tab, TextField, TableContainer, Button
} from '@mui/material'
import { useRouter } from 'next/navigation'
import PageShell from '@/components/erp/PageShell'
import { useOiData, OiLoading, OiEmpty, KpiCard } from '@/components/oi/OiWidgets'
import { stockIntelligence, fmtINR, type StockRow, type StockStatus } from '@/lib/oi/scoring'

const STATUS: Record<StockStatus, { label: string; color: 'error' | 'warning' | 'info' | 'success' | 'default' }> = {
  out: { label: 'Out of stock', color: 'error' },
  reorder: { label: 'Reorder', color: 'warning' },
  dead: { label: 'No sale 60d', color: 'error' },
  overstock: { label: 'Overstock', color: 'info' },
  slow: { label: 'Slow', color: 'default' },
  healthy: { label: 'Healthy', color: 'success' },
}

const qtyFmt = (n: number) => (Math.round(n * 100) / 100).toLocaleString('en-IN')
const PAGE = 200

export default function StockIntelligencePage() {
  const { data, error, reload } = useOiData()
  const router = useRouter()
  const [tab, setTab] = useState(0)
  const [search, setSearch] = useState('')
  const [limit, setLimit] = useState(PAGE)

  const si = useMemo(() => (data ? stockIntelligence(data) : null), [data])
  if (!data || !si) return <PageShell title="Stock Intelligence"><OiLoading error={error} onRetry={() => reload(true)} /></PageShell>

  const q = search.trim().toLowerCase()
  const lists: StockRow[][] = [
    [...si.rows].sort((a, b) => b.sold30 - a.sold30 || b.value - a.value),
    si.reorder,
    si.dead_items,
    si.overstocked,
  ]
  const rows = lists[tab].filter(r => !q || r.name.toLowerCase().includes(q) || r.category.toLowerCase().includes(q))
  const deadValue = si.dead_items.reduce((a, d) => a + d.value, 0)

  return (
    <PageShell title="Stock Intelligence"
      actions={<Button variant="contained" onClick={() => router.push('/erp/purchase/replenishment')}>Replenishment</Button>}
      subtitle="Stock on hand against what actually sold in the last 30 days (invoices and accepted DukaaOn app orders): days of cover, reorder signals and stock that is not moving.">
      <Box data-testid="oi-stock-page">
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={6} md={3}><KpiCard testId="stock-kpi-value" label="Stock value at cost" value={fmtINR(si.totalValue)} color="#3B82F6" sub={`${si.rows.length} products in stock or selling`} /></Grid>
          <Grid item xs={6} md={3}><KpiCard testId="stock-kpi-fast" label="Fast movers" value={String(si.fast)} color="#10B981" sub="1 unit a day or more" /></Grid>
          <Grid item xs={6} md={3}><KpiCard testId="stock-kpi-reorder" label="Reorder now" value={String(si.reorder.length)} color="#FF7D00" sub="under 7 days of cover, or out" /></Grid>
          <Grid item xs={6} md={3}><KpiCard testId="stock-kpi-dead" label="Not moving" value={fmtINR(deadValue)} color="#EF4444" sub={`${si.dead} products, no sale in 60 days`} /></Grid>
        </Grid>

        <Card>
          <CardContent>
            {si.rows.length === 0 ? (
              <OiEmpty title="No stock recorded" text="Add opening stock or receive a purchase order and your products show up here with their sales velocity."
                action={<Button size="small" onClick={() => router.push('/erp/inventory/products')}>Go to Products</Button>} />
            ) : (
              <>
                <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
                  <Tabs value={tab} onChange={(_, v) => { setTab(v); setLimit(PAGE) }} variant="scrollable" allowScrollButtonsMobile>
                    <Tab label={`All (${si.rows.length})`} data-testid="stock-tab-all" />
                    <Tab label={`Reorder (${si.reorder.length})`} data-testid="stock-tab-reorder" />
                    <Tab label={`Not moving (${si.dead_items.length})`} data-testid="stock-tab-dead" />
                    <Tab label={`Overstocked (${si.overstocked.length})`} data-testid="stock-tab-overstocked" />
                  </Tabs>
                  <TextField size="small" label="Search product or category" value={search} onChange={e => { setSearch(e.target.value); setLimit(PAGE) }} sx={{ minWidth: 220 }} />
                </Stack>

                <TableContainer sx={{ overflowX: 'auto', mt: 1 }}>
                  <Table size="small" data-testid={['stock-table-all', 'stock-table-reorder', 'stock-table-dead', 'stock-table-overstocked'][tab]}>
                    <TableHead>
                      <TableRow>
                        <TableCell>Product</TableCell>
                        <TableCell align="right">In stock</TableCell>
                        <TableCell align="right">Sold (30d)</TableCell>
                        <TableCell align="right">Per day</TableCell>
                        <TableCell align="right">Days of cover</TableCell>
                        <TableCell align="right">Last sold</TableCell>
                        <TableCell align="right">Value at cost</TableCell>
                        <TableCell>{tab === 1 ? 'Suggested order (14 days)' : 'Status'}</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {rows.slice(0, limit).map(s => (
                        <TableRow key={s.product_id} hover>
                          <TableCell>
                            <Typography variant="body2" sx={{ fontWeight: 600 }}>{s.name}{!s.active && <Typography component="span" variant="caption" color="text.secondary"> (inactive)</Typography>}</Typography>
                            <Typography variant="caption" color="text.secondary">{[s.category, s.warehouses > 1 ? `${s.warehouses} warehouses` : ''].filter(Boolean).join(' · ')}</Typography>
                          </TableCell>
                          <TableCell align="right">{qtyFmt(s.qty)} {s.unit}</TableCell>
                          <TableCell align="right">{qtyFmt(s.sold30)}</TableCell>
                          <TableCell align="right">{s.avg_daily_sales}</TableCell>
                          <TableCell align="right" sx={{ color: s.cover != null && s.cover < 3 ? 'error.main' : undefined, fontWeight: s.cover != null && s.cover < 7 ? 700 : 400 }}>
                            {s.cover == null ? '—' : s.cover}
                          </TableCell>
                          <TableCell align="right">{s.last_sold_days_ago == null ? 'None in 180d' : s.last_sold_days_ago === 0 ? 'Today' : `${s.last_sold_days_ago}d ago`}</TableCell>
                          <TableCell align="right">{fmtINR(s.value)}</TableCell>
                          <TableCell>
                            {tab === 1
                              ? <Chip size="small" color="primary" label={`+${s.suggestion} ${s.unit}`} />
                              : <Chip size="small" label={STATUS[s.status].label} color={STATUS[s.status].color} variant={s.status === 'reorder' || s.status === 'out' ? 'filled' : 'outlined'} />}
                          </TableCell>
                        </TableRow>
                      ))}
                      {rows.length === 0 && (
                        <TableRow><TableCell colSpan={8}><Typography variant="body2" color="text.secondary" sx={{ py: 2, textAlign: 'center' }}>Nothing in this list.</Typography></TableCell></TableRow>
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
                {rows.length > limit && (
                  <Box sx={{ textAlign: 'center', mt: 1.5 }}>
                    <Button size="small" onClick={() => setLimit(l => l + PAGE)}>Show more ({rows.length - limit} left)</Button>
                  </Box>
                )}
                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1.5 }}>
                  Sales lines typed in without a product (custom lines on app orders) cannot be counted against stock.
                </Typography>
              </>
            )}
          </CardContent>
        </Card>
      </Box>
    </PageShell>
  )
}
