'use client'
/**
 * Stock taking (physical count).
 *
 * Start a count, enter or scan what is on the shelf, then post. Posting writes one stock
 * adjustment per product whose count differs from the system stock, through the same
 * ledger as /erp/inventory/adjustments (setProductStock -> erp_apply_stock_movement), so
 * stock, the movements list and the adjustments list all agree.
 *
 * The count in progress is kept in this browser (localStorage, per seller) so a reload
 * or a lost connection does not lose it. Nothing touches stock until "Post".
 *
 * The previous page read `companies` / `erp_products` / `current_inventory` (a
 * company-based schema that is not used), found no products, and its "Complete" button
 * only cleared localStorage.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Alert, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid,
  InputAdornment, LinearProgress, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, Typography, FormControlLabel, Switch,
} from '@mui/material'
import { Add, QrCodeScanner, Search } from '@mui/icons-material'
import toast from 'react-hot-toast'
import PageShell from '@/components/erp/PageShell'
import BarcodeScanner from '@/components/barcode/BarcodeScanner'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'
import { setProductStock } from '@/lib/services/stock-ledger'
import { fetchAllRows } from '@/lib/utils/fetch-all'

interface CountProduct {
  id: string
  name: string
  unit: string | null
  barcode: string | null
  /** Physical units on hand, reserved ones included. */
  system: number
  /** Units held for orders (part of `system`). */
  reserved: number
}

interface CountSession {
  name: string
  startedAt: string
  /** product id -> counted quantity (as typed). Missing = not counted yet. */
  counts: Record<string, string>
}

const storageKey = (sellerId: string) => `dukaaon:stock_take:${sellerId}`
const round3 = (n: number) => Math.round(n * 1000) / 1000

