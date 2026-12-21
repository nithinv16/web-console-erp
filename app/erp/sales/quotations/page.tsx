'use client'
/**
 * Sales quotations (table `quotations`, 20261204000000_erp_modules.sql). Works for any
 * customer: shops from the DukaaOn app and direct customers alike.
 */
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Alert, Button, Card, CardContent, Chip, Grid, IconButton, InputAdornment, LinearProgress, MenuItem,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material'
import { Add, Delete, Search } from '@mui/icons-material'
import { toast } from 'react-hot-toast'
import PageShell from '@/components/erp/PageShell'
import { useAuth } from '@/contexts/AuthContext'
import { deleteQuotation, listQuotations, QUOTATION_STATUSES } from '@/lib/repositories/erp-modules'
import { localDate } from '@/lib/services/print-document'

const STATUS_COLOR: Record<string, any> = {
  draft: 'default', sent: 'info', accepted: 'success', rejected: 'error', expired: 'warning', converted: 'primary',
}
const money = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const today = () => localDate()

export default function QuotationsPage() {
  const router = useRouter()
  const { user } = useAuth()
  const [rows, setRows] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')

  const load = async () => {
    if (!user?.id) return
    setLoading(true)
    try {
      setRows(await listQuotations(user.id))
      setError(null)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [user?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // A sent quotation past its validity is expired, whether or not anyone marked it.
  const shown = useMemo(() => rows
    .map((r) => ({ ...r, effective: r.status === 'sent' && r.valid_until && r.valid_until < today() ? 'expired' : r.status }))
    .filter((r) => !status || r.effective === status)
    .filter((r) => {
      const t = search.trim().toLowerCase()
      return !t || r.quotation_number.toLowerCase().includes(t) || (r.customer?.business_name || '').toLowerCase().includes(t)
    }), [rows, search, status])

  const stats = useMemo(() => ({
    total: rows.length,
    open: rows.filter((r) => ['draft', 'sent'].includes(r.status)).length,
    won: rows.filter((r) => ['accepted', 'converted'].includes(r.status)).length,
    value: rows.filter((r) => ['draft', 'sent', 'accepted'].includes(r.status)).reduce((s, r) => s + Number(r.total_amount || 0), 0),
  }), [rows])

  const handleDelete = async (row: any) => {
    if (!user?.id || !confirm(`Delete draft ${row.quotation_number}?`)) return
    try {
      await deleteQuotation(user.id, row.id)
      toast.success('Draft deleted')
      load()
    } catch (e: any) {
      toast.error(e.message)
    }
  }

  return (
    <PageShell
      title="Sales Quotations"
      subtitle="Price offers to customers. Convert an accepted quotation into a sales order in one step."
      actions={<Button variant="contained" startIcon={<Add />} onClick={() => router.push('/erp/sales/quotations/new')}>Create Quotation</Button>}
    >
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[['Quotations', stats.total], ['Open', stats.open], ['Won', stats.won], ['Open value', money(stats.value)]].map(([k, v]) => (
          <Grid item xs={6} md={3} key={String(k)}>
            <Card><CardContent><Typography color="text.secondary">{k}</Typography><Typography variant="h5">{v}</Typography></CardContent></Card>
          </Grid>
        ))}
      </Grid>
      <Card sx={{ mb: 2 }}>
        <CardContent sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <TextField size="small" placeholder="Search number or customer" value={search} onChange={(e) => setSearch(e.target.value)}
            InputProps={{ startAdornment: <InputAdornment position="start"><Search /></InputAdornment> }} sx={{ minWidth: 280 }} />
          <TextField select size="small" label="Status" value={status} onChange={(e) => setStatus(e.target.value)} sx={{ minWidth: 160 }}>
            <MenuItem value="">All</MenuItem>
            {QUOTATION_STATUSES.map((s) => <MenuItem key={s} value={s} sx={{ textTransform: 'capitalize' }}>{s}</MenuItem>)}
          </TextField>
        </CardContent>
      </Card>
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!loading && !error && shown.length === 0 && (
        <Alert severity="info">No quotations yet. Create one to send a price offer to a customer.</Alert>
      )}
      {shown.length > 0 && (
        <Card>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Quotation #</TableCell><TableCell>Customer</TableCell><TableCell>Date</TableCell>
                  <TableCell>Valid until</TableCell><TableCell align="right">Value</TableCell><TableCell>Status</TableCell><TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {shown.map((r) => (
                  <TableRow key={r.id} hover sx={{ cursor: 'pointer' }} onClick={() => router.push(`/erp/sales/quotations/${r.id}`)}>
                    <TableCell>{r.quotation_number}</TableCell>
                    <TableCell>{r.customer?.business_name || '—'}</TableCell>
                    <TableCell>{new Date(r.quotation_date).toLocaleDateString('en-IN')}</TableCell>
                    <TableCell>{r.valid_until ? new Date(r.valid_until).toLocaleDateString('en-IN') : '—'}</TableCell>
                    <TableCell align="right">{money(r.total_amount)}</TableCell>
                    <TableCell><Chip size="small" label={r.effective} color={STATUS_COLOR[r.effective]} sx={{ textTransform: 'capitalize' }} /></TableCell>
                    <TableCell onClick={(e) => e.stopPropagation()}>
                      {r.status === 'draft' && (
                        <Tooltip title="Delete draft"><IconButton size="small" onClick={() => handleDelete(r)}><Delete fontSize="small" /></IconButton></Tooltip>
                      )}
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
