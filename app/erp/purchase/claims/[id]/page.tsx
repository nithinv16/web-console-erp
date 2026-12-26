'use client'
/**
 * One supplier claim: lines and amounts, the supplier's reply, recoveries (credit note,
 * money, replacement goods, write-off) and their reversal, reopening, notes, evidence and
 * the full history. 20261228000000_supplier_claims.sql.
 */
import { useEffect, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid, InputAdornment,
  LinearProgress, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material'
import { toast } from 'react-hot-toast'
import PageShell from '@/components/erp/PageShell'
import ClaimEditor from '@/components/erp/ClaimEditor'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'
import {
  REASON_LABEL, SETTLEMENT_LABEL, STATUS_COLOR, STATUS_LABEL, addClaimNote, cancelClaim, daysOverdue, getClaim, newRequestId,
  openPurchaseBills, recordDecision, recordSettlement, reopenClaim, reverseSettlement, round2, submitClaim,
  type ClaimDetail, type ClaimSettlement, type SettlementKind,
} from '@/lib/repositories/claims'
import { todayIst, trackedProductIds } from '@/lib/repositories/batches'
import { localDate, printDocument, sellerBlock } from '@/lib/services/print-document'

const money = (n: number | null | undefined) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const fmt = (d: string | null) => (d ? new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
const fmtTime = (d: string) => new Date(d).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' })
const EVENT_LABEL: Record<string, string> = {
  created: 'Claim created', edited: 'Draft edited', submitted: 'Sent to supplier', decision: 'Supplier replied', settlement: 'Recovery recorded',
  reversal: 'Recovery reversed', reopened: 'Reopened', note: 'Note', evidence: 'Evidence added', cancelled: 'Withdrawn',
}

type Dlg = null | 'send' | 'decision' | 'settle' | 'reopen' | 'cancel' | 'note' | { reverse: ClaimSettlement }

export default function ClaimPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { user, sellerDetails } = useAuth()
  const sellerId = user?.id || ''
  const [c, setC] = useState<ClaimDetail | null>(null)
  const [suppliers, setSuppliers] = useState<{ id: string; name: string }[]>([])
  const [warehouses, setWarehouses] = useState<{ id: string; name: string; is_default: boolean }[]>([])
  const [bills, setBills] = useState<{ id: string; invoice_number: string; balance_amount: number }[]>([])
  const [tracked, setTracked] = useState<Set<string>>(new Set())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [dlg, setDlg] = useState<Dlg>(null)
  const [f, setF] = useState<Record<string, string>>({})
  const [decision, setDecision] = useState<Record<string, { approved: string; disputed: string; rejected: string }>>({})
  const [editOpen, setEditOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const settleKey = useRef(newRequestId('claim_settlement'))

  const load = async () => {
    if (!sellerId || !id) return
    setLoading(true)
    try {
      const row = await getClaim(sellerId, id)
      if (!row) throw new Error('Claim not found')
      setC(row)
      const supabase = createClient() as any
      const [s, w, b, t] = await Promise.all([
        supabase.from('suppliers').select('id, name').eq('seller_id', sellerId).order('name'),
        supabase.from('warehouses').select('id, name, is_default').eq('seller_id', sellerId).eq('is_active', true).order('name'),
        openPurchaseBills(sellerId, row.supplier_id),
        trackedProductIds(sellerId, row.lines.map((l) => l.product_id || '')),
      ])
      setSuppliers(s.data || [])
      setWarehouses(w.data || [])
      setBills(b)
      setTracked(t)
      setError(null)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [sellerId, id]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k: string, v: string) => setF((p) => ({ ...p, [k]: v }))
  const open = (d: Dlg) => {
    if (!c) return
    settleKey.current = newRequestId('claim_settlement')
    const firstOpenLine = c.lines.find((l) => l.product_id && l.quantity && l.replaced_quantity < l.quantity)
    setF(d === 'settle' ? {
      kind: c.preferred_settlement || 'credit', amount: String(c.to_recover || ''), settled_on: localDate(), bill: '', method: 'bank_transfer',
      line: firstOpenLine?.id || '', received: '', accepted: '', warehouse: warehouses.find((w) => w.is_default)?.id || warehouses[0]?.id || '',
    } : d === 'send' ? { reference: c.supplier_reference || '' } : d === 'note' ? { kind: 'note' } : {})
    if (d === 'decision') {
      setDecision(Object.fromEntries(c.lines.map((l) => [l.id, {
        approved: String(l.approved_amount || ''), disputed: String(l.disputed_amount || ''), rejected: String(l.rejected_amount || ''),
      }])))
    }
    setDlg(d)
  }

  const run = async (fn: () => Promise<any>, msg: string) => {
    setBusy(true)
    try {
      await fn()
      toast.success(msg)
      setDlg(null)
      await load()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }

  if (!c) {
    return (
      <PageShell title="Supplier claim" backPath="/erp/purchase/claims">
        {loading ? <LinearProgress /> : <Alert severity="error">{error || 'Claim not found'}</Alert>}
      </PageShell>
    )
  }

  const undecided = c.undecided
  const late = daysOverdue(c, todayIst())
  const live = !['draft', 'cancelled'].includes(c.status)
  const settleLine = c.lines.find((l) => l.id === f.line)
  const unitRate = settleLine && settleLine.quantity ? settleLine.requested_amount / settleLine.quantity : 0

  const submitSettlement = () => {
    const kind = f.kind as SettlementKind
    if (kind === 'replacement') {
      if (!settleLine) return toast.error('Choose the line the goods replace')
      if (!(Number(f.received) > 0)) return toast.error('Enter the units that arrived')
      if (!(Number(f.accepted) >= 0) || Number(f.accepted) > Number(f.received)) return toast.error('Units that passed inspection must be between 0 and the units that arrived')
      if (tracked.has(settleLine.product_id || '') && !f.batch?.trim()) return toast.error('This product tracks batches: enter the batch number')
    } else if (!(Number(f.amount) > 0)) {
      return toast.error('Enter the amount')
    }
    return run(() => recordSettlement(sellerId, c.id, kind, kind === 'replacement' ? null : Number(f.amount), {
      line_id: kind === 'replacement' ? f.line : null, settled_on: f.settled_on || null,
      method: kind === 'cash' ? f.method : null, reference: f.reference?.trim() || null, note: f.note?.trim() || null,
      purchase_invoice_id: kind === 'credit' && f.bill ? f.bill : null,
      received_quantity: kind === 'replacement' ? Number(f.received) : null, accepted_quantity: kind === 'replacement' ? Number(f.accepted) : null,
      warehouse_id: kind === 'replacement' ? f.warehouse || null : null, batch_number: kind === 'replacement' ? f.batch?.trim() || null : null,
      expiry_date: kind === 'replacement' ? f.expiry || null : null,
    }, settleKey.current), kind === 'replacement' ? `${f.accepted} units added to stock` : `${money(Number(f.amount))} recorded`)
  }

  const submitDecision = () => {
    const lines = c.lines.map((l) => {
      const d = decision[l.id] || { approved: '', disputed: '', rejected: '' }
      return { line_id: l.id, approved: round2(Number(d.approved) || 0), disputed: round2(Number(d.disputed) || 0), rejected: round2(Number(d.rejected) || 0) }
    })
    const bad = lines.find((x, i) => x.approved + x.disputed + x.rejected > c.lines[i].requested_amount + 0.004)
    if (bad) return toast.error('On a line, approved + disputed + rejected is more than was claimed')
    return run(() => recordDecision(sellerId, c.id, lines, f.reference?.trim() || null, f.note?.trim() || null), 'Supplier reply recorded')
  }

  const print = () => {
    const ok = printDocument({
      title: 'Supplier claim',
      number: c.claim_number,
      date: c.claim_date,
      extraDates: [['Reply needed by', c.deadline], ['Your reference', c.supplier_reference]],
      seller: sellerBlock(sellerDetails),
      partyLabel: 'Supplier',
      party: c.supplier ? { name: c.supplier.name, phone: c.supplier.phone, gstin: c.supplier.gst_number } : null,
      lines: c.lines.map((l) => ({
        description: l.description, quantity: l.quantity ?? 1, unit_price: l.quantity ? round2(l.requested_amount / l.quantity) : l.requested_amount,
        total_amount: l.requested_amount,
      })),
      totals: { total: c.requested_amount },
      notes: [`Claim for: ${REASON_LABEL[c.reason]}`, c.approved_amount ? `Approved ${money(c.approved_amount)}, recovered ${money(c.recovered_amount)}, still due ${money(c.to_recover)}` : null,
        c.evidence ? `Evidence: ${c.evidence}` : null, c.notes].filter(Boolean).join('\n'),
    })
    if (!ok) toast.error('Allow pop-ups to print')
  }

  return (
    <PageShell
      title={`Claim ${c.claim_number}`}
      subtitle={`${c.supplier?.name || ''} · ${REASON_LABEL[c.reason]}`}
      backPath="/erp/purchase/claims"
      actions={<>
        <Button variant="outlined" onClick={print}>Print / PDF</Button>
        {c.status === 'draft' && <Button variant="outlined" onClick={() => setEditOpen(true)}>Edit</Button>}
        {c.status === 'draft' && <Button variant="contained" onClick={() => open('send')}>Send to supplier</Button>}
        {live && (undecided > 0 || c.disputed_amount > 0 || c.approved_amount > 0) && <Button variant="outlined" onClick={() => open('decision')}>Record reply</Button>}
        {live && c.to_recover > 0 && <Button variant="contained" onClick={() => open('settle')}>Record recovery</Button>}
      </>}
    >
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', mb: 2 }}>
        <Chip color={STATUS_COLOR[c.status]} label={STATUS_LABEL[c.status]} />
        {late && <Chip color="error" label={`Reply ${late} days late`} />}
        {c.preferred_settlement && <Chip variant="outlined" label={`Settle by ${c.preferred_settlement === 'credit' ? 'credit note' : c.preferred_settlement === 'cash' ? 'money' : 'replacement'}`} />}
        {c.assigned_to && <Chip variant="outlined" label={`Handled by ${c.assigned_to}`} />}
        {c.supplier_reference && <Chip variant="outlined" label={`Supplier ref ${c.supplier_reference}`} />}
        <Typography variant="body2" color="text.secondary">Claimed {fmt(c.claim_date)}{c.deadline ? ` · reply by ${fmt(c.deadline)}` : ''}</Typography>
      </Box>

      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[['Claimed', c.requested_amount], ['Awaiting reply', undecided], ['Approved', c.approved_amount], ['Disputed', c.disputed_amount],
          ['Rejected', c.rejected_amount], ['Recovered', c.recovered_amount], ['Written off', c.written_off_amount], ['Still to recover', c.to_recover]].map(([k, v]) => (
          <Grid item xs={6} sm={3} md={1.5 as any} key={String(k)}>
            <Card variant="outlined"><CardContent sx={{ p: '12px !important' }}>
              <Typography variant="caption" color="text.secondary">{k}</Typography>
              <Typography variant="h6">{money(Number(v))}</Typography>
            </CardContent></Card>
          </Grid>
        ))}
      </Grid>

      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Typography variant="h6" sx={{ mb: 1 }}>Lines</Typography>
          <Table size="small">
            <TableHead><TableRow>
              <TableCell>What</TableCell><TableCell align="right">Units</TableCell><TableCell align="right">Claimed</TableCell><TableCell align="right">Approved</TableCell>
              <TableCell align="right">Disputed</TableCell><TableCell align="right">Rejected</TableCell><TableCell align="right">Recovered</TableCell><TableCell align="right">Written off</TableCell>
            </TableRow></TableHead>
            <TableBody>
              {c.lines.map((l) => (
                <TableRow key={l.id}>
                  <TableCell>{l.description}</TableCell>
                  <TableCell align="right">{l.quantity ?? '—'}{l.quantity && l.replaced_quantity ? <Typography variant="caption" display="block" color="text.secondary">{l.replaced_quantity} replaced</Typography> : null}</TableCell>
                  <TableCell align="right">{money(l.requested_amount)}</TableCell>
                  <TableCell align="right">{l.approved_amount ? money(l.approved_amount) : '—'}</TableCell>
                  <TableCell align="right">{l.disputed_amount ? money(l.disputed_amount) : '—'}</TableCell>
                  <TableCell align="right">{l.rejected_amount ? money(l.rejected_amount) : '—'}</TableCell>
                  <TableCell align="right">{l.recovered_amount ? money(l.recovered_amount) : '—'}</TableCell>
                  <TableCell align="right">{l.written_off_amount ? money(l.written_off_amount) : '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Typography variant="h6" sx={{ mb: 1 }}>Recoveries</Typography>
          {c.settlements.length === 0 ? <Typography variant="body2" color="text.secondary">Nothing recovered yet. An approval is not money until you record the credit note, payment or goods.</Typography> : (
            <Table size="small">
              <TableHead><TableRow><TableCell>Date</TableCell><TableCell>How</TableCell><TableCell>Details</TableCell><TableCell align="right">Amount</TableCell><TableCell>Status</TableCell><TableCell /></TableRow></TableHead>
              <TableBody>
                {c.settlements.map((s) => (
                  <TableRow key={s.id} sx={{ opacity: s.status === 'reversed' ? 0.6 : 1 }}>
                    <TableCell>{fmt(s.settled_on)}</TableCell>
                    <TableCell>{SETTLEMENT_LABEL[s.kind]}</TableCell>
                    <TableCell>
                      {[s.reference && `Ref ${s.reference}`, s.purchase_invoice_number && `applied to bill ${s.purchase_invoice_number}`,
                        s.kind === 'credit' && !s.purchase_invoice_id && 'held as credit on account', s.method,
                        s.kind === 'replacement' && `${s.quantity} accepted of ${s.received_quantity}${s.lot_number ? ` · batch ${s.lot_number}` : ''}`, s.note]
                        .filter(Boolean).join(' · ')}
                      {s.status === 'reversed' && <Typography variant="caption" display="block" color="error">Reversed {fmt(s.reversed_at)}: {s.reversal_reason}</Typography>}
                    </TableCell>
                    <TableCell align="right">{money(s.amount)}</TableCell>
                    <TableCell><Chip size="small" label={s.status === 'active' ? 'Recorded' : 'Reversed'} color={s.status === 'active' ? 'success' : 'default'} /></TableCell>
                    <TableCell align="right">{s.status === 'active' && <Button size="small" color="error" onClick={() => { setF({ reason: '' }); setDlg({ reverse: s }) }}>Reverse</Button>}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Grid container spacing={2}>
        <Grid item xs={12} md={7}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <Typography variant="h6" sx={{ flex: 1 }}>History</Typography>
                <Button size="small" onClick={() => open('note')}>Add note or evidence</Button>
              </Box>
              {c.events.map((e) => (
                <Box key={e.id} sx={{ py: 0.75, borderBottom: 1, borderColor: 'divider' }}>
                  <Typography variant="body2"><b>{EVENT_LABEL[e.kind] || e.kind}</b>{e.amount != null ? ` · ${money(e.amount)}` : ''}
                    {e.kind === 'settlement' && e.details?.kind ? ` · ${SETTLEMENT_LABEL[e.details.kind as SettlementKind]}` : ''}</Typography>
                  {e.note && <Typography variant="body2" color="text.secondary">{e.note}</Typography>}
                  {e.kind === 'decision' && Array.isArray(e.details?.lines) && e.details.lines.map((x: any) => (
                    <Typography key={x.line_id} variant="caption" display="block" color="text.secondary">
                      {x.description}: approved {money(x.after.approved)}, disputed {money(x.after.disputed)}, rejected {money(x.after.rejected)}
                      {(x.before.approved || x.before.disputed || x.before.rejected) ? ` (was ${money(x.before.approved)} / ${money(x.before.disputed)} / ${money(x.before.rejected)})` : ''}
                    </Typography>
                  ))}
                  <Typography variant="caption" color="text.secondary">{fmtTime(e.created_at)}</Typography>
                </Box>
              ))}
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={5}>
          <Card>
            <CardContent>
              <Typography variant="h6" sx={{ mb: 1 }}>Evidence and notes</Typography>
              <Typography variant="body2" sx={{ whiteSpace: 'pre-wrap', mb: 1 }}>{c.evidence || 'No evidence recorded.'}</Typography>
              {c.notes && <Typography variant="body2" color="text.secondary" sx={{ whiteSpace: 'pre-wrap' }}>{c.notes}</Typography>}
              <Box sx={{ display: 'flex', gap: 1, mt: 2, flexWrap: 'wrap' }}>
                {c.rejected_amount > 0 && c.status !== 'cancelled' && <Button size="small" variant="outlined" onClick={() => open('reopen')}>Reopen with new evidence</Button>}
                {c.status !== 'cancelled' && !c.settlements.some((s) => s.status === 'active') && (
                  <Button size="small" color="error" onClick={() => { setF({ reason: '' }); setDlg('cancel') }}>{c.status === 'draft' ? 'Discard draft' : 'Withdraw claim'}</Button>
                )}
              </Box>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Dialog open={!!dlg} onClose={() => !busy && setDlg(null)} maxWidth={dlg === 'decision' || dlg === 'settle' ? 'md' : 'xs'} fullWidth>
        {dlg === 'send' && (<>
          <DialogTitle>Send {c.claim_number} to {c.supplier?.name}</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Print or share the claim with the supplier, then record it as sent. The amounts are checked again against what can be claimed.</Typography>
            <TextField fullWidth label="Supplier's reference (optional)" value={f.reference || ''} onChange={(e) => set('reference', e.target.value)} />
          </DialogContent>
          <DialogActions><Button onClick={() => setDlg(null)}>Cancel</Button>
            <Button variant="contained" disabled={busy} onClick={() => run(() => submitClaim(sellerId, c.id, f.reference?.trim() || null, null), 'Claim sent')}>Mark as sent</Button></DialogActions>
        </>)}

        {dlg === 'decision' && (<>
          <DialogTitle>Supplier&apos;s reply</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Enter what the supplier accepted, disputes and refuses. Anything left blank stays &quot;awaiting reply&quot;. Approval is not money: record the recovery afterwards.</Typography>
            <Table size="small">
              <TableHead><TableRow><TableCell>Line</TableCell><TableCell align="right">Claimed</TableCell><TableCell>Approved</TableCell><TableCell>Disputed</TableCell><TableCell>Rejected</TableCell></TableRow></TableHead>
              <TableBody>
                {c.lines.map((l) => {
                  const d = decision[l.id] || { approved: '', disputed: '', rejected: '' }
                  const setD = (k: 'approved' | 'disputed' | 'rejected', v: string) => setDecision((p) => ({ ...p, [l.id]: { ...d, [k]: v } }))
                  return (
                    <TableRow key={l.id}>
                      <TableCell>{l.description}</TableCell>
                      <TableCell align="right">{money(l.requested_amount)}</TableCell>
                      {(['approved', 'disputed', 'rejected'] as const).map((k) => (
                        <TableCell key={k}>
                          <TextField size="small" type="number" value={d[k]} onChange={(e) => setD(k, e.target.value)} sx={{ width: 120 }}
                            InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
                        </TableCell>
                      ))}
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
            <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
              <Button size="small" onClick={() => setDecision(Object.fromEntries(c.lines.map((l) => [l.id, { approved: String(l.requested_amount), disputed: '', rejected: '' }])))}>Approve everything</Button>
              <Button size="small" color="error" onClick={() => setDecision(Object.fromEntries(c.lines.map((l) => [l.id, { approved: String(l.recovered_amount + l.written_off_amount || ''), disputed: '', rejected: String(round2(l.requested_amount - l.recovered_amount - l.written_off_amount)) }])))}>Reject everything</Button>
            </Box>
            <Box sx={{ display: 'flex', gap: 2, mt: 2 }}>
              <TextField label="Supplier's reference" value={f.reference || ''} onChange={(e) => set('reference', e.target.value)} sx={{ flex: 1 }} />
              <TextField label="Note" value={f.note || ''} onChange={(e) => set('note', e.target.value)} sx={{ flex: 2 }} placeholder="e.g. Agreed on call with area manager" />
            </Box>
          </DialogContent>
          <DialogActions><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="contained" disabled={busy} onClick={submitDecision}>Save reply</Button></DialogActions>
        </>)}

        {dlg === 'settle' && (<>
          <DialogTitle>Record recovery · {money(c.to_recover)} approved and still to recover</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
            <TextField select label="How" value={f.kind} onChange={(e) => set('kind', e.target.value)}>
              <MenuItem value="credit">Supplier credit note (reduces what you owe them)</MenuItem>
              <MenuItem value="cash">Money received</MenuItem>
              <MenuItem value="replacement" disabled={!c.lines.some((l) => l.product_id && l.quantity)}>Replacement goods</MenuItem>
              <MenuItem value="write_off">Write off (you will not get it)</MenuItem>
            </TextField>
            {f.kind === 'replacement' ? (<>
              <TextField select label="Replaces" value={f.line} onChange={(e) => set('line', e.target.value)}>
                {c.lines.filter((l) => l.product_id && l.quantity).map((l) => (
                  <MenuItem key={l.id} value={l.id} disabled={l.replaced_quantity >= (l.quantity || 0)}>{l.description} · {round2((l.quantity || 0) - l.replaced_quantity)} units still owed</MenuItem>
                ))}
              </TextField>
              <Box sx={{ display: 'flex', gap: 1.5 }}>
                <TextField type="number" label="Units that arrived" value={f.received} onChange={(e) => set('received', e.target.value)} fullWidth />
                <TextField type="number" label="Passed inspection" value={f.accepted} onChange={(e) => set('accepted', e.target.value)} fullWidth
                  helperText={unitRate ? `Recovers ${money(round2((Number(f.accepted) || 0) * unitRate))}` : undefined} />
              </Box>
              <Typography variant="caption" color="text.secondary">Only units that pass inspection go into stock. Return the rest to the supplier; the claim stays open for them.</Typography>
              <Box sx={{ display: 'flex', gap: 1.5 }}>
                {warehouses.length > 1 && (
                  <TextField select label="Into" value={f.warehouse} onChange={(e) => set('warehouse', e.target.value)} fullWidth>
                    {warehouses.map((w) => <MenuItem key={w.id} value={w.id}>{w.name}</MenuItem>)}
                  </TextField>
                )}
                {settleLine && tracked.has(settleLine.product_id || '') && (<>
                  <TextField label="Batch number" required value={f.batch || ''} onChange={(e) => set('batch', e.target.value)} fullWidth />
                  <TextField type="date" label="Expiry" InputLabelProps={{ shrink: true }} value={f.expiry || ''} onChange={(e) => set('expiry', e.target.value)} fullWidth />
                </>)}
              </Box>
            </>) : (
              <TextField type="number" label="Amount" value={f.amount} onChange={(e) => set('amount', e.target.value)}
                InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} helperText={`Up to ${money(c.to_recover)}`} />
            )}
            {f.kind === 'credit' && (
              <TextField select label="Apply to purchase bill" value={f.bill} onChange={(e) => set('bill', e.target.value)}
                helperText={bills.length === 0 ? 'No open purchase bill from this supplier: the credit is held on account.' : 'Applying it lowers what you owe on that bill.'}>
                <MenuItem value="">Keep as credit on account</MenuItem>
                {bills.map((b) => <MenuItem key={b.id} value={b.id}>{b.invoice_number} · owes {money(b.balance_amount)}</MenuItem>)}
              </TextField>
            )}
            {f.kind === 'cash' && (
              <TextField select label="Received by" value={f.method} onChange={(e) => set('method', e.target.value)}>
                {[['bank_transfer', 'Bank transfer'], ['upi', 'UPI'], ['cheque', 'Cheque'], ['cash', 'Cash']].map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
              </TextField>
            )}
            <Box sx={{ display: 'flex', gap: 1.5 }}>
              <TextField type="date" label="Date" InputLabelProps={{ shrink: true }} value={f.settled_on} onChange={(e) => set('settled_on', e.target.value)} fullWidth />
              {f.kind !== 'write_off' && <TextField label={f.kind === 'credit' ? 'Credit note number' : f.kind === 'cash' ? 'UTR / cheque no.' : 'Delivery note'} value={f.reference || ''} onChange={(e) => set('reference', e.target.value)} fullWidth />}
            </Box>
            <TextField label={f.kind === 'write_off' ? 'Why it is written off' : 'Note (optional)'} value={f.note || ''} onChange={(e) => set('note', e.target.value)} />
          </DialogContent>
          <DialogActions><Button onClick={() => setDlg(null)}>Cancel</Button><Button variant="contained" disabled={busy} onClick={submitSettlement}>{busy ? 'Saving…' : 'Record'}</Button></DialogActions>
        </>)}

        {dlg && typeof dlg === 'object' && 'reverse' in dlg && (<>
          <DialogTitle>Reverse {SETTLEMENT_LABEL[dlg.reverse.kind].toLowerCase()} of {money(dlg.reverse.amount)}</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
              {dlg.reverse.payment_id ? 'The credit is taken off the purchase bill, so that bill owes the amount again. ' : ''}
              {dlg.reverse.kind === 'replacement' ? `The ${dlg.reverse.quantity} replacement units leave stock again. ` : ''}
              The amount becomes due on the claim again. The record stays in the history.
            </Typography>
            <TextField fullWidth label="Reason" value={f.reason || ''} onChange={(e) => set('reason', e.target.value)} />
          </DialogContent>
          <DialogActions><Button onClick={() => setDlg(null)}>Cancel</Button>
            <Button color="error" variant="contained" disabled={busy} onClick={() => run(() => reverseSettlement(sellerId, dlg.reverse.id, f.reason || ''), 'Reversed')}>Reverse</Button></DialogActions>
        </>)}

        {dlg === 'reopen' && (<>
          <DialogTitle>Reopen the rejected {money(c.rejected_amount)}</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>The rejected amount goes back to &quot;awaiting reply&quot;. The supplier&apos;s earlier answer stays in the history.</Typography>
            <TextField fullWidth multiline minRows={2} label="New evidence or reason" value={f.evidence || ''} onChange={(e) => set('evidence', e.target.value)} />
          </DialogContent>
          <DialogActions><Button onClick={() => setDlg(null)}>Cancel</Button>
            <Button variant="contained" disabled={busy} onClick={() => run(() => reopenClaim(sellerId, c.id, f.evidence || ''), 'Claim reopened')}>Reopen</Button></DialogActions>
        </>)}

        {dlg === 'cancel' && (<>
          <DialogTitle>{c.status === 'draft' ? 'Discard this draft?' : 'Withdraw this claim?'}</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>What it claimed becomes claimable again.</Typography>
            {c.status !== 'draft' && <TextField fullWidth label="Reason" value={f.reason || ''} onChange={(e) => set('reason', e.target.value)} />}
          </DialogContent>
          <DialogActions><Button onClick={() => setDlg(null)}>Keep it</Button>
            <Button color="error" variant="contained" disabled={busy} onClick={() => run(() => cancelClaim(sellerId, c.id, f.reason || null), c.status === 'draft' ? 'Draft discarded' : 'Claim withdrawn').then(() => c.status === 'draft' && router.push('/erp/purchase/claims'))}>
              {c.status === 'draft' ? 'Discard' : 'Withdraw'}</Button></DialogActions>
        </>)}

        {dlg === 'note' && (<>
          <DialogTitle>Add to the claim</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
            <TextField select label="Type" value={f.kind} onChange={(e) => set('kind', e.target.value)}>
              <MenuItem value="note">Note (call, follow-up)</MenuItem>
              <MenuItem value="evidence">Evidence (document number, photo link)</MenuItem>
            </TextField>
            <TextField multiline minRows={3} label="Text" value={f.text || ''} onChange={(e) => set('text', e.target.value)} />
          </DialogContent>
          <DialogActions><Button onClick={() => setDlg(null)}>Cancel</Button>
            <Button variant="contained" disabled={busy || !f.text?.trim()} onClick={() => run(() => addClaimNote(sellerId, c.id, f.kind as 'note' | 'evidence', f.text.trim()), 'Added')}>Add</Button></DialogActions>
        </>)}
      </Dialog>

      <ClaimEditor open={editOpen} sellerId={sellerId} suppliers={suppliers} claim={c} onClose={() => setEditOpen(false)}
        onSaved={() => { setEditOpen(false); load() }} />
    </PageShell>
  )
}
