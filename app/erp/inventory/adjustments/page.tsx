'use client'
/**
 * Stock adjustments: corrections, damage, counts, posted through the stock ledger by
 * /erp/inventory/adjustments/new (and the stock dialogs on the Inventory and Product
 * pages). Each is an inventory_transactions row with reference_type 'stock_adjustment';
 * there is no separate adjustments table to drift from the stock itself.
 */
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Alert, Button, Card, CardContent, Chip, Grid, InputAdornment, LinearProgress, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material'
import { Add, Search } from '@mui/icons-material'
import PageShell from '@/components/erp/PageShell'
import { useAuth } from '@/contexts/AuthContext'
import { listStockAdjustments } from '@/lib/repositories/erp-modules'

export default function StockAdjustmentsPage() {
  const router = useRouter()
  const { user } = useAuth()
  const [rows, setRows] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')

  useEffect(() => {
    if (!user?.id) return
    listStockAdjustments(user.id).then(setRows).catch((e) => setError(e.message)).finally(() => setLoading(false))
  }, [user?.id])

  const shown = useMemo(() => {
    const t = search.trim().toLowerCase()
    return rows.filter((r) => !t || (r.product?.name || '').toLowerCase().includes(t) || (r.notes || '').toLowerCase().includes(t))
  }, [rows, search])
  const added = rows.filter((r) => r.transaction_type === 'in').reduce((s, r) => s + Number(r.quantity), 0)
  const removed = rows.filter((r) => r.transaction_type !== 'in').reduce((s, r) => s + Number(r.quantity), 0)

  return (
    <PageShell
      title="Stock Adjustments"
      subtitle="Corrections to stock outside sales and purchases: damage, expiry, counts and opening stock."
      actions={<Button variant="contained" startIcon={<Add />} onClick={() => router.push('/erp/inventory/adjustments/new')}>New Adjustment</Button>}
    >
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[['Adjustments', rows.length], ['Units added', added], ['Units removed', removed]].map(([k, v]) => (
          <Grid item xs={12} sm={4} key={String(k)}>
            <Card><CardContent><Typography color="text.secondary">{k}</Typography><Typography variant="h5">{Number(v).toLocaleString('en-IN')}</Typography></CardContent></Card>
          </Grid>
        ))}
      </Grid>
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <TextField size="small" placeholder="Search product or reason" value={search} onChange={(e) => setSearch(e.target.value)}
            InputProps={{ startAdornment: <InputAdornment position="start"><Search /></InputAdornment> }} sx={{ minWidth: 300 }} />
        </CardContent>
      </Card>
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {!loading && !error && shown.length === 0 && <Alert severity="info">No stock adjustments yet.</Alert>}
      {shown.length > 0 && (
        <Card>
          <TableContainer>
            <Table>
              <TableHead>
                <TableRow><TableCell>Date</TableCell><TableCell>Product</TableCell><TableCell>Warehouse</TableCell><TableCell align="right">Change</TableCell><TableCell>Reason</TableCell></TableRow>
              </TableHead>
              <TableBody>
                {shown.map((r) => {
                  const inbound = r.transaction_type === 'in'
                  return (
                    <TableRow key={r.id}>
                      <TableCell>{new Date(r.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</TableCell>
                      <TableCell>{r.product?.name || 'Deleted product'}</TableCell>
                      <TableCell>{r.warehouse?.name || '—'}</TableCell>
                      <TableCell align="right">
                        <Chip size="small" color={inbound ? 'success' : 'error'} label={`${inbound ? '+' : '−'}${Number(r.quantity)} ${r.product?.unit || ''}`} />
                      </TableCell>
                      <TableCell>{r.notes || '—'}</TableCell>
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
