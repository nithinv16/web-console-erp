'use client'
/**
 * Profitability: net sales, cost of goods as recorded when they left stock, free goods
 * cost, gross profit and margin, by bill, product, buyer, month or batch. Lines without a
 * recorded cost are counted apart and kept out of margins. The supplier's share of
 * schemes is shown in its own column, outside profit. 20261230000000_profit_drilldown.sql.
 */
import { useEffect, useMemo, useState } from 'react'
import {
  Alert, Box, Button, Card, CardContent, Chip, Grid, InputAdornment, LinearProgress, MenuItem, Table, TableBody, TableCell,
  TableContainer, TableHead, TableRow, TableSortLabel, TextField, Typography,
} from '@mui/material'
import { Search } from '@mui/icons-material'
import PageShell from '@/components/erp/PageShell'
import InvoiceProfitDialog from '@/components/erp/InvoiceProfitDialog'
import { useAuth } from '@/contexts/AuthContext'
import { fetchProfitLines, groupLines, groupsToCsv, totalsOf, type GroupBy, type ProfitGroup, type ProfitLine } from '@/lib/repositories/profit'
import { localDate } from '@/lib/services/print-document'

const money = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const firstOfMonth = () => `${localDate().slice(0, 7)}-01`
const GROUP_LABEL: Record<GroupBy, string> = { bill: 'Bill', product: 'Product', buyer: 'Buyer', month: 'Month', batch: 'Product and batch' }
type SortKey = 'label' | 'revenue' | 'profit' | 'margin' | 'cost'

