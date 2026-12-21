'use client'
/**
 * One RFQ: the items, each supplier's quoted prices side by side, and award -> draft PO.
 */
import { useEffect, useMemo, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  Grid, LinearProgress, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material'
import { toast } from 'react-hot-toast'
import PageShell from '@/components/erp/PageShell'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'
import { awardRfq, getRfq, saveRfqQuote, setRfqStatus } from '@/lib/repositories/erp-modules'

const STATUS_COLOR: Record<string, any> = { draft: 'default', sent: 'info', closed: 'warning', awarded: 'success', cancelled: 'error' }
const money = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`

export default function RfqDetailPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { user } = useAuth()
  const sellerId = user?.id || ''
  const [rfq, setRfq] = useState<any>(null)
  const [suppliers, setSuppliers] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [quoteOpen, setQuoteOpen] = useState(false)
  const [quoteSupplier, setQuoteSupplier] = useState<string | null>(null)
  const [prices, setPrices] = useState<Record<string, string>>({})
  const [deliveryDays, setDeliveryDays] = useState('')
  const [quoteNotes, setQuoteNotes] = useState('')

  const load = async () => {
    if (!sellerId) return
    setLoading(true)
    try {
      const r = await getRfq(sellerId, id)
      if (!r) throw new Error('RFQ not found')
      setRfq(r)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => {
    if (!sellerId) return
    load()
    ;(createClient() as any).from('suppliers').select('id, name').eq('seller_id', sellerId).eq('status', 'active').order('name')
      .then(({ data }: any) => setSuppliers(data || []))
  }, [sellerId, id]) // eslint-disable-line react-hooks/exhaustive-deps

  const items: any[] = useMemo(() => rfq?.items || [], [rfq])
  const quotes: any[] = useMemo(() => rfq?.quotes || [], [rfq])
  const open = rfq && ['draft', 'sent'].includes(rfq.status)
  const quoteTotal = useMemo(
    () => items.reduce((s, it) => s + (Number(prices[it.id]) || 0) * Number(it.quantity), 0),
    [items, prices]
  )
  const cheapest = useMemo(() => {
    const valid = quotes.filter((q) => Number(q.total_amount) > 0)
    return valid.length ? valid.reduce((a, b) => (Number(a.total_amount) <= Number(b.total_amount) ? a : b)).id : null
  }, [quotes])

  const openQuote = (q?: any) => {
    setQuoteSupplier(q?.supplier_id ?? null)
    setPrices(Object.fromEntries(items.map((it) => [it.id, q?.line_prices?.[it.id] != null ? String(q.line_prices[it.id]) : ''])))
    setDeliveryDays(q?.delivery_days != null ? String(q.delivery_days) : '')
    setQuoteNotes(q?.notes || '')
    setQuoteOpen(true)
  }

  const saveQuote = async () => {
    if (!quoteSupplier) return toast.error('Choose the supplier')
    if (items.some((it) => prices[it.id] === '' || Number(prices[it.id]) < 0)) return toast.error('Enter a rate for every item')
    setBusy(true)
    try {
      await saveRfqQuote({
        rfqId: rfq.id,
        supplierId: quoteSupplier,
        linePrices: Object.fromEntries(items.map((it) => [it.id, Number(prices[it.id])])),
        totalAmount: Math.round(quoteTotal * 100) / 100,
        deliveryDays: deliveryDays === '' ? null : Number(deliveryDays),
        notes: quoteNotes,
      })
      if (rfq.status === 'draft') await setRfqStatus(sellerId, rfq.id, 'sent')
      setQuoteOpen(false)
      toast.success('Quote saved')
      await load()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }

  const award = async (q: any) => {
    if (!confirm(`Award to ${q.supplier?.name}? A draft purchase order will be created at their rates.`)) return
    setBusy(true)
    try {
      const poId = await awardRfq(sellerId, rfq, q)
      toast.success('Purchase order created')
      router.push(`/erp/purchase/orders/${poId}`)
    } catch (e: any) {
      toast.error(e.message)
      setBusy(false)
    }
  }

  const setStatus = async (status: 'closed' | 'cancelled') => {
    try {
      await setRfqStatus(sellerId, rfq.id, status)
      await load()
    } catch (e: any) {
      toast.error(e.message)
    }
  }

  return (
    <PageShell
      title={rfq ? `${rfq.rfq_number} · ${rfq.title}` : 'RFQ'}
      backPath="/erp/purchase/rfq"
      actions={open && (
        <>
          <Button variant="outlined" color="error" onClick={() => setStatus('cancelled')}>Cancel RFQ</Button>
          <Button variant="contained" onClick={() => openQuote()} disabled={suppliers.length === 0}>Record a quote</Button>
        </>
      )}
    >
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      {rfq && (
        <>
          <Box sx={{ mb: 2, display: 'flex', gap: 1, alignItems: 'center' }}>
            <Chip label={rfq.status} color={STATUS_COLOR[rfq.status]} sx={{ textTransform: 'capitalize' }} />
            {rfq.required_by && <Typography variant="body2">Needed by {new Date(rfq.required_by).toLocaleDateString('en-IN')}</Typography>}
            {rfq.purchase_order_id && <Button size="small" onClick={() => router.push(`/erp/purchase/orders/${rfq.purchase_order_id}`)}>Open purchase order</Button>}
          </Box>
          {suppliers.length === 0 && <Alert severity="info" sx={{ mb: 2 }}>Add suppliers under ERP → Purchase → Suppliers to record their quotes.</Alert>}
          <Card sx={{ mb: 2 }}>
            <CardContent>
              <Typography variant="h6" gutterBottom>Comparison</Typography>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Item</TableCell>
                    <TableCell align="right">Qty</TableCell>
                    {quotes.map((q) => (
                      <TableCell key={q.id} align="right">
                        {q.supplier?.name}
                        {q.id === cheapest && <Chip size="small" color="success" label="Lowest" sx={{ ml: 1 }} />}
                      </TableCell>
                    ))}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {items.map((it) => (
                    <TableRow key={it.id}>
                      <TableCell>{it.description}</TableCell>
                      <TableCell align="right">{Number(it.quantity)} {it.unit || ''}</TableCell>
                      {quotes.map((q) => (
                        <TableCell key={q.id} align="right">{q.line_prices?.[it.id] != null ? money(q.line_prices[it.id]) : '—'}</TableCell>
                      ))}
                    </TableRow>
                  ))}
                  {quotes.length > 0 && (
                    <>
                      <TableRow>
                        <TableCell colSpan={2}><b>Total (before GST)</b></TableCell>
                        {quotes.map((q) => <TableCell key={q.id} align="right"><b>{money(q.total_amount)}</b></TableCell>)}
                      </TableRow>
                      <TableRow>
                        <TableCell colSpan={2}>Delivery</TableCell>
                        {quotes.map((q) => <TableCell key={q.id} align="right">{q.delivery_days != null ? `${q.delivery_days} days` : '—'}</TableCell>)}
                      </TableRow>
                      {open && (
                        <TableRow>
                          <TableCell colSpan={2} />
                          {quotes.map((q) => (
                            <TableCell key={q.id} align="right">
                              <Button size="small" onClick={() => openQuote(q)}>Edit</Button>
                              <Button size="small" variant="contained" disabled={busy} onClick={() => award(q)}>Award</Button>
                            </TableCell>
                          ))}
                        </TableRow>
                      )}
                      {!open && (
                        <TableRow>
                          <TableCell colSpan={2} />
                          {quotes.map((q) => <TableCell key={q.id} align="right"><Chip size="small" label={q.status} /></TableCell>)}
                        </TableRow>
                      )}
                    </>
                  )}
                </TableBody>
              </Table>
              {quotes.length === 0 && <Typography sx={{ mt: 2 }} color="text.secondary">No quotes recorded yet.</Typography>}
            </CardContent>
          </Card>
          {rfq.notes && <Alert severity="info">{rfq.notes}</Alert>}
        </>
      )}

      <Dialog open={quoteOpen} onClose={() => !busy && setQuoteOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Supplier quote</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            <Grid item xs={12} sm={8}>
              <Autocomplete options={suppliers} getOptionLabel={(s: any) => s.name}
                value={suppliers.find((s) => s.id === quoteSupplier) || null}
                onChange={(_, s: any) => setQuoteSupplier(s?.id ?? null)}
                renderInput={(p) => <TextField {...p} label="Supplier" required />} />
            </Grid>
            <Grid item xs={12} sm={4}>
              <TextField label="Delivery (days)" type="number" fullWidth value={deliveryDays} onChange={(e) => setDeliveryDays(e.target.value)} />
            </Grid>
          </Grid>
          <Table size="small" sx={{ mt: 2 }}>
            <TableHead><TableRow><TableCell>Item</TableCell><TableCell align="right">Qty</TableCell><TableCell sx={{ width: 140 }}>Rate (excl. GST)</TableCell></TableRow></TableHead>
            <TableBody>
              {items.map((it) => (
                <TableRow key={it.id}>
                  <TableCell>{it.description}</TableCell>
                  <TableCell align="right">{Number(it.quantity)}</TableCell>
                  <TableCell><TextField size="small" type="number" value={prices[it.id] ?? ''} inputProps={{ min: 0, step: 'any' }}
                    onChange={(e) => setPrices({ ...prices, [it.id]: e.target.value })} /></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Typography sx={{ mt: 1, textAlign: 'right' }}><b>Total: {money(quoteTotal)}</b></Typography>
          <TextField label="Notes" fullWidth multiline minRows={2} sx={{ mt: 2 }} value={quoteNotes} onChange={(e) => setQuoteNotes(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setQuoteOpen(false)} disabled={busy}>Cancel</Button>
          <Button variant="contained" onClick={saveQuote} disabled={busy}>{busy ? 'Saving…' : 'Save quote'}</Button>
        </DialogActions>
      </Dialog>
    </PageShell>
  )
}
