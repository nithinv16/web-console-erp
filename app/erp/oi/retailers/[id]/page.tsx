'use client'

import React, { useMemo, useState } from 'react'
import {
  Box, Card, CardContent, Grid, Typography, Stack, Chip, Divider, TextField,
  Button, LinearProgress, Table, TableHead, TableRow, TableCell, TableBody, Alert
} from '@mui/material'
import { Psychology } from '@mui/icons-material'
import { useParams, useRouter } from 'next/navigation'
import PageShell from '@/components/erp/PageShell'
import { useOiData, OiLoading, TrustRing, GradeChip, KpiCard } from '@/components/oi/OiWidgets'
import { computeTrustScores, dayDiff, fmtINR } from '@/lib/oi/scoring'
import { addCustomerNote } from '@/lib/oi/oi-data'
import { localDate } from '@/lib/services/print-document'

const typeColor: Record<string, string> = { Order: '#FF7D00', Invoice: '#3B82F6', Payment: '#10B981', Visit: '#7C3AED', 'Credit note': '#64748B' }

export default function Retailer360Page() {
  const { data, error, reload, sellerId } = useOiData()
  const router = useRouter()
  const params = useParams<{ id: string }>()
  const [noteText, setNoteText] = useState('')
  const [notes, setNotes] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)

  const view = useMemo(() => {
    if (!data) return null
    const retailer = data.retailers.find(r => r.id === params.id)
    if (!retailer) return null
    const score = computeTrustScores(data).find(s => s.retailer_id === retailer.id)!
    const sales = data.sales.filter(s => s.retailer_id === retailer.id)
    const payments = data.payments.filter(p => p.retailer_id === retailer.id)
    const visits = data.visits.filter(v => v.retailer_id === retailer.id)
    const recs = data.receivables.filter(r => r.retailer_id === retailer.id)
    const recById = new Map(recs.map(r => [r.id, r]))

    const timeline = [
      ...sales.map(s => ({
        date: s.date,
        type: s.source === 'app_order' ? 'Order' : s.amount < 0 ? 'Credit note' : 'Invoice',
        detail: s.source === 'app_order' ? `DukaaOn app order ${s.ref}: ${fmtINR(s.amount)}` : `${s.ref}: ${fmtINR(s.amount)}`,
      })),
      ...payments.map(p => {
        const inv = p.invoice_id ? recById.get(p.invoice_id) : undefined
        const late = inv ? dayDiff(p.date, inv.due_date) : null
        return {
          date: p.date, type: 'Payment',
          detail: `Received ${fmtINR(p.amount)} by ${p.method}${inv ? ` for ${inv.number}${late != null ? (late <= 1 ? ', on time' : `, ${late} days after due`) : ''}` : ''}`,
        }
      }),
      ...visits.map(v => ({
        date: v.date, type: 'Visit',
        detail: [v.order_id ? `Order booked ${fmtINR(v.order_amount)}` : v.outcome || 'Visit', v.purpose && `(${v.purpose})`, v.notes && `— ${v.notes}`].filter(Boolean).join(' '),
      })),
    ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 60)

    const openInvoices = recs.filter(i => i.balance > 0).sort((a, b) => a.due_date.localeCompare(b.due_date))
    return { retailer, score, timeline, openInvoices, sales }
  }, [data, params.id])

  if (!data) return <PageShell title="Customer" backPath="/erp/oi/retailers"><OiLoading error={error} onRetry={() => reload(true)} /></PageShell>
  if (!view) return <PageShell title="Customer not found" backPath="/erp/oi/retailers"><Typography>This customer does not exist or belongs to another account.</Typography></PageShell>
  const { retailer, score, timeline, openInvoices } = view
  const shownNotes = notes ?? retailer.notes
  const today = localDate()

  const saveNote = async () => {
    if (!noteText.trim()) return
    setSaving(true)
    setSaveError(null)
    try {
      setNotes(await addCustomerNote(sellerId, retailer.id, noteText))
      setNoteText('')
    } catch (e) {
      console.error('[OI Retailer] note save failed:', e)
      setSaveError('Could not save this note. Please retry.')
    } finally {
      setSaving(false)
    }
  }

  const breakdown: Array<[string, number | null]> = [
    ['Bills paid on time (40)', score.on_time_rate],
    ['Payment speed (20)', score.avg_delay_days == null ? null : Math.max(0, Math.round((1 - score.avg_delay_days / 30) * 100))],
    ['Weeks with an order, last 12 (20)', score.order_consistency],
    ['Credit headroom (10)', score.credit_utilization == null ? null : Math.max(0, 100 - Math.min(100, score.credit_utilization))],
    ['Nothing overdue (10)', score.score == null ? null : score.overdue > 0 ? 0 : 100],
  ]

  return (
    <PageShell
      title={retailer.name}
      backPath="/erp/oi/retailers"
      subtitle={[retailer.owner, retailer.area, retailer.phone, retailer.channel === 'app' ? 'DukaaOn app buyer' : 'Direct customer', retailer.since && `Customer since ${retailer.since}`].filter(Boolean).join(' · ')}
      actions={<Stack direction="row" spacing={2} alignItems="center"><TrustRing score={score.score} size={72} /><GradeChip grade={score.grade} /></Stack>}
    >
      <Box data-testid="retailer-360-page">
        <Grid container spacing={2} sx={{ mb: 3 }}>
          <Grid item xs={6} md={3}><KpiCard testId="r360-ontime" label="Bills paid on time" value={score.on_time_rate == null ? '—' : `${score.on_time_rate}%`} color="#10B981" sub={score.avg_delay_days == null ? 'No bill has fallen due yet' : `Avg ${score.avg_delay_days} days late`} /></Grid>
          <Grid item xs={6} md={3}><KpiCard testId="r360-business" label="Business (90 days)" value={fmtINR(score.total_business_90d)} color="#FF7D00" sub={`${score.orders_90d} orders/invoices${score.last_sale ? ` · last ${score.last_sale}` : ''}`} /></Grid>
          <Grid item xs={6} md={3}><KpiCard testId="r360-outstanding" label="Outstanding" value={fmtINR(score.outstanding)} color="#EF4444" sub={`${fmtINR(score.overdue)} overdue · ${score.open_invoices} open bills`} /></Grid>
          <Grid item xs={6} md={3}>
            <Card sx={{ height: '100%' }}>
              <CardContent sx={{ py: 2 }}>
                <Typography variant="body2" color="text.secondary">Credit limit used</Typography>
                {score.credit_utilization == null ? (
                  <>
                    <Typography variant="h5" sx={{ fontWeight: 700, my: 0.5 }}>No limit</Typography>
                    <Typography variant="caption" color="text.secondary">Set a credit limit on the customer to track it{retailer.payment_terms ? ` · terms: ${retailer.payment_terms}` : ''}</Typography>
                  </>
                ) : (
                  <>
                    <Typography variant="h5" sx={{ fontWeight: 700, my: 0.5 }}>{score.credit_utilization}%</Typography>
                    <LinearProgress variant="determinate" value={Math.min(100, score.credit_utilization)} color={score.credit_utilization > 90 ? 'error' : 'primary'} sx={{ height: 8, borderRadius: 4 }} />
                    <Typography variant="caption" color="text.secondary">{fmtINR(retailer.credit_limit)} limit{retailer.payment_terms ? ` · ${retailer.payment_terms}` : ''}</Typography>
                  </>
                )}
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        <Grid container spacing={2}>
          <Grid item xs={12} md={7}>
            <Card data-testid="business-memory-panel">
              <CardContent>
                <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 2 }}>
                  <Psychology color="primary" />
                  <Typography variant="h6">History</Typography>
                  <Typography variant="caption" color="text.secondary">orders, invoices, payments and visits (last 180 days)</Typography>
                </Stack>
                <Box data-testid="business-memory-timeline" sx={{ maxHeight: 480, overflow: 'auto' }}>
                  {timeline.length === 0 && <Typography variant="body2" color="text.secondary">No activity in the last 180 days.</Typography>}
                  {timeline.map((t, i) => (
                    <Box key={i} sx={{ display: 'flex', gap: 2, py: 1, alignItems: 'flex-start' }}>
                      <Typography variant="caption" color="text.secondary" sx={{ minWidth: 78 }}>{t.date}</Typography>
                      <Chip size="small" label={t.type} sx={{ minWidth: 84, bgcolor: typeColor[t.type] || '#64748B', color: '#fff' }} />
                      <Typography variant="body2">{t.detail}</Typography>
                    </Box>
                  ))}
                </Box>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} md={5}>
            <Card sx={{ mb: 2 }} data-testid="customer-notes-panel">
              <CardContent>
                <Typography variant="h6" sx={{ mb: 1 }}>Notes</Typography>
                <Stack direction="row" spacing={1} sx={{ mb: 1.5 }}>
                  <TextField data-testid="memory-note-input" size="small" fullWidth placeholder="Preferences, credit behaviour, opportunities…" value={noteText}
                    onChange={e => setNoteText(e.target.value)} inputProps={{ maxLength: 1000 }} />
                  <Button data-testid="save-memory-note-btn" variant="contained" onClick={saveNote} disabled={saving || !noteText.trim()}>{saving ? 'Saving…' : 'Add'}</Button>
                </Stack>
                {saveError && <Alert severity="error" sx={{ mb: 1 }} data-testid="note-save-error">{saveError}</Alert>}
                {shownNotes
                  ? <Typography variant="body2" sx={{ whiteSpace: 'pre-line', maxHeight: 220, overflow: 'auto' }}>{shownNotes}</Typography>
                  : <Typography variant="body2" color="text.secondary">No notes yet. Notes are saved on the customer record.</Typography>}
              </CardContent>
            </Card>

            <Card sx={{ mb: 2 }} data-testid="trust-breakdown">
              <CardContent>
                <Typography variant="h6" sx={{ mb: 1 }}>Trust score breakdown</Typography>
                {score.score == null && (
                  <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
                    No credit history yet: no invoice to this customer has fallen due. The score starts once one does.
                  </Typography>
                )}
                {breakdown.map(([label, val]) => (
                  <Box key={label} sx={{ mb: 1.5 }}>
                    <Stack direction="row" justifyContent="space-between">
                      <Typography variant="body2">{label}</Typography>
                      <Typography variant="body2" sx={{ fontWeight: 600 }}>{val == null ? 'n/a' : `${val}%`}</Typography>
                    </Stack>
                    <LinearProgress variant="determinate" value={val ?? 0} sx={{ height: 6, borderRadius: 3 }} />
                  </Box>
                ))}
                <Divider sx={{ my: 1 }} />
                <Typography variant="caption" color="text.secondary">
                  Weights are shared out over the parts that apply (credit headroom only counts when a limit is set).
                </Typography>
              </CardContent>
            </Card>

            <Card data-testid="open-invoices-panel">
              <CardContent>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1 }}>
                  <Typography variant="h6">Open invoices</Typography>
                  <Button size="small" onClick={() => router.push('/erp/accounting/invoices')}>Invoices</Button>
                </Stack>
                {openInvoices.length === 0 && <Typography variant="body2" color="text.secondary">No unpaid invoices.</Typography>}
                {openInvoices.length > 0 && (
                  <Table size="small">
                    <TableHead>
                      <TableRow><TableCell>Invoice</TableCell><TableCell>Due</TableCell><TableCell align="right">Balance</TableCell></TableRow>
                    </TableHead>
                    <TableBody>
                      {openInvoices.map(i => {
                        const overdue = i.due_date < today
                        return (
                          <TableRow key={i.id}>
                            <TableCell>{i.number}</TableCell>
                            <TableCell sx={{ color: overdue ? 'error.main' : 'inherit' }}>{i.due_date}{overdue ? ` (${dayDiff(today, i.due_date)}d late)` : ''}</TableCell>
                            <TableCell align="right">{fmtINR(i.balance)}</TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                )}
              </CardContent>
            </Card>
          </Grid>
        </Grid>
      </Box>
    </PageShell>
  )
}