export default function ProfitPage() {
  const { user } = useAuth()
  const sellerId = user?.id || ''
  const [from, setFrom] = useState(firstOfMonth())
  const [to, setTo] = useState(localDate())
  const [rows, setRows] = useState<ProfitLine[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [by, setBy] = useState<GroupBy>('bill')
  const [buyer, setBuyer] = useState('')
  const [product, setProduct] = useState('')
  const [search, setSearch] = useState('')
  const [onlyLoss, setOnlyLoss] = useState(false)
  const [sort, setSort] = useState<{ key: SortKey; dir: 'asc' | 'desc' }>({ key: 'revenue', dir: 'desc' })
  const [open, setOpen] = useState<{ id: string; invoice_number: string } | null>(null)

  useEffect(() => {
    if (!sellerId || !from || !to) return
    let cancelled = false
    setLoading(true)
    fetchProfitLines(sellerId, from, to)
      .then((r) => { if (!cancelled) { setRows(r); setError(null) } })
      .catch((e) => { if (!cancelled) setError(e.message) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [sellerId, from, to])

  const buyers = useMemo(() => Array.from(new Map(rows.map((r) => [r.customer_id || r.customer_name, r.customer_name])).entries()).sort((a, b) => a[1].localeCompare(b[1])), [rows])
  const products = useMemo(() => Array.from(new Map(rows.filter((r) => r.product_id).map((r) => [r.product_id!, r.product_name || ''])).entries()).sort((a, b) => a[1].localeCompare(b[1])), [rows])

  const term = search.trim().toLowerCase()
  const filtered = useMemo(() => rows
    .filter((r) => !buyer || (r.customer_id || r.customer_name) === buyer)
    .filter((r) => !product || r.product_id === product)
    .filter((r) => !term || `${r.sale_invoice_number} ${r.invoice_number} ${r.product_name || ''} ${r.description || ''} ${r.batches || ''} ${r.customer_name}`.toLowerCase().includes(term)),
  [rows, buyer, product, term])

  const total = useMemo(() => totalsOf(filtered), [filtered])
  const groups = useMemo(() => {
    const g = groupLines(filtered, by).filter((x) => !onlyLoss || x.profit < 0)
    const val = (x: ProfitGroup) => (sort.key === 'label' ? x.label : sort.key === 'margin' ? (x.margin ?? -1e9) : x[sort.key])
    return g.sort((a, b) => {
      const va = val(a), vb = val(b)
      const c = typeof va === 'string' ? va.localeCompare(String(vb)) : (va as number) - (vb as number)
      return sort.dir === 'asc' ? c : -c
    })
  }, [filtered, by, onlyLoss, sort])

  const exportCsv = () => {
    const blob = new Blob([groupsToCsv(groups, by)], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `profit-by-${by}-${from}-to-${to}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const head = (key: SortKey, label: string, align: 'left' | 'right' = 'right') => (
    <TableCell align={align} sortDirection={sort.key === key ? sort.dir : false}>
      <TableSortLabel active={sort.key === key} direction={sort.key === key ? sort.dir : 'desc'}
        onClick={() => setSort({ key, dir: sort.key === key && sort.dir === 'desc' ? 'asc' : 'desc' })}>{label}</TableSortLabel>
    </TableCell>
  )

  return (
    <PageShell
      title="Profit by bill, product and buyer"
      subtitle="Net sales after discounts and returns, before GST, against the cost recorded when the goods left stock. Only you see this."
      actions={<Button variant="outlined" disabled={groups.length === 0} onClick={exportCsv}>Export CSV</Button>}
    >
      <Card sx={{ mb: 2 }}>
        <CardContent sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
          <TextField size="small" type="date" label="From" InputLabelProps={{ shrink: true }} value={from} onChange={(e) => setFrom(e.target.value)} />
          <TextField size="small" type="date" label="To" InputLabelProps={{ shrink: true }} value={to} onChange={(e) => setTo(e.target.value)} />
          <TextField select size="small" label="Show by" value={by} onChange={(e) => setBy(e.target.value as GroupBy)} sx={{ minWidth: 170 }}>
            {(Object.keys(GROUP_LABEL) as GroupBy[]).map((k) => <MenuItem key={k} value={k}>{GROUP_LABEL[k]}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Buyer" value={buyer} onChange={(e) => setBuyer(e.target.value)} sx={{ minWidth: 180 }}>
            <MenuItem value="">All buyers</MenuItem>
            {buyers.map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
          </TextField>
          <TextField select size="small" label="Product" value={product} onChange={(e) => setProduct(e.target.value)} sx={{ minWidth: 180 }}>
            <MenuItem value="">All products</MenuItem>
            {products.map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
          </TextField>
          <TextField size="small" placeholder="Bill, batch, product…" value={search} onChange={(e) => setSearch(e.target.value)}
            InputProps={{ startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> }} sx={{ minWidth: 200 }} />
          <Chip label="Only losses" color={onlyLoss ? 'error' : 'default'} variant={onlyLoss ? 'filled' : 'outlined'} onClick={() => setOnlyLoss((v) => !v)} />
        </CardContent>
      </Card>

      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[['Net sales', money(total.revenue)], ['Cost of goods', money(total.cost)], ['Free goods cost', money(total.free_cost)],
          ['Gross profit', money(total.profit)], ['Margin', total.margin == null ? '—' : `${total.margin}%`], ['Supplier share (claimable)', money(total.supplier_share)]].map(([k, v]) => (
          <Grid item xs={6} md={2} key={k}>
            <Card><CardContent>
              <Typography variant="body2" color="text.secondary">{k}</Typography>
              <Typography variant="h5" color={k === 'Gross profit' && total.profit < 0 ? 'error' : undefined}>{v}</Typography>
            </CardContent></Card>
          </Grid>
        ))}
      </Grid>
      {total.unknown_lines > 0 && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          {total.unknown_lines} line(s) with {money(total.unknown_revenue)} of sales have no recorded issue cost, so they are left out of gross profit and margin
          instead of being costed at today&apos;s price. Open a bill to see why.
        </Alert>
      )}

      {!loading && groups.length === 0 && <Alert severity="info">No sales bills in this period.</Alert>}
      {groups.length > 0 && (
        <Card>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  {head('label', GROUP_LABEL[by], 'left')}
                  {head('revenue', 'Net sales')}
                  {head('cost', 'Cost of goods')}
                  <TableCell align="right">Free goods</TableCell>
                  {head('profit', 'Gross profit')}
                  {head('margin', 'Margin')}
                  <TableCell align="right">Unknown cost</TableCell>
                  <TableCell align="right">Supplier share</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {groups.map((g) => (
                  <TableRow key={g.key} hover sx={{ cursor: g.invoice_id ? 'pointer' : undefined }}
                    onClick={() => g.invoice_id && setOpen({ id: g.invoice_id, invoice_number: g.label })}>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>{g.label}</Typography>
                      {g.sub && <Typography variant="caption" color="text.secondary">{g.sub}</Typography>}
                    </TableCell>
                    <TableCell align="right">{money(g.revenue)}</TableCell>
                    <TableCell align="right">{money(g.cost)}</TableCell>
                    <TableCell align="right">{g.free_cost ? money(g.free_cost) : '—'}</TableCell>
                    <TableCell align="right" sx={{ color: g.profit < 0 ? 'error.main' : undefined, fontWeight: 600 }}>{money(g.profit)}</TableCell>
                    <TableCell align="right">{g.margin == null ? '—' : `${g.margin}%`}</TableCell>
                    <TableCell align="right">{g.unknown_lines ? <Chip size="small" color="warning" label={`${g.unknown_lines} · ${money(g.unknown_revenue)}`} /> : '—'}</TableCell>
                    <TableCell align="right">{g.supplier_share ? money(g.supplier_share) : '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
          <Box sx={{ p: 1.5 }}>
            <Typography variant="caption" color="text.secondary">
              Returns count under the bill they reverse. A return put back in stock reverses its original cost; a damaged return not restocked keeps the cost as a loss.
              Delivered app orders without a bill are not here. Salesperson filters need staff logins, which the console does not have yet.
            </Typography>
          </Box>
        </Card>
      )}

      <InvoiceProfitDialog open={!!open} sellerId={sellerId} invoice={open} onClose={() => setOpen(null)} />
    </PageShell>
  )
}
