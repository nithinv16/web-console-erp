'use client'
/**
 * Price lists: rates for named customers, customer groups or everyone, with quantity
 * slabs (20261225000000_seller_price_lists.sql). The seller's selling screens (invoices,
 * POS, sales orders, quotations) fill in the rate when a customer is chosen. The DukaaOn
 * retailer app keeps showing the catalogue price.
 */
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Alert, Button, Card, CardContent, Chip, Grid, InputAdornment, LinearProgress, MenuItem,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material'
import { Add, Search } from '@mui/icons-material'
import PageShell from '@/components/erp/PageShell'
import { useAuth } from '@/contexts/AuthContext'
import { listPriceLists, type PriceListSummary } from '@/lib/repositories/price-lists'
import { effectiveListStatus as effectiveStatus, LIST_STATUS_COLOR, LIST_STATUS_LABEL } from '@/lib/services/price-lists/status'

const fmtDate = (d: string | null) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-IN') : '')

export default function PriceListsPage() {
  const router = useRouter()
  const { user } = useAuth()
  const [rows, setRows] = useState<PriceListSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')

  const load = async () => {
    if (!user?.id) return
    setLoading(true)
    try {
      setRows(await listPriceLists(user.id))
      setError(null)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => rows
    .map((r) => ({ ...r, effective: effectiveStatus(r) }))
    .filter((r) => !status || r.effective === status)
    .filter((r) => {
      const t = search.trim().toLowerCase()
      return !t || r.name.toLowerCase().includes(t) || (r.description || '').toLowerCase().includes(t)
    }), [rows, search, status])

  const stats = useMemo(() => ({
    total: rows.length,
    live: rows.filter((r) => effectiveStatus(r) === 'active').length,
    drafts: rows.filter((r) => r.status === 'draft').length,
    lines: rows.filter((r) => effectiveStatus(r) === 'active').reduce((s, r) => s + r.item_count, 0),
  }), [rows])

  return (
    <PageShell
      title="Price Lists"
      subtitle="Give a shop, a group of shops or everyone their own rates and quantity slabs. They fill in on your bills, sales orders and quotations."
      actions={<Button variant="contained" startIcon={<Add />} onClick={() => router.push('/erp/sales/price-lists/new')}>New price list</Button>}
    >
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[['Price lists', stats.total], ['In force', stats.live], ['Drafts', stats.drafts], ['Rates in force', stats.lines]].map(([k, v]) => (
          <Grid item xs={6} md={3} key={String(k)}>
            <Card><CardContent><Typography color="text.secondary">{k}</Typography><Typography variant="h5">{v}</Typography></CardContent></Card>
          </Grid>
        ))}
      </Grid>
      <Card sx={{ mb: 2 }}>
        <CardContent sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <TextField size="small" placeholder="Search by name" value={search} onChange={(e) => setSearch(e.target.value)}
            InputProps={{ startAdornment: <InputAdornment position="start"><Search /></InputAdornment> }} sx={{ minWidth: 280 }} />
          <TextField select size="small" label="Status" value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: 160 }}>
            <MenuItem value="">All</MenuItem>
            {(['active', 'scheduled', 'ended', 'draft', 'archived'] as const).map((s) => (
              <MenuItem key={s} value={s}>{LIST_STATUS_LABEL[s]}</MenuItem>
            ))}
          </TextField>
        </CardContent>
      </Card>
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={load}>Retry</Button>}>{error}</Alert>}
      {!loading && !error && rows.length === 0 && (
        <Alert severity="info">
          No price lists yet. Create one to give a shop its negotiated rate, a lower rate for an area, or a case price for everyone.
        </Alert>
      )}
      {!loading && !error && rows.length > 0 && shown.length === 0 && <Alert severity="info">No price list matches the search.</Alert>}
      {shown.length > 0 && (
        <Card>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell><TableCell>For</TableCell><TableCell align="right">Rates</TableCell>
                  <TableCell>Dates</TableCell><TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {shown.map((r) => (
                  <TableRow key={r.id} hover sx={{ cursor: 'pointer' }} onClick={() => router.push(`/erp/sales/price-lists/${r.id}`)}>
                    <TableCell>
                      <Typography fontWeight={600}>{r.name}</Typography>
                      {r.description && <Typography variant="caption" color="text.secondary">{r.description}</Typography>}
                    </TableCell>
                    <TableCell>
                      {r.audience === 'everyone' ? 'Everyone' : `${r.member_count} customer${r.member_count === 1 ? '' : 's'} / group${r.member_count === 1 ? '' : 's'}`}
                    </TableCell>
                    <TableCell align="right">{r.item_count}</TableCell>
                    <TableCell>
                      {r.valid_from || r.valid_to ? `${fmtDate(r.valid_from) || 'Now'} – ${fmtDate(r.valid_to) || 'no end'}` : 'Always'}
                    </TableCell>
                    <TableCell>
                      <Chip size="small" label={LIST_STATUS_LABEL[r.effective]} color={LIST_STATUS_COLOR[r.effective]} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}
    </PageShell>
  )
}
