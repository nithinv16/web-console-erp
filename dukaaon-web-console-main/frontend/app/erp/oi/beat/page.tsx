'use client'

import React, { useMemo, useState } from 'react'
import {
  Box, Card, CardContent, Typography, Stack, Chip, Button, Dialog, DialogTitle,
  DialogContent, DialogActions, TextField, MenuItem, ToggleButtonGroup, ToggleButton,
  Avatar, LinearProgress, InputAdornment, useMediaQuery, useTheme
} from '@mui/material'
import {
  CheckCircle, Storefront, CurrencyRupee, EventBusy, PhoneInTalk, Psychology
} from '@mui/icons-material'
import { useRouter } from 'next/navigation'
import { useOiData, PageHeader, LoadingGrid, DemoBanner, GradeChip } from '@/components/oi/OiWidgets'
import { computeTrustScores, fmtINR } from '@/lib/oi/scoring'
import { recordVisit, addMemoryNote } from '@/lib/oi/oi-api'
import { Visit } from '@/lib/oi/types'

const NO_ORDER_REASONS = ['Stock still available', 'Shop closed', 'Owner not present', 'Waiting for scheme', 'Cash crunch', 'Bought from competitor']
const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

export default function BeatExecutionPage() {
  const data = useOiData()
  const router = useRouter()
  const theme = useTheme()
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'))

  const [repId, setRepId] = useState('')
  const [routeId, setRouteId] = useState('')
  const [logged, setLogged] = useState<Record<string, Visit>>({})
  const [activeRetailer, setActiveRetailer] = useState<string | null>(null)
  const [outcome, setOutcome] = useState<'productive' | 'no_order' | 'missed'>('productive')
  const [orderAmount, setOrderAmount] = useState('')
  const [collected, setCollected] = useState('')
  const [reason, setReason] = useState(NO_ORDER_REASONS[0])
  const [note, setNote] = useState('')
  const [saving, setSaving] = useState(false)

  const todayDow = new Date().getDay()

  const scores = useMemo(() => (data ? new Map(computeTrustScores(data).map(s => [s.retailer_id, s])) : new Map()), [data])

  const repRoutes = useMemo(() => (data && repId ? data.routes.filter(r => r.rep_id === repId) : []), [data, repId])

  const route = useMemo(() => {
    if (!data || !repId) return null
    if (routeId) return data.routes.find(r => r.id === routeId) || null
    return repRoutes.find(r => r.day === todayDow) || null
  }, [data, repId, routeId, repRoutes, todayDow])

  const memoriesByRetailer = useMemo(() => {
    const m = new Map<string, string>()
    data?.memories.forEach(n => { if (!m.has(n.retailer_id)) m.set(n.retailer_id, n.note) })
    return m
  }, [data])

  if (!data) return <LoadingGrid />

  const progress = route
    ? {
        total: route.retailer_ids.length,
        done: route.retailer_ids.filter(id => logged[id]).length,
        booked: Object.values(logged).reduce((a, v) => a + v.order_amount, 0),
        collected: Object.values(logged).reduce((a, v) => a + v.collected_amount, 0)
      }
    : null

  const openCapture = (rid: string) => {
    setActiveRetailer(rid)
    setOutcome('productive')
    setOrderAmount('')
    setCollected('')
    setReason(NO_ORDER_REASONS[0])
    setNote('')
  }

  const save = async () => {
    if (!activeRetailer || !route) return
    setSaving(true)
    const visit = await recordVisit({
      route_id: route.id,
      rep_id: repId,
      retailer_id: activeRetailer,
      status: outcome,
      order_amount: outcome === 'productive' ? Number(orderAmount) || 0 : 0,
      collected_amount: outcome !== 'missed' ? Number(collected) || 0 : 0,
      no_order_reason: outcome === 'no_order' ? reason : undefined
    })
    if (note.trim()) {
      const rep = data.reps.find(r => r.id === repId)
      await addMemoryNote(activeRetailer, note.trim(), 'general', rep?.name || 'Field Rep')
    }
    setLogged(prev => ({ ...prev, [activeRetailer]: visit as Visit }))
    setSaving(false)
    setActiveRetailer(null)
  }

  const activeRet = activeRetailer ? data.retailers.find(r => r.id === activeRetailer) : null
  const activeScore = activeRetailer ? scores.get(activeRetailer) : null

  return (
    <Box data-testid="beat-execution-page" sx={{ maxWidth: 640, mx: 'auto' }}>
      <DemoBanner source={data.source} />
      <PageHeader title="Beat Execution" subtitle={`${DOW[todayDow]} — live field capture: visits, orders and collections flow straight into the platform`} />

      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5}>
            <TextField data-testid="beat-rep-select" size="small" select fullWidth label="I am" value={repId}
              onChange={e => { setRepId(e.target.value); setRouteId(''); setLogged({}) }}>
              {data.reps.map(r => <MenuItem key={r.id} value={r.id}>{r.name}</MenuItem>)}
            </TextField>
            {repId && (
              <TextField data-testid="beat-route-select" size="small" select fullWidth label="Beat"
                value={route?.id || ''} onChange={e => { setRouteId(e.target.value); setLogged({}) }}>
                {repRoutes.map(r => (
                  <MenuItem key={r.id} value={r.id}>{r.name} ({DOW[r.day].slice(0, 3)}){r.day === todayDow ? ' — today' : ''}</MenuItem>
                ))}
              </TextField>
            )}
          </Stack>
          {repId && repRoutes.length === 0 && <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>No beats assigned to this rep.</Typography>}
        </CardContent>
      </Card>

      {route && progress && (
        <Card data-testid="beat-progress-card" sx={{ mb: 2, position: 'sticky', top: 72, zIndex: 5, bgcolor: '#0F172A', color: '#fff' }}>
          <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 } }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center">
              <Box>
                <Typography variant="subtitle2">{route.name}</Typography>
                <Typography variant="caption" sx={{ opacity: 0.7 }}>{progress.done}/{progress.total} outlets covered</Typography>
              </Box>
              <Stack direction="row" spacing={2}>
                <Box textAlign="right">
                  <Typography variant="caption" sx={{ opacity: 0.7 }}>Booked</Typography>
                  <Typography variant="subtitle2" data-testid="beat-booked-total">{fmtINR(progress.booked)}</Typography>
                </Box>
                <Box textAlign="right">
                  <Typography variant="caption" sx={{ opacity: 0.7 }}>Collected</Typography>
                  <Typography variant="subtitle2" data-testid="beat-collected-total" sx={{ color: '#6EE7B7' }}>{fmtINR(progress.collected)}</Typography>
                </Box>
              </Stack>
            </Stack>
            <LinearProgress variant="determinate" value={(progress.done / Math.max(1, progress.total)) * 100}
              sx={{ mt: 1, height: 6, borderRadius: 3, bgcolor: 'rgba(255,255,255,0.15)', '& .MuiLinearProgress-bar': { bgcolor: '#FF7D00' } }} />
          </CardContent>
        </Card>
      )}

      {route && route.retailer_ids.map(rid => {
        const ret = data.retailers.find(r => r.id === rid)!
        const score = scores.get(rid)!
        const visit = logged[rid]
        const memory = memoriesByRetailer.get(rid)
        return (
          <Card key={rid} data-testid={`beat-outlet-card-${rid}`} sx={{ mb: 1.5, opacity: visit ? 0.75 : 1, borderLeft: `4px solid ${visit ? '#10B981' : score.overdue > 0 ? '#EF4444' : '#FF7D00'}` }}>
            <CardContent sx={{ py: 1.5, '&:last-child': { pb: 1.5 } }}>
              <Stack direction="row" spacing={1.5} alignItems="flex-start">
                <Avatar sx={{ bgcolor: visit ? '#10B981' : '#FF7D00', width: 40, height: 40 }}>
                  {visit ? <CheckCircle /> : <Storefront />}
                </Avatar>
                <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                  <Typography variant="body1" sx={{ fontWeight: 700 }} onClick={() => router.push(`/erp/oi/retailers/${rid}`)}>{ret.name}</Typography>
                  <Typography variant="caption" color="text.secondary">{ret.owner} · <PhoneInTalk sx={{ fontSize: 12, verticalAlign: 'middle' }} /> {ret.phone}</Typography>
                  <Stack direction="row" spacing={1} sx={{ mt: 0.75 }} flexWrap="wrap" useFlexGap>
                    <GradeChip grade={score.grade} />
                    {score.overdue > 0 && <Chip size="small" color="error" label={`Collect ${fmtINR(score.overdue)}`} />}
                    {score.outstanding > 0 && score.overdue === 0 && <Chip size="small" variant="outlined" label={`Outstanding ${fmtINR(score.outstanding)}`} />}
                  </Stack>
                  {memory && (
                    <Stack direction="row" spacing={0.5} alignItems="flex-start" sx={{ mt: 0.75, bgcolor: '#F5F3FF', borderRadius: 1, px: 1, py: 0.5 }}>
                      <Psychology sx={{ fontSize: 15, color: '#7C3AED', mt: 0.2 }} />
                      <Typography variant="caption" sx={{ color: '#7C3AED' }}>{memory}</Typography>
                    </Stack>
                  )}
                  {visit && (
                    <Typography variant="caption" sx={{ color: 'success.main', display: 'block', mt: 0.5 }} data-testid={`beat-outlet-done-${rid}`}>
                      ✓ {visit.status === 'productive' ? `Order ${fmtINR(visit.order_amount)}` : visit.status === 'no_order' ? `No order — ${visit.no_order_reason}` : 'Marked closed/missed'}
                      {visit.collected_amount > 0 ? ` · collected ${fmtINR(visit.collected_amount)}` : ''}
                    </Typography>
                  )}
                </Box>
                {!visit && (
                  <Button data-testid={`beat-visit-btn-${rid}`} variant="contained" size="small" onClick={() => openCapture(rid)} sx={{ whiteSpace: 'nowrap' }}>
                    Visit
                  </Button>
                )}
              </Stack>
            </CardContent>
          </Card>
        )
      })}

      {!repId && (
        <Card><CardContent>
          <Typography variant="body1" sx={{ fontWeight: 600, mb: 0.5 }}>Select your name to start today&apos;s beat</Typography>
          <Typography variant="body2" color="text.secondary">Every visit, order and collection you log here updates the Command Center, Credit Desk and Retailer Intelligence instantly.</Typography>
        </CardContent></Card>
      )}

      <Dialog open={!!activeRetailer} onClose={() => setActiveRetailer(null)} fullScreen={fullScreen} fullWidth maxWidth="xs" data-testid="visit-capture-dialog">
        <DialogTitle>
          {activeRet?.name}
          <Typography variant="caption" color="text.secondary" component="div">
            {activeScore && activeScore.overdue > 0 ? `⚠ Collect ${fmtINR(activeScore.overdue)} overdue` : 'No overdue amount'}
          </Typography>
        </DialogTitle>
        <DialogContent>
          <ToggleButtonGroup fullWidth exclusive value={outcome} onChange={(_, v) => v && setOutcome(v)} sx={{ mb: 2 }} color="primary">
            <ToggleButton data-testid="outcome-productive" value="productive">Order</ToggleButton>
            <ToggleButton data-testid="outcome-no-order" value="no_order">No order</ToggleButton>
            <ToggleButton data-testid="outcome-missed" value="missed"><EventBusy sx={{ mr: 0.5, fontSize: 18 }} />Closed</ToggleButton>
          </ToggleButtonGroup>

          {outcome === 'productive' && (
            <TextField data-testid="order-amount-input" fullWidth type="number" label="Order value" value={orderAmount}
              onChange={e => setOrderAmount(e.target.value)} sx={{ mb: 2 }}
              InputProps={{ startAdornment: <InputAdornment position="start"><CurrencyRupee fontSize="small" /></InputAdornment> }} />
          )}

          {outcome === 'no_order' && (
            <TextField data-testid="no-order-reason-select" fullWidth select label="Reason" value={reason} onChange={e => setReason(e.target.value)} sx={{ mb: 2 }}>
              {NO_ORDER_REASONS.map(r => <MenuItem key={r} value={r}>{r}</MenuItem>)}
            </TextField>
          )}

          {outcome !== 'missed' && (
            <TextField data-testid="collection-amount-input" fullWidth type="number" label="Payment collected (optional)" value={collected}
              onChange={e => setCollected(e.target.value)} sx={{ mb: 2 }}
              InputProps={{ startAdornment: <InputAdornment position="start"><CurrencyRupee fontSize="small" /></InputAdornment> }} />
          )}

          <TextField data-testid="visit-note-input" fullWidth multiline minRows={2} label="Memory note (optional)"
            placeholder="Anything worth remembering about this shop..." value={note} onChange={e => setNote(e.target.value)} />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setActiveRetailer(null)}>Cancel</Button>
          <Button data-testid="save-visit-btn" variant="contained" onClick={save} disabled={saving || (outcome === 'productive' && !orderAmount)}>
            {saving ? 'Saving…' : 'Save visit'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}
