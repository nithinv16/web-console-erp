'use client'
/**
 * Trade schemes (20261225000001_trade_schemes.sql): "buy 10 get 1" free goods and
 * discount offers that apply on invoices and the POS, with usage, free goods cost and
 * the supplier's share per offer.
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
import { fetchSchemeUsage, listSchemes, type SchemeRow, type SchemeUsage } from '@/lib/repositories/schemes'
import { schemeSummary, schemeStatusOf, SCHEME_STATUS_COLOR, SCHEME_STATUS_LABEL, type EffectiveSchemeStatus } from '@/lib/services/schemes/describe'

const money = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

export default function SchemesPage() {
  const router = useRouter()
  const { user } = useAuth()
  const [rows, setRows] = useState<SchemeRow[]>([])
  const [usage, setUsage] = useState<Map<string, SchemeUsage>>(new Map())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')

  const load = async () => {
    if (!user?.id) return
    setLoading(true)
    try {
      const [list, use] = await Promise.all([listSchemes(user.id), fetchSchemeUsage(user.id)])
      setRows(list)
      setUsage(use)
      setError(null)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => rows
    .map((r) => ({ ...r, effective: schemeStatusOf(r) }))
    .filter((r) => !status || r.effective === status)
    .filter((r) => {
      const t = search.trim().toLowerCase()
      return !t || r.name.toLowerCase().includes(t)
    }), [rows, search, status])

  const totals = useMemo(() => {
    let bills = 0, given = 0, share = 0
    usage.forEach((u) => { bills += u.bills; given += u.free_goods_cost + u.discount_given; share += u.supplier_share })
    return { running: rows.filter((r) => schemeStatusOf(r) === 'active').length, bills, given, share }
  }, [rows, usage])

  return (
    <PageShell
      title="Schemes & Offers"
      subtitle="Buy-X-get-Y free goods and discount offers. They apply on your invoices and POS bills for the customers you choose."
      actions={<Button variant="contained" startIcon={<Add />} onClick={() => router.push('/erp/sales/schemes/new')}>New offer</Button>}
    >
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[['Running offers', totals.running], ['Bills with offers', totals.bills], ['Given away (cost / discount)', money(totals.given)], ['Owed by suppliers', money(totals.share)]].map(([k, v]) => (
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
            {(['active', 'scheduled', 'ended', 'paused', 'draft', 'archived'] as EffectiveSchemeStatus[]).map((s) => (
              <MenuItem key={s} value={s}>{SCHEME_STATUS_LABEL[s]}</MenuItem>
            ))}
          </TextField>
        </CardContent>
      </Card>
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={load}>Retry</Button>}>{error}</Alert>}
      {!loading && !error && rows.length === 0 && (
        <Alert severity="info">No offers yet. Create one such as “Buy 10 get 1 free” or “5% off above ₹1,000”.</Alert>
      )}
      {!loading && !error && rows.length > 0 && shown.length === 0 && <Alert severity="info">No offer matches the search.</Alert>}
      {shown.length > 0 && (
        <Card>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Offer</TableCell><TableCell>For</TableCell><TableCell align="right">Bills</TableCell>
                  <TableCell align="right">Given away</TableCell><TableCell align="right">Supplier owes</TableCell><TableCell>Status</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {shown.map((r) => {
                  const u = usage.get(r.id)
                  return (
                    <TableRow key={r.id} hover sx={{ cursor: 'pointer' }} onClick={() => router.push(`/erp/sales/schemes/${r.id}`)}>
                      <TableCell>
                        <Typography fontWeight={600}>{r.name}</Typography>
                        <Typography variant="caption" color="text.secondary">{schemeSummary(r)}</Typography>
                      </TableCell>
                      <TableCell>{r.audience === 'everyone' ? 'Everyone' : 'Selected customers'}</TableCell>
                      <TableCell align="right">{u?.bills ?? 0}{r.max_redemptions ? ` / ${r.max_redemptions}` : ''}</TableCell>
                      <TableCell align="right">{money((u?.free_goods_cost ?? 0) + (u?.discount_given ?? 0))}</TableCell>
                      <TableCell align="right">{u?.supplier_share ? money(u.supplier_share) : '—'}</TableCell>
                      <TableCell><Chip size="small" label={SCHEME_STATUS_LABEL[r.effective]} color={SCHEME_STATUS_COLOR[r.effective]} /></TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}
    </PageShell>
  )
}