export default function StockTakingPage() {
  const router = useRouter()
  const { user } = useAuth()
  const sellerId = user?.id
  const [products, setProducts] = useState<CountProduct[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [session, setSession] = useState<CountSession | null>(null)
  const [newOpen, setNewOpen] = useState(false)
  const [newName, setNewName] = useState('')
  const [search, setSearch] = useState('')
  const [onlyDiff, setOnlyDiff] = useState(false)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [posting, setPosting] = useState(false)

  const loadProducts = useCallback(async () => {
    if (!sellerId) return
    setLoading(true)
    setError(null)
    try {
      const supabase = createClient()
      // Every product and stock row, 1,000 per request (one response is capped at
      // 1,000 rows; the page used to stop at the first 2,000 products).
      const [prods, stock] = await Promise.all([
        fetchAllRows(() => supabase.from('products').select('id, name, unit, barcode').eq('seller_id', sellerId).order('name').order('id')),
        fetchAllRows(() => supabase.from('inventory_stock').select('product_id, quantity, reserved_quantity').eq('seller_id', sellerId).order('id')),
      ])
      // A count is compared with PHYSICAL stock (quantity), reserved units included:
      // they are still on the shelf. Comparing with available stock (quantity - reserved)
      // posted the reserved units again as a gain.
      const onHand = new Map<string, number>()
      const reserved = new Map<string, number>()
      ;(stock || []).forEach((r: any) => {
        onHand.set(r.product_id, (onHand.get(r.product_id) || 0) + (Number(r.quantity) || 0))
        reserved.set(r.product_id, (reserved.get(r.product_id) || 0) + (Number(r.reserved_quantity) || 0))
      })
      setProducts((prods || []).map((p: any) => ({
        id: p.id, name: p.name, unit: p.unit, barcode: p.barcode,
        system: round3(onHand.get(p.id) || 0), reserved: round3(reserved.get(p.id) || 0),
      })))
    } catch (e: any) {
      setError(e?.message || 'Could not load products')
    } finally {
      setLoading(false)
    }
  }, [sellerId])

  useEffect(() => {
    if (!sellerId) return
    loadProducts()
    try {
      const saved = localStorage.getItem(storageKey(sellerId))
      if (saved) setSession(JSON.parse(saved))
    } catch {
      // A corrupt saved count is simply dropped.
    }
  }, [sellerId, loadProducts])

  const save = (next: CountSession | null) => {
    setSession(next)
    if (!sellerId) return
    if (next) localStorage.setItem(storageKey(sellerId), JSON.stringify(next))
    else localStorage.removeItem(storageKey(sellerId))
  }

  const setCount = (productId: string, value: string) => {
    if (!session) return
    const counts = { ...session.counts }
    if (value === '') delete counts[productId]
    else counts[productId] = value
    save({ ...session, counts })
  }

  const rows = useMemo(() => products.map((p) => {
    const raw = session?.counts[p.id]
    const counted = raw === undefined || raw.trim() === '' ? null : Number(raw)
    const valid = counted === null || (Number.isFinite(counted) && counted >= 0)
    const diff = counted !== null && valid ? round3(counted - p.system) : null
    return { ...p, raw: raw ?? '', counted, valid, diff }
  }), [products, session])

  const shown = rows.filter((r) => {
    const t = search.trim().toLowerCase()
    if (t && !r.name.toLowerCase().includes(t) && !(r.barcode || '').toLowerCase().includes(t)) return false
    return !onlyDiff || (r.diff !== null && r.diff !== 0)
  })
  const counted = rows.filter((r) => r.counted !== null)
  const invalid = rows.filter((r) => !r.valid)
  const changes = rows.filter((r) => r.diff !== null && r.diff !== 0)

  const handleScan = (code: string) => {
    setScannerOpen(false)
    const value = code.trim()
    const match = products.find((p) => p.barcode && p.barcode === value)
    if (!match) {
      toast.error(`No product with barcode ${value}`)
      return
    }
    const current = Number(session?.counts[match.id] || 0) || 0
    setCount(match.id, String(current + 1))
    toast.success(`${match.name}: ${current + 1}`)
  }

  const post = async () => {
    if (!session || !sellerId) return
    setPosting(true)
    const failed: string[] = []
    let posted = 0
    for (const r of changes) {
      try {
        await setProductStock(createClient() as any, sellerId, r.id, r.counted as number, `Stock take: ${session.name}`, { basis: 'on_hand' })
        posted++
      } catch (e: any) {
        failed.push(`${r.name}: ${e?.message || 'failed'}`)
      }
    }
    setPosting(false)
    setConfirmOpen(false)
    if (failed.length) {
      // Keep the count so the failed lines can be posted again; drop the ones that went through.
      const counts = { ...session.counts }
      changes.forEach((r) => { if (!failed.some((f) => f.startsWith(`${r.name}:`))) delete counts[r.id] })
      save({ ...session, counts })
      setError(`Posted ${posted} adjustment(s). Failed: ${failed.join('; ')}`)
      loadProducts()
      return
    }
    save(null)
    toast.success(posted ? `Stock take posted: ${posted} adjustment(s)` : 'Stock take closed: no differences')
    loadProducts()
    if (posted) router.push('/erp/inventory/adjustments')
  }

  const actions = session ? (
    <>
      <Button variant="outlined" startIcon={<QrCodeScanner />} onClick={() => setScannerOpen(true)}>Scan barcode</Button>
      <Button variant="outlined" color="inherit" onClick={() => { if (window.confirm('Discard this count? Stock is not changed.')) save(null) }}>Discard</Button>
      <Button variant="contained" disabled={!counted.length || invalid.length > 0} onClick={() => setConfirmOpen(true)}>
        Review & post
      </Button>
    </>
  ) : (
    <Button variant="contained" startIcon={<Add />} disabled={loading || !products.length} onClick={() => { setNewName(`Count ${new Date().toLocaleDateString('en-IN')}`); setNewOpen(true) }}>
      Start stock take
    </Button>
  )

  return (
    <PageShell
      title="Stock Taking"
      subtitle="Count what is on the shelf. Differences are posted as stock adjustments."
      actions={actions}
    >
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}

      {!session ? (
        <Card className="erp-panel">
          <CardContent>
            <Typography variant="h6" sx={{ mb: 1 }}>No count in progress</Typography>
            <Typography variant="body2" color="text.secondary">
              {products.length
                ? `Start a stock take to count your ${products.length} product(s). The count is saved in this browser until you post or discard it.`
                : loading ? 'Loading products…' : 'Add products first; there is nothing to count yet.'}
            </Typography>
          </CardContent>
        </Card>
      ) : (
        <>
          <Grid container spacing={2} sx={{ mb: 2 }}>
            {[
              ['Count', session.name],
              ['Counted', `${counted.length} of ${rows.length}`],
              ['Differences', String(changes.length)],
              ['Started', new Date(session.startedAt).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })],
            ].map(([label, value]) => (
              <Grid item xs={6} md={3} key={label}>
                <Card className="erp-panel"><CardContent>
                  <Typography variant="body2" color="text.secondary">{label}</Typography>
                  <Typography variant="h6">{value}</Typography>
                </CardContent></Card>
              </Grid>
            ))}
          </Grid>

          <Card className="erp-panel" sx={{ mb: 2 }}>
            <CardContent sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
              <TextField
                size="small" placeholder="Search product or barcode" value={search}
                onChange={(e) => setSearch(e.target.value)} sx={{ minWidth: 280 }}
                InputProps={{ startAdornment: <InputAdornment position="start"><Search /></InputAdornment> }}
              />
              <FormControlLabel control={<Switch checked={onlyDiff} onChange={(e) => setOnlyDiff(e.target.checked)} />} label="Only differences" />
            </CardContent>
          </Card>

          <TableContainer component={Card} className="erp-panel">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Product</TableCell>
                  <TableCell>Barcode</TableCell>
                  <TableCell align="right">On hand (system)</TableCell>
                  <TableCell align="right" sx={{ width: 160 }}>Counted</TableCell>
                  <TableCell align="right">Difference</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {shown.map((r) => (
                  <TableRow key={r.id} hover>
                    <TableCell>{r.name}</TableCell>
                    <TableCell>{r.barcode || '—'}</TableCell>
                    <TableCell align="right">{r.system} {r.unit || ''}{r.reserved > 0 ? ` (${r.reserved} reserved)` : ''}</TableCell>
                    <TableCell align="right">
                      <TextField
                        size="small" type="number" value={r.raw} placeholder="—"
                        inputProps={{ min: 0, step: 'any', 'aria-label': `Counted ${r.name}`, style: { textAlign: 'right' } }}
                        error={!r.valid} helperText={!r.valid ? '0 or more' : undefined}
                        onChange={(e) => setCount(r.id, e.target.value)}
                      />
                    </TableCell>
                    <TableCell align="right">
                      {r.diff === null ? '—' : r.diff === 0
                        ? <Chip size="small" label="Matches" />
                        : <Chip size="small" color={r.diff > 0 ? 'success' : 'error'} label={`${r.diff > 0 ? '+' : ''}${r.diff} ${r.unit || ''}`} />}
                    </TableCell>
                  </TableRow>
                ))}
                {!shown.length && (
                  <TableRow><TableCell colSpan={5}><Typography variant="body2" color="text.secondary">No products match.</Typography></TableCell></TableRow>
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </>
      )}

      <Dialog open={newOpen} onClose={() => setNewOpen(false)} maxWidth="xs" fullWidth>
        <DialogTitle>Start stock take</DialogTitle>
        <DialogContent>
          <TextField autoFocus fullWidth label="Name" value={newName} onChange={(e) => setNewName(e.target.value)} sx={{ mt: 1 }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNewOpen(false)}>Cancel</Button>
          <Button variant="contained" disabled={!newName.trim()} onClick={() => {
            save({ name: newName.trim(), startedAt: new Date().toISOString(), counts: {} })
            setNewOpen(false)
          }}>Start</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={confirmOpen} onClose={() => !posting && setConfirmOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Post stock take</DialogTitle>
        <DialogContent>
          {changes.length ? (
            <>
              <Typography variant="body2" sx={{ mb: 1 }}>
                Stock will be set to the counted quantity for {changes.length} product(s):
              </Typography>
              {changes.map((r) => (
                <Typography key={r.id} variant="body2">
                  {r.name}: {r.system} → {r.counted} ({(r.diff as number) > 0 ? '+' : ''}{r.diff} {r.unit || ''})
                </Typography>
              ))}
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
                Products you did not count are left as they are.
              </Typography>
            </>
          ) : (
            <Typography variant="body2">Every counted product matches the system. Nothing will change.</Typography>
          )}
        </DialogContent>
        <DialogActions>
          <Button disabled={posting} onClick={() => setConfirmOpen(false)}>Back</Button>
          <Button variant="contained" disabled={posting} onClick={post}>{posting ? 'Posting…' : changes.length ? 'Post adjustments' : 'Close count'}</Button>
        </DialogActions>
      </Dialog>

      <BarcodeScanner open={scannerOpen} onClose={() => setScannerOpen(false)} onScan={handleScan} title="Scan product" />
    </PageShell>
  )
}
