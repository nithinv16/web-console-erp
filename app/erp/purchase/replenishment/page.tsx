'use client'
/**
 * Purchase → Replenishment (F06): what to buy or transfer, why, and what it became.
 * 20270102000000_replenishment.sql; data access in lib/repositories/replenishment.ts.
 *
 * Suggestions are never orders: approving recomputes and records the decision; ordering
 * makes draft purchase orders (one per supplier and warehouse) or transfers from usable
 * stock. Purchase orders and transfers stay the record of what was ordered and received.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Alert, Box, Button, Card, CardContent, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton,
  InputAdornment, LinearProgress, MenuItem, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs,
  TextField, Tooltip, Typography,
} from '@mui/material'
import { Edit, Search, Snooze, DoNotDisturb } from '@mui/icons-material'
import { toast } from 'react-hot-toast'
import PageShell from '@/components/erp/PageShell'
import ReplenishmentPlanDialog from '@/components/erp/ReplenishmentPlanDialog'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'
import { createRfq } from '@/lib/repositories/erp-modules'
import { todayIst } from '@/lib/repositories/batches'
import {
  DEMAND_LABEL, OrderProgress, Plan, Proposal, STATUS_LABEL, approveProposals, describeApproval, dismissProposal, editProposal,
  linkRfq, listPlans, listProposals, orderProgress, orderProposals, runReplenishment, savePlan, snoozeProposal,
} from '@/lib/repositories/replenishment'

type TabKey = 'review' | 'approved' | 'snoozed' | 'ordered' | 'closed' | 'plans'
const TABS: [TabKey, string][] = [
  ['review', 'Needs purchase'], ['approved', 'Approved, to order'], ['snoozed', 'Snoozed'], ['ordered', 'Ordered'],
  ['closed', 'Closed'], ['plans', 'Plans'],
]
const q = (v: number | null | undefined) => (v === null || v === undefined ? '—' : (Math.round(Number(v) * 1000) / 1000).toLocaleString('en-IN'))
const fmt = (d: string | null) => (d ? new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—')
const addDays = (n: number) => {
  const d = new Date(`${todayIst()}T00:00:00`)
  d.setDate(d.getDate() + n)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function ReplenishmentPage() {
  const router = useRouter()
  const { user } = useAuth()
  const sellerId = user?.id || ''
  const [proposals, setProposals] = useState<Proposal[]>([])
  const [plans, setPlans] = useState<Plan[]>([])
  const [progress, setProgress] = useState<Map<string, Map<string, OrderProgress>>>(new Map())
  const [warehouses, setWarehouses] = useState<{ id: string; name: string }[]>([])
  const [suppliers, setSuppliers] = useState<{ id: string; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [messages, setMessages] = useState<string[]>([])
  const [tab, setTab] = useState<TabKey>('review')
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [planDialog, setPlanDialog] = useState<{ plan: Plan | null } | null>(null)
  const [edit, setEdit] = useState<{ p: Proposal; qty: string; supplier: string; note: string } | null>(null)
  const [snooze, setSnooze] = useState<{ p: Proposal; until: string; note: string } | null>(null)
  const [dismiss, setDismiss] = useState<{ p: Proposal; reason: string } | null>(null)

  const load = useCallback(async () => {
    if (!sellerId) return
    setLoading(true)
    try {
      const supabase = createClient() as any
      const [pr, pl, w, s] = await Promise.all([
        listProposals(sellerId, 45),
        listPlans(sellerId),
        supabase.from('warehouses').select('id, name, is_default').eq('seller_id', sellerId).eq('is_active', true).order('is_default', { ascending: false }).order('name'),
        supabase.from('suppliers').select('id, name').eq('seller_id', sellerId).eq('status', 'active').order('name'),
      ])
      setProposals(pr)
      setPlans(pl)
      setWarehouses(w.data || [])
      setSuppliers(s.data || [])
      setProgress(await orderProgress(sellerId, pr.filter((p) => p.order_type === 'purchase_order').map((p) => p.order_id as string)))
      setError(null)
    } catch (e: any) {
      setError(e?.message || 'Could not load replenishment')
    } finally {
      setLoading(false)
    }
  }, [sellerId])

  // First visit: work the suggestions out once, so the list is current.
  useEffect(() => {
    if (!sellerId) return
    runReplenishment(sellerId).catch(() => undefined).finally(() => load())
  }, [sellerId, load])

  const term = search.trim().toLowerCase()
  const inTab = (p: Proposal) => {
    switch (tab) {
      case 'review': return p.status === 'open' || p.status === 'needs_input'
      case 'approved': return p.status === 'approved'
      case 'snoozed': return p.status === 'snoozed'
      case 'ordered': return p.status === 'ordered'
      case 'closed': return ['resolved', 'superseded', 'dismissed'].includes(p.status)
      default: return false
    }
  }
  const shown = useMemo(() => proposals.filter(inTab)
    .filter((p) => !term || `${p.product_name} ${p.supplier_name ?? ''} ${p.warehouse_name}`.toLowerCase().includes(term)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [proposals, tab, term])
  const shownPlans = useMemo(() => plans.filter((p) => !term || `${p.product_name} ${p.supplier_name ?? ''}`.toLowerCase().includes(term)), [plans, term])
  const count = (s: Proposal['status'][]) => proposals.filter((p) => s.includes(p.status)).length
  const pickedRows = shown.filter((p) => picked.has(p.id))
  const nameOf = (id: string) => proposals.find((p) => p.id === id)?.product_name ?? 'Item'

  useEffect(() => setPicked(new Set()), [tab])

  const act = async (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    setMessages([])
    try {
      await fn()
    } catch (e: any) {
      setError(e?.message || 'That did not work')
    } finally {
      setBusy(false)
      await load()
    }
  }

  const handleRun = () => act(async () => {
    const r = await runReplenishment(sellerId)
    const c = r.counts
    toast.success(`Worked out ${Object.values(c).reduce((a, b) => a + b, 0)} plans: ${c.created ?? 0} new, ${c.updated ?? 0} changed, ${c.resolved ?? 0} no longer needed`)
    setMessages(r.details.filter((d) => d.why).map((d) => `${plans.find((p) => p.product_id === d.product_id)?.product_name ?? 'Item'}: ${d.why}`))
  })

  const handleApprove = (ids: string[], thenOrder = false) => act(async () => {
    const results = await approveProposals(sellerId, ids)
    const lines = results.map((r) => describeApproval(r, nameOf(r.proposal_id)))
    const ready = results.filter((r) => r.result === 'approved' || r.result === 'ordered').map((r) => r.proposal_id)
    if (thenOrder && ready.length > 0) {
      const orders = await orderProposals(sellerId, ready)
      for (const o of orders) {
        lines.push(o.order_type === 'purchase_order'
          ? `${o.already ? 'Already on' : 'Draft'} purchase order ${o.po_number ?? ''} ${o.already ? '' : 'created'}`.replace(/\s+/g, ' ').trim()
          : `Transferred ${o.quantity ?? ''} to the warehouse`)
      }
    }
    setMessages(lines)
    setPicked(new Set())
  })

  const handleOrder = (ids: string[]) => act(async () => {
    const orders = await orderProposals(sellerId, ids)
    setMessages(orders.map((o) => o.order_type === 'purchase_order'
      ? `${o.already ? 'Already on purchase order' : 'Draft purchase order created'} ${o.po_number ?? ''}`.trim()
      : `${o.already ? 'Already transferred' : `Transferred ${o.quantity}`}`))
    setPicked(new Set())
  })

  const handleQuote = (rows: Proposal[]) => act(async () => {
    const purchase = rows.filter((r) => r.kind === 'purchase')
    if (purchase.length === 0) throw new Error('Choose purchase suggestions to ask for a quote')
    const rfqId = await createRfq({
      sellerId,
      title: purchase.length === 1 ? `Quote for ${purchase[0].product_name}` : `Quote for ${purchase.length} items`,
      requiredBy: addDays(Math.max(...purchase.map((p) => Number(p.inputs?.lead_days ?? 0)), 1)),
      notes: 'From replenishment suggestions',
      lines: purchase.map((p) => ({ product_id: p.product_id, description: p.product_name, unit: p.unit, quantity: p.quantity })),
    })
    await linkRfq(sellerId, purchase.map((p) => p.id), rfqId)
    router.push(`/erp/purchase/rfq/${rfqId}`)
  })

  const saveEdit = () => edit && act(async () => {
    const qty = Number(edit.qty)
    if (!(qty > 0)) throw new Error('Enter a quantity above zero')
    await editProposal(sellerId, edit.p.id, qty, edit.note, edit.supplier || null)
    setEdit(null)
    toast.success('Saved. Approve it to order.')
  })
  const saveSnooze = () => snooze && act(async () => {
    await snoozeProposal(sellerId, snooze.p.id, snooze.until, snooze.note)
    setSnooze(null)
  })
  const saveDismiss = () => dismiss && act(async () => {
    await dismissProposal(sellerId, dismiss.p.id, dismiss.reason)
    setDismiss(null)
  })
  const togglePlan = (plan: Plan) => act(async () => {
    await savePlan(sellerId, plan.product_id, plan.warehouse_id, {
      method: plan.method, daily_demand: plan.daily_demand, demand_days: plan.demand_days, lead_days: plan.lead_days,
      review_days: plan.review_days, safety_units: plan.safety_units, min_level: plan.min_level, target_level: plan.target_level,
      pack_size: plan.pack_size, min_order_qty: plan.min_order_qty, source_type: plan.source_type, supplier_id: plan.supplier_id,
      source_warehouse_id: plan.source_warehouse_id, is_active: !plan.is_active, notes: plan.notes,
    })
  })

  const allPicked = shown.length > 0 && shown.every((p) => picked.has(p.id))
  const pick = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n })
  const selectable = tab === 'review' || tab === 'approved' || tab === 'snoozed'

  return (
    <PageShell
      title="Replenishment"
      subtitle="What to buy or move, worked out from sales, stock you can use and what is already on order. Approve, then create draft purchase orders grouped by supplier."
      actions={(
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" onClick={handleRun} disabled={busy || !sellerId}>Work out again</Button>
          <Button variant="contained" onClick={() => setPlanDialog({ plan: null })} disabled={!sellerId}>Plan a product</Button>
        </Stack>
      )}
    >
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {([
          ['To review', count(['open']), 'review'],
          ['Need your input', count(['needs_input']), 'review'],
          ['Approved, to order', count(['approved']), 'approved'],
          ['Ordered (45 days)', count(['ordered']), 'ordered'],
          ['Products planned', plans.filter((p) => p.is_active).length, 'plans'],
        ] as [string, number, TabKey][]).map(([label, value, t]) => (
          <Grid item xs={6} md={12 / 5 as any} key={label}>
            <Card sx={{ cursor: 'pointer', outline: tab === t ? 2 : 0, outlineColor: 'primary.main' }} onClick={() => setTab(t)}>
              <CardContent sx={{ py: 1.5 }}>
                <Typography variant="body2" color="text.secondary">{label}</Typography>
                <Typography variant="h5" fontWeight={700}>{value}</Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>

      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}
      {messages.length > 0 && (
        <Alert severity="info" onClose={() => setMessages([])} sx={{ mb: 2 }}>
          {messages.map((m, i) => <div key={i}>{m}</div>)}
        </Alert>
      )}

      <Card>
        <CardContent>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} sx={{ mb: 1 }}>
            <Tabs value={tab} onChange={(_, v) => setTab(v)} variant="scrollable" sx={{ flexGrow: 1 }}>
              {TABS.map(([k, l]) => <Tab key={k} value={k} label={l} />)}
            </Tabs>
            <TextField size="small" placeholder="Search product or supplier" value={search} onChange={(e) => setSearch(e.target.value)}
              InputProps={{ startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> }} />
          </Stack>
          {(loading || busy) && <LinearProgress sx={{ mb: 1 }} />}

          {selectable && pickedRows.length > 0 && (
            <Stack direction="row" spacing={1} sx={{ mb: 1, p: 1, bgcolor: 'action.hover', borderRadius: 1 }} flexWrap="wrap" useFlexGap>
              <Typography variant="body2" sx={{ alignSelf: 'center', mr: 1 }}>{pickedRows.length} selected</Typography>
              {tab !== 'approved' && (
                <>
                  <Button size="small" variant="outlined" disabled={busy} onClick={() => handleApprove(pickedRows.map((p) => p.id))}>Approve</Button>
                  <Button size="small" variant="contained" disabled={busy} onClick={() => handleApprove(pickedRows.map((p) => p.id), true)}>Approve and create orders</Button>
                </>
              )}
              {tab === 'approved' && (
                <Button size="small" variant="contained" disabled={busy} onClick={() => handleOrder(pickedRows.map((p) => p.id))}>
                  Create draft POs / transfers
                </Button>
              )}
              <Button size="small" disabled={busy || !pickedRows.some((p) => p.kind === 'purchase')} onClick={() => handleQuote(pickedRows)}>Request quote</Button>
            </Stack>
          )}

          {tab === 'plans' ? (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Product</TableCell><TableCell>Warehouse</TableCell><TableCell>Plan</TableCell>
                    <TableCell align="right">Lead + review</TableCell><TableCell align="right">Safety</TableCell><TableCell align="right">Pack</TableCell>
                    <TableCell>Source</TableCell><TableCell /><TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {shownPlans.length === 0 && (
                    <TableRow><TableCell colSpan={9}><Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                      No products planned yet. Use “Plan a product” to set how a product is kept in stock.
                    </Typography></TableCell></TableRow>
                  )}
                  {shownPlans.map((p) => (
                    <TableRow key={p.id} hover>
                      <TableCell>{p.product_name}</TableCell>
                      <TableCell>{p.warehouse_name}</TableCell>
                      <TableCell>
                        {p.method === 'min_max'
                          ? `Min ${q(p.min_level)}, up to ${q(p.target_level)}`
                          : p.daily_demand != null ? `${q(p.daily_demand)} a day (typed)` : `Sales of ${p.demand_days} days`}
                      </TableCell>
                      <TableCell align="right">{p.lead_days} + {p.review_days} days</TableCell>
                      <TableCell align="right">{q(p.safety_units)}</TableCell>
                      <TableCell align="right">{q(p.pack_size)}</TableCell>
                      <TableCell>{p.source_type === 'warehouse' ? `Transfer from ${p.source_warehouse_name ?? '—'}` : p.supplier_name ?? 'Supplier not set'}</TableCell>
                      <TableCell>{!p.is_active && <Chip size="small" label="Off" />}</TableCell>
                      <TableCell align="right">
                        <Button size="small" onClick={() => setPlanDialog({ plan: p })}>Edit</Button>
                        <Button size="small" onClick={() => togglePlan(p)} disabled={busy}>{p.is_active ? 'Turn off' : 'Turn on'}</Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          ) : (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    {selectable && (
                      <TableCell padding="checkbox">
                        <Checkbox checked={allPicked} indeterminate={!allPicked && pickedRows.length > 0}
                          onChange={() => setPicked(allPicked ? new Set() : new Set(shown.map((p) => p.id)))} />
                      </TableCell>
                    )}
                    <TableCell>Product</TableCell>
                    <TableCell align="right">Per day</TableCell>
                    <TableCell align="right">Target</TableCell>
                    <TableCell align="right">Usable</TableCell>
                    <TableCell align="right">Inbound</TableCell>
                    <TableCell align="right">Short</TableCell>
                    <TableCell align="right">Order</TableCell>
                    <TableCell>From</TableCell>
                    <TableCell>{tab === 'ordered' ? 'Order' : tab === 'closed' ? 'Why it closed' : 'Why'}</TableCell>
                    {selectable && <TableCell />}
                  </TableRow>
                </TableHead>
                <TableBody>
                  {!loading && shown.length === 0 && (
                    <TableRow><TableCell colSpan={11}><Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>
                      {tab === 'review' ? (plans.length ? 'Nothing needs buying right now.' : 'Plan your products first: “Plan a product”.') : 'Nothing here.'}
                    </Typography></TableCell></TableRow>
                  )}
                  {shown.map((p) => {
                    const prog = p.order_type === 'purchase_order' && p.order_id ? progress.get(p.order_id)?.get(p.product_id) : undefined
                    return (
                      <TableRow key={p.id} hover>
                        {selectable && (
                          <TableCell padding="checkbox"><Checkbox checked={picked.has(p.id)} onChange={() => pick(p.id)} /></TableCell>
                        )}
                        <TableCell>
                          <Typography variant="body2" fontWeight={600}>{p.product_name}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            {p.warehouse_name}{p.version > 1 ? ` · version ${p.version}` : ''}
                            {p.status === 'snoozed' && p.snoozed_until ? ` · until ${fmt(p.snoozed_until)}` : ''}
                          </Typography>
                          {p.status === 'needs_input' && <Chip size="small" color="warning" label={STATUS_LABEL.needs_input} sx={{ ml: 1 }} />}
                          {p.rfq_id && <Chip size="small" variant="outlined" label="Quote asked" sx={{ ml: 1 }} onClick={() => router.push(`/erp/purchase/rfq/${p.rfq_id}`)} />}
                        </TableCell>
                        <TableCell align="right">
                          {p.daily_demand == null ? '—' : q(p.daily_demand)}
                          <Typography variant="caption" color="text.secondary" display="block">{DEMAND_LABEL[p.demand_source] ?? ''}</Typography>
                        </TableCell>
                        <TableCell align="right">{q(p.target)}</TableCell>
                        <TableCell align="right">{q(p.usable)}</TableCell>
                        <TableCell align="right">
                          {q(p.inbound)}
                          {p.inbound_late > 0 && (
                            <Tooltip title="On order but due after lead + review days: not counted">
                              <Typography variant="caption" color="text.secondary" display="block">+{q(p.inbound_late)} late</Typography>
                            </Tooltip>
                          )}
                        </TableCell>
                        <TableCell align="right">{q(p.shortage)}</TableCell>
                        <TableCell align="right">
                          <Typography variant="body2" fontWeight={700}>{q(p.quantity)}</Typography>
                          {p.final_quantity != null && p.final_quantity !== p.proposed_quantity && (
                            <Typography variant="caption" color="text.secondary" display="block">suggested {q(p.proposed_quantity)}</Typography>
                          )}
                        </TableCell>
                        <TableCell>
                          {p.kind === 'transfer'
                            ? `Transfer from ${p.source_warehouse_name ?? '—'}${p.source_usable != null ? ` (${q(p.source_usable)} usable)` : ''}`
                            : p.supplier_name ?? <Typography variant="body2" color="warning.main">Choose a supplier</Typography>}
                        </TableCell>
                        <TableCell sx={{ maxWidth: 360 }}>
                          {tab === 'ordered' ? (
                            p.order_type === 'transfer' ? <Typography variant="body2">Transferred {fmt(p.ordered_at)}</Typography> : prog ? (
                              <Box>
                                <Button size="small" sx={{ p: 0, minWidth: 0 }} onClick={() => router.push(`/erp/purchase/orders/${p.order_id}`)}>{prog.po_number}</Button>
                                <Typography variant="caption" display="block" color="text.secondary">
                                  {prog.status.replace('_', ' ')} · received {q(prog.received)} of {q(prog.ordered)}
                                  {prog.cancelled > 0 ? ` · cancelled ${q(prog.cancelled)}` : ''}{prog.open > 0 ? ` · ${q(prog.open)} still due` : ''}
                                </Typography>
                              </Box>
                            ) : <Typography variant="body2" color="text.secondary">Purchase order removed</Typography>
                          ) : (
                            <Typography variant="body2" color={tab === 'closed' ? 'text.secondary' : undefined}>
                              {tab === 'closed' ? p.closed_reason : p.reason}
                              {p.note ? <Typography component="span" variant="caption" display="block">Note: {p.note}</Typography> : null}
                            </Typography>
                          )}
                        </TableCell>
                        {selectable && (
                          <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                            <Tooltip title="Change quantity or supplier"><IconButton size="small" onClick={() => setEdit({ p, qty: String(p.quantity || ''), supplier: p.supplier_id ?? '', note: p.note ?? '' })}><Edit fontSize="small" /></IconButton></Tooltip>
                            <Tooltip title="Snooze"><IconButton size="small" onClick={() => setSnooze({ p, until: addDays(3), note: '' })}><Snooze fontSize="small" /></IconButton></Tooltip>
                            <Tooltip title="Not needed"><IconButton size="small" onClick={() => setDismiss({ p, reason: '' })}><DoNotDisturb fontSize="small" /></IconButton></Tooltip>
                          </TableCell>
                        )}
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </CardContent>
      </Card>

      {planDialog && (
        <ReplenishmentPlanDialog
          open
          sellerId={sellerId}
          plan={planDialog.plan}
          warehouses={warehouses}
          suppliers={suppliers}
          onClose={() => setPlanDialog(null)}
          onSaved={() => { setPlanDialog(null); toast.success('Plan saved'); void load() }}
        />
      )}

      <Dialog open={!!edit} onClose={() => setEdit(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Change {edit?.p.product_name}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField type="number" label="Quantity to order" value={edit?.qty ?? ''} onChange={(e) => edit && setEdit({ ...edit, qty: e.target.value })}
              helperText={edit ? `Suggested ${q(edit.p.proposed_quantity)}${edit.p.kind === 'transfer' && edit.p.source_usable != null ? `; at most ${q(edit.p.source_usable)} can move` : ''}` : ''} />
            {edit?.p.kind === 'purchase' && (
              <TextField select label="Supplier" value={edit.supplier} onChange={(e) => setEdit({ ...edit, supplier: e.target.value })}
                helperText="Also becomes the plan's preferred supplier">
                <MenuItem value="">Not set</MenuItem>
                {suppliers.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
              </TextField>
            )}
            <TextField label="Note (optional)" value={edit?.note ?? ''} onChange={(e) => edit && setEdit({ ...edit, note: e.target.value })} inputProps={{ maxLength: 500 }} />
            {edit?.p.status === 'approved' && <Alert severity="info">Changing an approved suggestion needs approving again.</Alert>}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEdit(null)}>Cancel</Button>
          <Button variant="contained" onClick={saveEdit} disabled={busy}>Save</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!snooze} onClose={() => setSnooze(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Snooze {snooze?.p.product_name}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField type="date" label="Until" InputLabelProps={{ shrink: true }} value={snooze?.until ?? ''}
              onChange={(e) => snooze && setSnooze({ ...snooze, until: e.target.value })} inputProps={{ min: addDays(1), max: addDays(90) }} />
            <TextField label="Note (optional)" value={snooze?.note ?? ''} onChange={(e) => snooze && setSnooze({ ...snooze, note: e.target.value })} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSnooze(null)}>Cancel</Button>
          <Button variant="contained" onClick={saveSnooze} disabled={busy}>Snooze</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!dismiss} onClose={() => setDismiss(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Not needed: {dismiss?.p.product_name}</DialogTitle>
        <DialogContent>
          <TextField fullWidth sx={{ mt: 1 }} label="Why (required)" value={dismiss?.reason ?? ''}
            onChange={(e) => dismiss && setDismiss({ ...dismiss, reason: e.target.value })} inputProps={{ maxLength: 300 }}
            helperText="The next run suggests it again if it is still short. Turn the plan off to stop suggestions." />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDismiss(null)}>Cancel</Button>
          <Button variant="contained" color="warning" onClick={saveDismiss} disabled={busy || (dismiss?.reason.trim().length ?? 0) < 3}>Dismiss</Button>
        </DialogActions>
      </Dialog>
    </PageShell>
  )
}
