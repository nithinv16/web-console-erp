'use client'

import React, { useMemo, useState } from 'react'
import {
  Box, Card, CardContent, Typography, Stack, Chip, Button, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField, MenuItem, ToggleButtonGroup, ToggleButton,
  Avatar, useMediaQuery, useTheme, Alert, Link
} from '@mui/material'
import { CheckCircle, Storefront, PhoneInTalk, EventBusy } from '@mui/icons-material'
import { useRouter } from 'next/navigation'
import PageShell from '@/components/erp/PageShell'
import { useOiData, OiLoading, OiEmpty, GradeChip } from '@/components/oi/OiWidgets'
import { computeTrustScores, visitPlan, fmtINR } from '@/lib/oi/scoring'
import { logVisit } from '@/lib/oi/oi-data'

const NO_ORDER_REASONS = ['Stock still available', 'Owner not present', 'Cash crunch', 'Price too high', 'Bought from competitor', 'Other']
const PURPOSES = ['Order collection', 'Payment collection', 'Relationship visit', 'New product introduction', 'Complaint follow-up']
type Outcome = 'order' | 'payment' | 'no_order' | 'closed'

export default function VisitPlanPage() {
  const { data, error, reload, sellerId } = useOiData()
  const router = useRouter()
  const theme = useTheme()
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'))

  const [area, setArea] = useState('all')
  const [showAll, setShowAll] = useState(false)
  const [active, setActive] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<Outcome>('order')
  const [purpose, setPurpose] = useState(PURPOSES[0])
  const [reason, setReason] = useState(NO_ORDER_REASONS[0])
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [logged, setLogged] = useState<Record<string, string>>({})

  const plan = useMemo(() => (data ? visitPlan(data, computeTrustScores(data)) : []), [data])
  if (!data) return <PageShell title="Visit Plan"><OiLoading error={error} onRetry={() => reload(true)} /></PageShell>

  const areas = Array.from(new Set(data.retailers.map(r => r.area))).sort()
  const inArea = plan.filter(p => area === 'all' || p.retailer.area === area)
  const list = showAll ? inArea : inArea.filter(p => p.priority > 0 || logged[p.retailer.id])
  const activeItem = active ? plan.find(p => p.retailer.id === active) : null

  const open = (rid: string) => {
    const item = plan.find(p => p.retailer.id === rid)
    setActive(rid)
    setOutcome(item && item.score.overdue > 0 ? 'payment' : 'order')
    setPurpose(item && item.score.overdue > 0 ? 'Payment collection' : PURPOSES[0])
    setReason(NO_ORDER_REASONS[0])
    setNote('')
    setSaveError(null)
  }

  const outcomeText = () =>
    outcome === 'order' ? 'Order taken'
      : outcome === 'payment' ? 'Payment collected'
        : outcome === 'no_order' ? `No order: ${reason}`
          : 'Shop closed'

  const save = async () => {
    if (!active) return
    setSaving(true)
    setSaveError(null)
    try {
      await logVisit(sellerId, { customer_id: active, outcome: outcomeText(), purpose, notes: note })
      setLogged(prev => ({ ...prev, [active]: outcomeText() }))
      setActive(null)
    } catch (e) {
      console.error('[OI Visit plan] save failed:', e)
      setSaveError('Could not save this visit. Please retry.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <PageShell title="Visit Plan"
      subtitle="Who to visit next, ranked by overdue money, regular buyers who have gone quiet, and time since the last visit. Logged visits go into the same visit log as the field app."
      actions={
        <TextField size="small" select label="Area" value={area} onChange={e => setArea(e.target.value)} sx={{ minWidth: 180 }}>
          <MenuItem value="all">All areas</MenuItem>
          {areas.map(a => <MenuItem key={a} value={a}>{a}</MenuItem>)}
        </TextField>
      }>
      <Box data-testid="beat-execution-page" sx={{ maxWidth: 720 }}>
        {data.retailers.length === 0 && (
          <Card><CardContent>
            <OiEmpty title="No customers yet" text="Customers from ERP, POS and the DukaaOn app appear here with a reason to visit."
              action={<Button size="small" onClick={() => router.push('/erp/sales/customers')}>Go to Customers</Button>} />
          </CardContent></Card>
        )}

        {data.retailers.length > 0 && list.length === 0 && (
          <Alert severity="success" sx={{ mb: 2 }}>No customer in this area needs a visit right now.</Alert>
        )}

        {list.map(({ retailer: r, score: s, reasons }) => {
          const done = logged[r.id]
          return (
            <Card key={r.id} data-testid={`beat-outlet-card-${r.id}`} sx={{ mb: 1.5, opacity: done ? 0.75 : 1, borderLeft: `4px solid ${done ? '#10B981' : s.overdue > 0 ? '#EF4444' : '#FF7D00'}` }}>
              <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 } }}>
                <Stack direction="row" spacing={1.5} alignItems="flex-start">
                  <Avatar sx={{ bgcolor: done ? '#10B981' : '#FF7D00', width: 40, height: 40 }}>{done ? <CheckCircle /> : <Storefront />}</Avatar>
                  <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                    <Typography variant="body1" sx={{ fontWeight: 700, cursor: 'pointer' }} onClick={() => router.push(`/erp/oi/retailers/${r.id}`)}>{r.name}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {[r.owner, r.area].filter(Boolean).join(' · ')}
                      {r.phone && <> · <PhoneInTalk sx={{ fontSize: 12, verticalAlign: 'middle' }} /> <Link href={`tel:${r.phone}`} color="inherit">{r.phone}</Link></>}
                    </Typography>
                    <Stack direction="row" spacing={1} sx={{ mt: 0.75 }} flexWrap="wrap" useFlexGap>
                      <GradeChip grade={s.grade} />
                      {reasons.map(x => <Chip key={x} size="small" variant="outlined" color={x.startsWith('Collect') ? 'error' : 'default'} label={x} />)}
                    </Stack>
                    {r.notes && <Typography variant="caption" sx={{ display: 'block', mt: 0.75, color: 'text.secondary', whiteSpace: 'pre-line' }}>{r.notes.split('\n')[0]}</Typography>}
                    {done && <Typography variant="caption" sx={{ color: 'success.main', display: 'block', mt: 0.5 }} data-testid={`beat-outlet-done-${r.id}`}>✓ Logged: {done}</Typography>}
                  </Box>
                  {!done && <Button data-testid={`beat-visit-btn-${r.id}`} variant="contained" size="small" onClick={() => open(r.id)} sx={{ whiteSpace: 'nowrap' }}>Log visit</Button>}
                </Stack>
              </CardContent>
            </Card>
          )
        })}

        {data.retailers.length > 0 && (showAll || list.length < inArea.length) && (
          <Button size="small" onClick={() => setShowAll(v => !v)}>{showAll ? 'Show only customers who need a visit' : `Show all ${inArea.length} customers`}</Button>
        )}

        <Dialog open={!!active} onClose={() => setActive(null)} fullScreen={fullScreen} fullWidth maxWidth="xs" data-testid="visit-capture-dialog">
          <DialogTitle>
            {activeItem?.retailer.name}
            <Typography variant="caption" color="text.secondary" component="div">
              {activeItem && activeItem.score.overdue > 0 ? `Collect ${fmtINR(activeItem.score.overdue)} overdue` : activeItem && activeItem.score.outstanding > 0 ? `${fmtINR(activeItem.score.outstanding)} outstanding, not yet due` : 'Nothing outstanding'}
            </Typography>
          </DialogTitle>
          <DialogContent>
            <TextField fullWidth select size="small" label="Purpose" value={purpose} onChange={e => setPurpose(e.target.value)} sx={{ mt: 1, mb: 2 }}>
              {PURPOSES.map(p => <MenuItem key={p} value={p}>{p}</MenuItem>)}
            </TextField>
            <ToggleButtonGroup fullWidth exclusive value={outcome} onChange={(_, v) => v && setOutcome(v)} sx={{ mb: 2 }} color="primary" size="small">
              <ToggleButton data-testid="outcome-productive" value="order">Order</ToggleButton>
              <ToggleButton value="payment">Payment</ToggleButton>
              <ToggleButton data-testid="outcome-no-order" value="no_order">No order</ToggleButton>
              <ToggleButton data-testid="outcome-missed" value="closed"><EventBusy sx={{ mr: 0.5, fontSize: 18 }} />Closed</ToggleButton>
            </ToggleButtonGroup>
            {outcome === 'no_order' && (
              <TextField data-testid="no-order-reason-select" fullWidth select size="small" label="Reason" value={reason} onChange={e => setReason(e.target.value)} sx={{ mb: 2 }}>
                {NO_ORDER_REASONS.map(x => <MenuItem key={x} value={x}>{x}</MenuItem>)}
              </TextField>
            )}
            {outcome === 'order' && <Alert severity="info" sx={{ mb: 2 }}>Create the sales order in Sales → Sales Orders so it counts as a sale and moves stock.</Alert>}
            {outcome === 'payment' && <Alert severity="info" sx={{ mb: 2 }}>Record the amount against the invoice in Accounting → Invoices so the balance goes down.</Alert>}
            <TextField data-testid="visit-note-input" fullWidth multiline minRows={2} label="Notes (optional)" value={note} onChange={e => setNote(e.target.value)} inputProps={{ maxLength: 5000 }} />
            {saveError && <Alert severity="error" sx={{ mt: 2 }} data-testid="visit-save-error">{saveError}</Alert>}
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button onClick={() => setActive(null)}>Cancel</Button>
            <Button data-testid="save-visit-btn" variant="contained" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save visit'}</Button>
          </DialogActions>
        </Dialog>
      </Box>
    </PageShell>
  )
}
