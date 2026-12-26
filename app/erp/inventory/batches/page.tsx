'use client'
/**
 * Batches & expiry: what is expiring, held or recalled, and the actions on a batch
 * (receive, give "batch not known" units their batch, hold / recall / release, move,
 * write off or return to the supplier, trace who bought it).
 * 20261227000001_batches_and_expiry.sql; data access in lib/repositories/batches.ts.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  FormControlLabel, Grid, IconButton, InputAdornment, LinearProgress, Menu, MenuItem, Switch, Table, TableBody,
  TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material'
import { MoreVert, Search } from '@mui/icons-material'
import { toast } from 'react-hot-toast'
import PageShell from '@/components/erp/PageShell'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'
import {
  assignBatch, expiryBand, listLots, listProductsForTracking, newRequestId, receiveBatch, setBatchTracking, setLotStatus,
  traceLot, transferLot, updateLot, writeOffLot, type LotRow, type LotStatus, type LotTrace, type TrackedProduct,
} from '@/lib/repositories/batches'

const qty = (n: number) => Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 3 })
const money = (n: number | null) => (n == null ? '—' : `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`)
const fmt = (d: string | null) => (d ? new Date(`${d.slice(0, 10)}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')

type Show = 'stock' | 'expired' | '7' | '30' | '60' | '90' | 'quarantined' | 'recalled' | 'unknown' | 'all'
const SHOW_LABEL: Record<Show, string> = {
  stock: 'All batches in stock', expired: 'Expired', '7': 'Expiring within 7 days', '30': 'Within 30 days',
  '60': 'Within 60 days', '90': 'Within 90 days', quarantined: 'On hold', recalled: 'Recalled',
  unknown: 'Stock with no batch yet', all: 'All batches, including empty',
}
const WRITE_OFF_REASONS = ['Expired', 'Damaged', 'Returned to supplier', 'Recalled stock destroyed', 'Other']

function statusChip(l: LotRow) {
  if (l.status === 'recalled') return <Chip size="small" color="error" label="Recalled" />
  if (l.status === 'quarantined') return <Chip size="small" color="warning" label="On hold" />
  if (l.days_left != null && l.days_left < 0) return <Chip size="small" color="error" variant="outlined" label="Expired" />
  if (!l.saleable) return <Chip size="small" color="warning" variant="outlined" label="Too close to expiry" />
  return <Chip size="small" color="success" variant="outlined" label="Saleable" />
}

function daysChip(l: LotRow) {
  if (l.days_left == null) return null
  const band = expiryBand(l.days_left)
  const label = l.days_left < 0 ? `${-l.days_left} days ago` : l.days_left === 0 ? 'today' : `${l.days_left} days`
  const color = band === 'expired' || band === '7' ? 'error' : band === '30' ? 'warning' : band ? 'info' : 'default'
  return <Chip size="small" color={color as any} variant={band ? 'filled' : 'outlined'} label={label} sx={{ ml: 1 }} />
}

type Action =
  | { kind: 'assign'; lot: LotRow }
  | { kind: 'edit'; lot: LotRow }
  | { kind: 'status'; lot: LotRow; status: LotStatus }
  | { kind: 'writeoff'; lot: LotRow }
  | { kind: 'move'; lot: LotRow }

export default function BatchesPage() {
  const { user } = useAuth()
  const sellerId = user?.id || ''
  const [lots, setLots] = useState<LotRow[]>([])
  const [warehouses, setWarehouses] = useState<{ id: string; name: string; is_default: boolean }[]>([])
  const [suppliers, setSuppliers] = useState<{ id: string; name: string }[]>([])
  const [products, setProducts] = useState<TrackedProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [show, setShow] = useState<Show>('stock')
  const [menu, setMenu] = useState<{ el: HTMLElement; lot: LotRow } | null>(null)
  const [action, setAction] = useState<Action | null>(null)
  const [form, setForm] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [trace, setTrace] = useState<{ lot: LotRow; data: LotTrace | null } | null>(null)
  const [trackingOpen, setTrackingOpen] = useState(false)
  const [receiveOpen, setReceiveOpen] = useState(false)
  const actionKey = useRef(newRequestId('batch'))

  const load = async () => {
    if (!sellerId) return
    setLoading(true)
    try {
      const supabase = createClient() as any
      const [l, w, s, p] = await Promise.all([
        listLots(sellerId),
        supabase.from('warehouses').select('id, name, is_default').eq('seller_id', sellerId).eq('is_active', true).order('name'),
        supabase.from('suppliers').select('id, name').eq('seller_id', sellerId).eq('status', 'active').order('name'),
        listProductsForTracking(sellerId),
      ])
      setLots(l)
      setWarehouses(w.data || [])
      setSuppliers(s.data || [])
      setProducts(p)
      setError(null)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [sellerId]) // eslint-disable-line react-hooks/exhaustive-deps

  const tracked = useMemo(() => products.filter((p) => p.track_batches), [products])

  const shown = useMemo(() => {
    const term = search.trim().toLowerCase()
    return lots
      .filter((l) => !term || `${l.product_name} ${l.lot_number}`.toLowerCase().includes(term))
      .filter((l) => {
        if (show === 'all') return true
        if (l.quantity <= 0) return false
        if (show === 'stock') return true
        if (show === 'unknown') return l.lot_number === ''
        if (show === 'quarantined' || show === 'recalled') return l.status === show
        if (l.days_left == null) return false
        if (show === 'expired') return l.days_left < 0
        return l.days_left <= Number(show)
      })
  }, [lots, search, show])

  const kpi = useMemo(() => {
    const inStock = lots.filter((l) => l.quantity > 0)
    const sum = (f: (l: LotRow) => boolean) => inStock.filter(f).reduce((s, l) => s + l.quantity, 0)
    const count = (f: (l: LotRow) => boolean) => inStock.filter(f).length
    return [
      { key: 'expired' as Show, label: 'Expired', units: sum((l) => (l.days_left ?? 1) < 0), batches: count((l) => (l.days_left ?? 1) < 0), tone: 'error.main' },
      { key: '7' as Show, label: 'Expiring in 7 days', units: sum((l) => l.days_left != null && l.days_left >= 0 && l.days_left <= 7), batches: count((l) => l.days_left != null && l.days_left >= 0 && l.days_left <= 7), tone: 'error.main' },
      { key: '30' as Show, label: 'In 30 days', units: sum((l) => l.days_left != null && l.days_left > 7 && l.days_left <= 30), batches: count((l) => l.days_left != null && l.days_left > 7 && l.days_left <= 30), tone: 'warning.main' },
      { key: 'recalled' as Show, label: 'On hold or recalled', units: sum((l) => l.status !== 'active'), batches: count((l) => l.status !== 'active'), tone: 'warning.main' },
      { key: 'unknown' as Show, label: 'No batch yet', units: sum((l) => l.lot_number === ''), batches: count((l) => l.lot_number === ''), tone: 'text.primary' },
    ]
  }, [lots])

  const open = (a: Action) => {
    actionKey.current = newRequestId('batch')
    const l = a.lot
    const firstWh = l.balances[0]?.warehouse_id || ''
    setForm(
      a.kind === 'edit' ? { expiry: l.expiry_date || '', mfg: l.mfg_date || '', mrp: l.mrp == null ? '' : String(l.mrp) }
        : a.kind === 'assign' ? { warehouse: firstWh, quantity: String(l.balances[0]?.quantity ?? ''), lot: '', expiry: '', mfg: '' }
          : a.kind === 'writeoff' ? { warehouse: firstWh, quantity: String(l.balances[0]?.quantity ?? ''), reason: l.days_left != null && l.days_left < 0 ? 'Expired' : l.status === 'recalled' ? 'Recalled stock destroyed' : 'Damaged', note: '' }
            : a.kind === 'move' ? { warehouse: firstWh, to: warehouses.find((w) => w.id !== firstWh)?.id || '', quantity: String(l.balances[0]?.quantity ?? '') }
              : { reason: '' },
    )
    setAction(a)
    setMenu(null)
  }

  const f = (k: string) => form[k] ?? ''
  const setF = (k: string, v: string) => setForm((p) => ({ ...p, [k]: v }))

  const submit = async () => {
    if (!action) return
    const l = action.lot
    setBusy(true)
    try {
      if (action.kind === 'edit') {
        await updateLot(sellerId, l.id, f('expiry') || null, f('mfg') || null, f('mrp') ? Number(f('mrp')) : null)
        toast.success(`Batch ${l.lot_number} updated`)
      } else if (action.kind === 'assign') {
        if (!f('lot').trim()) throw new Error('Enter the batch number')
        await assignBatch(sellerId, l.product_id, f('warehouse'), Number(f('quantity')), f('lot').trim(), f('expiry') || null, f('mfg') || null)
        toast.success(`${f('quantity')} units now in batch ${f('lot').trim()}`)
      } else if (action.kind === 'status') {
        await setLotStatus(sellerId, l.id, action.status, f('reason').trim() || null)
        toast.success(action.status === 'active' ? `Batch ${l.lot_number} can be sold again` : action.status === 'recalled'
          ? `Batch ${l.lot_number} recalled. It cannot be sold. Use Trace to see who bought it.` : `Batch ${l.lot_number} is on hold`)
      } else if (action.kind === 'writeoff') {
        const reason = f('reason') === 'Other' ? f('note').trim() : [f('reason'), f('note').trim()].filter(Boolean).join(': ')
        await writeOffLot(sellerId, l.id, f('warehouse'), Number(f('quantity')), reason, actionKey.current)
        toast.success(`${f('quantity')} units of batch ${l.lot_number} taken out of stock`)
      } else if (action.kind === 'move') {
        if (!f('to') || f('to') === f('warehouse')) throw new Error('Choose another warehouse')
        await transferLot(sellerId, l.product_id, f('warehouse'), f('to'), Number(f('quantity')), l.lot_number)
        toast.success(`${f('quantity')} units of batch ${l.lot_number} moved`)
      }
      setAction(null)
      load()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }

  const openTrace = async (lot: LotRow) => {
    setMenu(null)
    setTrace({ lot, data: null })
    try {
      setTrace({ lot, data: await traceLot(sellerId, lot.id) })
    } catch (e: any) {
      toast.error(e.message)
      setTrace(null)
    }
  }

  const whName = (id: string) => warehouses.find((w) => w.id === id)?.name || 'Warehouse'
  const balanceIn = (l: LotRow, wh: string) => l.balances.find((b) => b.warehouse_id === wh)?.quantity ?? 0

  return (
    <PageShell
      title="Batches & expiry"
      subtitle="Stock by batch, earliest expiry first. Expired, held and recalled batches cannot be sold and are not shown as available."
      actions={<>
        <Button variant="outlined" onClick={() => setTrackingOpen(true)}>Batch tracking</Button>
        <Button variant="contained" disabled={tracked.length === 0} onClick={() => setReceiveOpen(true)}>Receive batch</Button>
      </>}
    >
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={load}>Retry</Button>}>{error}</Alert>}
      {!loading && !error && tracked.length === 0 && (
        <Alert severity="info" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={() => setTrackingOpen(true)}>Choose products</Button>}>
          No product tracks batches yet. Switch it on for products with an expiry date or a batch number (medicines, food, cosmetics).
          Other products work as before.
        </Alert>
      )}

      {tracked.length > 0 && (
        <Grid container spacing={2} sx={{ mb: 2 }}>
          {kpi.map((k) => (
            <Grid item xs={6} md={12 / 5 as any} key={k.label}>
              <Card sx={{ cursor: 'pointer', outline: show === k.key ? 2 : 0, outlineColor: 'primary.main' }} onClick={() => setShow(show === k.key ? 'stock' : k.key)}>
                <CardContent>
                  <Typography color="text.secondary" variant="body2">{k.label}</Typography>
                  <Typography variant="h5" sx={{ color: k.units > 0 ? k.tone : undefined }}>{qty(k.units)}</Typography>
                  <Typography variant="caption" color="text.secondary">{k.batches} batch{k.batches === 1 ? '' : 'es'}</Typography>
                </CardContent>
              </Card>
            </Grid>
          ))}
        </Grid>
      )}

      {tracked.length > 0 && (
        <Card sx={{ mb: 2 }}>
          <CardContent sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <TextField size="small" placeholder="Search product or batch" value={search} onChange={(e) => setSearch(e.target.value)}
              InputProps={{ startAdornment: <InputAdornment position="start"><Search /></InputAdornment> }} sx={{ minWidth: 260 }} />
            <TextField select size="small" label="Show" value={show} onChange={(e) => setShow(e.target.value as Show)} sx={{ minWidth: 240 }}>
              {(Object.keys(SHOW_LABEL) as Show[]).map((k) => <MenuItem key={k} value={k}>{SHOW_LABEL[k]}</MenuItem>)}
            </TextField>
            <Typography variant="caption" color="text.secondary" sx={{ flex: 1, minWidth: 220 }}>
              You get a notification when a batch reaches 90, 60, 30 and 7 days before expiry, and when it expires.
            </Typography>
          </CardContent>
        </Card>
      )}

      {tracked.length > 0 && !loading && shown.length === 0 && <Alert severity="success">Nothing to show here.</Alert>}

      {shown.length > 0 && (
        <Card>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Product</TableCell><TableCell>Batch</TableCell><TableCell>Expiry</TableCell><TableCell>MFG</TableCell>
                  <TableCell align="right">MRP</TableCell><TableCell align="right">Stock</TableCell><TableCell>Status</TableCell><TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {shown.map((l) => (
                  <TableRow key={l.id} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>{l.product_name}</Typography>
                      {l.supplier && <Typography variant="caption" color="text.secondary">{l.supplier}</Typography>}
                    </TableCell>
                    <TableCell>
                      {l.lot_number || <Chip size="small" variant="outlined" label="No batch yet" />}
                      {l.status_reason && <Typography variant="caption" display="block" color="text.secondary">{l.status_reason}</Typography>}
                    </TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmt(l.expiry_date)}{daysChip(l)}</TableCell>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmt(l.mfg_date)}</TableCell>
                    <TableCell align="right">{money(l.mrp)}</TableCell>
                    <TableCell align="right">
                      <b>{qty(l.quantity)}</b> {l.unit || ''}
                      {l.balances.length > 1 && l.balances.map((b) => (
                        <Typography key={b.warehouse_id} variant="caption" display="block" color="text.secondary">{b.warehouse}: {qty(b.quantity)}</Typography>
                      ))}
                    </TableCell>
                    <TableCell>{statusChip(l)}</TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      {l.lot_number === '' && l.quantity > 0
                        ? <Button size="small" onClick={() => open({ kind: 'assign', lot: l })}>Assign batch</Button>
                        : <Button size="small" onClick={() => openTrace(l)}>Trace</Button>}
                      <IconButton size="small" aria-label="More actions" onClick={(e) => setMenu({ el: e.currentTarget, lot: l })}><MoreVert fontSize="small" /></IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      <Menu anchorEl={menu?.el} open={!!menu} onClose={() => setMenu(null)}>
        {menu && menu.lot.lot_number === '' && [
          <MenuItem key="assign" disabled={menu.lot.quantity <= 0} onClick={() => open({ kind: 'assign', lot: menu.lot })}>Assign batch</MenuItem>,
          <MenuItem key="trace" onClick={() => openTrace(menu.lot)}>Trace</MenuItem>,
        ]}
        {menu && menu.lot.lot_number !== '' && [
          <MenuItem key="trace" onClick={() => openTrace(menu.lot)}>Trace buyers and bills</MenuItem>,
          <MenuItem key="edit" onClick={() => open({ kind: 'edit', lot: menu.lot })}>Edit expiry, MFG, MRP</MenuItem>,
          menu.lot.status !== 'quarantined' && <MenuItem key="hold" onClick={() => open({ kind: 'status', lot: menu.lot, status: 'quarantined' })}>Put on hold</MenuItem>,
          menu.lot.status !== 'recalled' && <MenuItem key="recall" onClick={() => open({ kind: 'status', lot: menu.lot, status: 'recalled' })}>Recall</MenuItem>,
          menu.lot.status !== 'active' && <MenuItem key="release" onClick={() => open({ kind: 'status', lot: menu.lot, status: 'active' })}>Release for sale</MenuItem>,
          <MenuItem key="move" disabled={menu.lot.quantity <= 0 || warehouses.length < 2} onClick={() => open({ kind: 'move', lot: menu.lot })}>Move to another warehouse</MenuItem>,
          <MenuItem key="writeoff" disabled={menu.lot.quantity <= 0} onClick={() => open({ kind: 'writeoff', lot: menu.lot })}>Write off or return to supplier</MenuItem>,
        ]}
      </Menu>

      <Dialog open={!!action} onClose={() => !busy && setAction(null)} maxWidth="xs" fullWidth>
        {action && (
          <>
            <DialogTitle>
              {action.kind === 'assign' ? `Assign a batch: ${action.lot.product_name}`
                : action.kind === 'edit' ? `Batch ${action.lot.lot_number}`
                  : action.kind === 'writeoff' ? `Take batch ${action.lot.lot_number} out of stock`
                    : action.kind === 'move' ? `Move batch ${action.lot.lot_number}`
                      : action.status === 'active' ? `Release batch ${action.lot.lot_number}`
                        : action.status === 'recalled' ? `Recall batch ${action.lot.lot_number}` : `Put batch ${action.lot.lot_number} on hold`}
            </DialogTitle>
            <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
              {action.kind === 'assign' && (
                <>
                  <Typography variant="body2" color="text.secondary">
                    These units were in stock before batch tracking, or were added without a batch. Count them by batch and
                    record each one. No stock moves.
                  </Typography>
                  {action.lot.balances.length > 1 && (
                    <TextField select label="Warehouse" value={f('warehouse')} onChange={(e) => { setF('warehouse', e.target.value); setF('quantity', String(balanceIn(action.lot, e.target.value))) }}>
                      {action.lot.balances.map((b) => <MenuItem key={b.warehouse_id} value={b.warehouse_id}>{b.warehouse} ({qty(b.quantity)})</MenuItem>)}
                    </TextField>
                  )}
                  <TextField label="Batch number" value={f('lot')} onChange={(e) => setF('lot', e.target.value)} required />
                  <TextField type="number" label="Units" value={f('quantity')} onChange={(e) => setF('quantity', e.target.value)}
                    helperText={`Up to ${qty(balanceIn(action.lot, f('warehouse')))} in ${whName(f('warehouse'))}`} />
                  <Box sx={{ display: 'flex', gap: 1.5 }}>
                    <TextField type="date" label="Expiry" InputLabelProps={{ shrink: true }} value={f('expiry')} onChange={(e) => setF('expiry', e.target.value)} fullWidth />
                    <TextField type="date" label="MFG (optional)" InputLabelProps={{ shrink: true }} value={f('mfg')} onChange={(e) => setF('mfg', e.target.value)} fullWidth />
                  </Box>
                </>
              )}
              {action.kind === 'edit' && (
                <>
                  <Box sx={{ display: 'flex', gap: 1.5 }}>
                    <TextField type="date" label="Expiry" InputLabelProps={{ shrink: true }} value={f('expiry')} onChange={(e) => setF('expiry', e.target.value)} fullWidth />
                    <TextField type="date" label="MFG" InputLabelProps={{ shrink: true }} value={f('mfg')} onChange={(e) => setF('mfg', e.target.value)} fullWidth />
                  </Box>
                  <TextField type="number" label="MRP" value={f('mrp')} onChange={(e) => setF('mrp', e.target.value)}
                    InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
                  <Typography variant="caption" color="text.secondary">A new expiry date restarts the 90/60/30/7-day alerts for this batch.</Typography>
                </>
              )}
              {action.kind === 'status' && (
                <>
                  <Typography variant="body2" color="text.secondary">
                    {action.status === 'recalled' ? 'A recalled batch cannot be sold from any warehouse. Trace shows every customer and bill that got it.'
                      : action.status === 'quarantined' ? 'Units on hold cannot be sold until you release them (for example while you check damage or quality).'
                        : 'The batch can be sold again (if it is not expired).'}
                  </Typography>
                  {action.status !== 'active' && (
                    <TextField label="Reason" value={f('reason')} onChange={(e) => setF('reason', e.target.value)} required
                      placeholder={action.status === 'recalled' ? 'e.g. Supplier recall notice 44' : 'e.g. Damaged cartons, checking'} />
                  )}
                </>
              )}
              {(action.kind === 'writeoff' || action.kind === 'move') && (
                <>
                  <TextField select label={action.kind === 'move' ? 'From' : 'Warehouse'} value={f('warehouse')}
                    onChange={(e) => { setF('warehouse', e.target.value); setF('quantity', String(balanceIn(action.lot, e.target.value))) }}>
                    {action.lot.balances.map((b) => <MenuItem key={b.warehouse_id} value={b.warehouse_id}>{b.warehouse} ({qty(b.quantity)})</MenuItem>)}
                  </TextField>
                  {action.kind === 'move' && (
                    <TextField select label="To" value={f('to')} onChange={(e) => setF('to', e.target.value)}>
                      {warehouses.filter((w) => w.id !== f('warehouse')).map((w) => <MenuItem key={w.id} value={w.id}>{w.name}</MenuItem>)}
                    </TextField>
                  )}
                  <TextField type="number" label="Units" value={f('quantity')} onChange={(e) => setF('quantity', e.target.value)}
                    helperText={`Up to ${qty(balanceIn(action.lot, f('warehouse')))}`} />
                  {action.kind === 'writeoff' && (
                    <>
                      <TextField select label="Why" value={f('reason')} onChange={(e) => setF('reason', e.target.value)}>
                        {WRITE_OFF_REASONS.map((r) => <MenuItem key={r} value={r}>{r}</MenuItem>)}
                      </TextField>
                      <TextField label={f('reason') === 'Other' ? 'Reason' : 'Note (optional)'} value={f('note')} onChange={(e) => setF('note', e.target.value)}
                        placeholder={f('reason') === 'Returned to supplier' ? 'e.g. debit note number' : ''} />
                      <Typography variant="caption" color="text.secondary">The units leave stock at their average cost and show in Stock Movements.</Typography>
                    </>
                  )}
                </>
              )}
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setAction(null)} disabled={busy}>Cancel</Button>
              <Button variant="contained" color={action.kind === 'status' && action.status === 'recalled' ? 'error' : 'primary'} disabled={busy} onClick={submit}>
                {busy ? 'Saving…' : action.kind === 'status' && action.status === 'recalled' ? 'Recall' : 'Save'}
              </Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      <TraceDialog trace={trace} onClose={() => setTrace(null)} />
      <TrackingDialog open={trackingOpen} products={products} sellerId={sellerId} onClose={() => setTrackingOpen(false)} onChanged={load} />
      <ReceiveBatchDialog open={receiveOpen} sellerId={sellerId} products={tracked} warehouses={warehouses} suppliers={suppliers}
        onClose={() => setReceiveOpen(false)} onSaved={load} />
    </PageShell>
  )
}

const MOVE_LABEL: Record<string, string> = {
  invoice: 'Bill', order: 'App order', credit_note: 'Return', transfer: 'Moved', purchase_order: 'Purchase receipt',
  batch_receipt: 'Received', batch_assign: 'Batch assigned', opening: 'Opening stock', stock_adjustment: 'Adjustment',
}

function TraceDialog({ trace, onClose }: { trace: { lot: LotRow; data: LotTrace | null } | null; onClose: () => void }) {
  const data = trace?.data
  const buyers = useMemo(() => {
    const m = new Map<string, { name: string; phone: string | null; units: number; docs: Set<string> }>()
    for (const mv of data?.movements || []) {
      if (!mv.customer || !['invoice', 'order', 'credit_note'].includes(mv.type || '')) continue
      const k = `${mv.customer}|${mv.customer_phone || ''}`
      const e = m.get(k) || { name: mv.customer, phone: mv.customer_phone, units: 0, docs: new Set<string>() }
      e.units += -mv.quantity
      if (mv.document) e.docs.add(mv.document)
      m.set(k, e)
    }
    return Array.from(m.values()).filter((b) => b.units > 0.0005)
  }, [data])
  return (
    <Dialog open={!!trace} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Trace: {trace?.lot.product_name} {trace?.lot.lot_number ? `batch ${trace.lot.lot_number}` : '(no batch)'}</DialogTitle>
      <DialogContent>
        {!data && <LinearProgress />}
        {data && (
          <>
            <Typography variant="subtitle2" sx={{ mb: 0.5 }}>In stock now</Typography>
            <Typography variant="body2" sx={{ mb: 2 }}>
              {data.balances.length === 0 ? 'None' : data.balances.map((b) => `${b.warehouse}: ${qty(b.quantity)}`).join(' · ')}
            </Typography>
            <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Who has it ({buyers.length})</Typography>
            {buyers.length === 0 ? <Typography variant="body2" sx={{ mb: 2 }}>No customer has units of this batch.</Typography> : (
              <Table size="small" sx={{ mb: 2 }}>
                <TableHead><TableRow><TableCell>Customer</TableCell><TableCell>Phone</TableCell><TableCell align="right">Units kept</TableCell><TableCell>Bills / orders</TableCell></TableRow></TableHead>
                <TableBody>
                  {buyers.map((b) => (
                    <TableRow key={`${b.name}|${b.phone}`}><TableCell>{b.name}</TableCell><TableCell>{b.phone || '—'}</TableCell><TableCell align="right">{qty(b.units)}</TableCell><TableCell>{Array.from(b.docs).join(', ') || '—'}</TableCell></TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
            <Typography variant="subtitle2" sx={{ mb: 0.5 }}>Every movement</Typography>
            <Table size="small">
              <TableHead><TableRow><TableCell>When</TableCell><TableCell>What</TableCell><TableCell>Document</TableCell><TableCell>Customer</TableCell><TableCell>Warehouse</TableCell><TableCell align="right">Units</TableCell></TableRow></TableHead>
              <TableBody>
                {data.movements.map((m, i) => (
                  <TableRow key={i}>
                    <TableCell sx={{ whiteSpace: 'nowrap' }}>{new Date(m.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' })}</TableCell>
                    <TableCell>{MOVE_LABEL[m.type || ''] || m.type || '—'}{m.unsaleable && <Chip size="small" color="warning" label="was not saleable" sx={{ ml: 1 }} />}</TableCell>
                    <TableCell>{m.document || '—'}</TableCell>
                    <TableCell>{m.customer || '—'}</TableCell>
                    <TableCell>{m.warehouse}</TableCell>
                    <TableCell align="right" sx={{ color: m.quantity < 0 ? 'error.main' : 'success.main' }}>{m.quantity > 0 ? '+' : ''}{qty(m.quantity)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  )
}

function TrackingDialog({ open, products, sellerId, onClose, onChanged }: {
  open: boolean; products: TrackedProduct[]; sellerId: string; onClose: () => void; onChanged: () => void
}) {
  const [search, setSearch] = useState('')
  const [days, setDays] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState<string | null>(null)
  useEffect(() => {
    if (open) setDays(Object.fromEntries(products.map((p) => [p.id, p.sell_by_days == null ? '' : String(p.sell_by_days)])))
  }, [open, products])
  const shown = products.filter((p) => !search.trim() || p.name.toLowerCase().includes(search.trim().toLowerCase())).slice(0, 200)
  const save = async (p: TrackedProduct, enabled: boolean) => {
    const d = days[p.id]?.trim()
    if (d && (!/^\d+$/.test(d) || Number(d) > 3650)) return toast.error('Days before expiry must be a whole number up to 3650')
    if (!enabled && p.track_batches && !confirm(`Stop tracking batches for ${p.name}? Its batches are kept, but new stock movements will not be split by batch.`)) return
    setBusy(p.id)
    try {
      await setBatchTracking(sellerId, p.id, enabled, d ? Number(d) : null)
      toast.success(enabled ? (p.track_batches ? `${p.name} saved` : `${p.name} now tracks batches. Its current stock shows as "no batch yet": assign it from the list.`) : `${p.name} no longer tracks batches`)
      onChanged()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setBusy(null)
    }
  }
  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Batch tracking</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          Products that track batches are received with a batch number and expiry, sold earliest expiry first, and cannot be
          sold once expired, on hold or recalled. &quot;Stop selling&quot; keeps a batch off sale that many days before its expiry.
        </Typography>
        <TextField size="small" fullWidth placeholder="Search products" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ mb: 1 }}
          InputProps={{ startAdornment: <InputAdornment position="start"><Search /></InputAdornment> }} />
        <Table size="small">
          <TableHead><TableRow><TableCell>Product</TableCell><TableCell align="right">Stock</TableCell><TableCell sx={{ width: 150 }}>Stop selling (days before expiry)</TableCell><TableCell>Track</TableCell></TableRow></TableHead>
          <TableBody>
            {shown.map((p) => (
              <TableRow key={p.id}>
                <TableCell>{p.name}</TableCell>
                <TableCell align="right">{qty(p.stock_available)}</TableCell>
                <TableCell>
                  <TextField size="small" value={days[p.id] ?? ''} placeholder="0" inputProps={{ inputMode: 'numeric' }}
                    onChange={(e) => setDays({ ...days, [p.id]: e.target.value })}
                    onBlur={() => p.track_batches && (days[p.id] ?? '') !== (p.sell_by_days == null ? '' : String(p.sell_by_days)) && save(p, true)} />
                </TableCell>
                <TableCell>
                  <FormControlLabel label="" control={<Switch checked={p.track_batches} disabled={busy === p.id} onChange={(e) => save(p, e.target.checked)} />} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {products.length > shown.length && <Typography variant="caption" color="text.secondary">Search to find more products.</Typography>}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Done</Button></DialogActions>
    </Dialog>
  )
}

function ReceiveBatchDialog({ open, sellerId, products, warehouses, suppliers, onClose, onSaved }: {
  open: boolean; sellerId: string; products: TrackedProduct[]; warehouses: { id: string; name: string; is_default: boolean }[]
  suppliers: { id: string; name: string }[]; onClose: () => void; onSaved: () => void
}) {
  const [v, setV] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const key = useRef(newRequestId('receive_batch'))
  useEffect(() => {
    if (!open) return
    key.current = newRequestId('receive_batch')
    setV({ warehouse: warehouses.find((w) => w.is_default)?.id || warehouses[0]?.id || '' })
  }, [open, warehouses])
  const set = (k: string, val: string) => setV((p) => ({ ...p, [k]: val }))
  const save = async () => {
    if (!v.product) return toast.error('Choose the product')
    if (!v.lot?.trim()) return toast.error('Enter the batch number')
    if (!(Number(v.quantity) > 0)) return toast.error('Enter the quantity received')
    if (!v.expiry && !confirm('No expiry date: this batch will never expire. Save anyway?')) return
    setBusy(true)
    try {
      await receiveBatch(sellerId, {
        productId: v.product, warehouseId: v.warehouse || null, lotNumber: v.lot.trim(), quantity: Number(v.quantity),
        expiryDate: v.expiry || null, mfgDate: v.mfg || null, unitCost: v.cost ? Number(v.cost) : null, mrp: v.mrp ? Number(v.mrp) : null,
        supplierId: v.supplier || null, requestId: key.current,
      })
      toast.success(`Batch ${v.lot.trim()} received: ${v.quantity} units added to stock`)
      onSaved()
      onClose()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog open={open} onClose={() => !busy && onClose()} maxWidth="sm" fullWidth>
      <DialogTitle>Receive a batch</DialogTitle>
      <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
        <Typography variant="body2" color="text.secondary">For stock that arrives without a purchase order. Goods on a purchase order are received from the order.</Typography>
        <Autocomplete options={products} getOptionLabel={(p) => p.name} value={products.find((p) => p.id === v.product) || null}
          onChange={(_, p) => set('product', p?.id || '')} renderInput={(p) => <TextField {...p} label="Product" required />} />
        <Box sx={{ display: 'flex', gap: 1.5 }}>
          <TextField label="Batch number" value={v.lot || ''} onChange={(e) => set('lot', e.target.value)} required fullWidth />
          <TextField type="number" label="Quantity" value={v.quantity || ''} onChange={(e) => set('quantity', e.target.value)} required fullWidth />
        </Box>
        <Box sx={{ display: 'flex', gap: 1.5 }}>
          <TextField type="date" label="Expiry" InputLabelProps={{ shrink: true }} value={v.expiry || ''} onChange={(e) => set('expiry', e.target.value)} fullWidth />
          <TextField type="date" label="MFG (optional)" InputLabelProps={{ shrink: true }} value={v.mfg || ''} onChange={(e) => set('mfg', e.target.value)} fullWidth />
        </Box>
        <Box sx={{ display: 'flex', gap: 1.5 }}>
          <TextField type="number" label="Buy cost per unit" value={v.cost || ''} onChange={(e) => set('cost', e.target.value)} fullWidth
            InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} helperText="Before GST. Empty = current average cost" />
          <TextField type="number" label="MRP (optional)" value={v.mrp || ''} onChange={(e) => set('mrp', e.target.value)} fullWidth
            InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
        </Box>
        <Box sx={{ display: 'flex', gap: 1.5 }}>
          {warehouses.length > 1 && (
            <TextField select label="Warehouse" value={v.warehouse || ''} onChange={(e) => set('warehouse', e.target.value)} fullWidth>
              {warehouses.map((w) => <MenuItem key={w.id} value={w.id}>{w.name}</MenuItem>)}
            </TextField>
          )}
          <TextField select label="Supplier (optional)" value={v.supplier || ''} onChange={(e) => set('supplier', e.target.value)} fullWidth>
            <MenuItem value="">None</MenuItem>
            {suppliers.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
          </TextField>
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={save} disabled={busy}>{busy ? 'Saving…' : 'Add to stock'}</Button>
      </DialogActions>
    </Dialog>
  )
}
