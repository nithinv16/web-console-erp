'use client'

import React, { useMemo, useState } from 'react'
import {
  Box, Card, CardContent, Grid, Typography, Stack, Chip, Divider, TextField,
  MenuItem, Button, LinearProgress, Table, TableHead, TableRow, TableCell, TableBody
} from '@mui/material'
import { ArrowBack, Psychology } from '@mui/icons-material'
import { useRouter, useParams } from 'next/navigation'
import { useOiData, PageHeader, LoadingGrid, TrustRing, GradeChip, KpiCard, DemoBanner } from '@/components/oi/OiWidgets'
import { computeTrustScores, fmtINR } from '@/lib/oi/scoring'
import { addMemoryNote } from '@/lib/oi/oi-api'

const tagColor: Record<string, string> = {
  preference: '#3B82F6', credit: '#EF4444', complaint: '#F59E0B', opportunity: '#10B981', general: '#64748B'
}

export default function Retailer360Page() {
  const data = useOiData()
  const router = useRouter()
  const params = useParams<{ id: string }>()
  const [noteText, setNoteText] = useState('')
  const [noteTag, setNoteTag] = useState('general')
  const [localNotes, setLocalNotes] = useState<any[]>([])

  const view = useMemo(() => {
    if (!data) return null
    const retailer = data.retailers.find(r => r.id === params.id)
    if (!retailer) return null
    const score = computeTrustScores(data).find(s => s.retailer_id === retailer.id)!
    const invoices = data.invoices.filter(i => i.retailer_id === retailer.id)
    const orders = data.orders.filter(o => o.retailer_id === retailer.id)
    const visits = data.visits.filter(v => v.retailer_id === retailer.id)
    const memories = data.memories.filter(m => m.retailer_id === retailer.id)
    const schemes = data.schemes.filter(s => s.participating_ids.includes(retailer.id))

    const timeline = [
      ...orders.map(o => ({ date: o.date, type: 'Order', detail: `Ordered ${fmtINR(o.amount)} (${o.items} items)` })),
      ...invoices.filter(i => i.paid_date).map(i => {
        const delay = Math.round((new Date(i.paid_date!).getTime() - new Date(i.due_date).getTime()) / 86400000)
        return { date: i.paid_date!, type: 'Payment', detail: `Paid ${fmtINR(i.amount)} — ${delay <= 1 ? 'on time' : `${delay} days late`}` }
      }),
      ...visits.map(v => ({
        date: v.date, type: 'Visit',
        detail: v.status === 'productive' ? `Rep visit — booked ${fmtINR(v.order_amount)}${v.collected_amount ? `, collected ${fmtINR(v.collected_amount)}` : ''}`
          : v.status === 'no_order' ? `Rep visit — no order (${v.no_order_reason})` : 'Planned visit missed'
      })),
      ...memories.map(m => ({ date: m.date, type: 'Note', detail: `${m.note} — ${m.author}`, tag: m.tag })),
      ...schemes.map(s => ({ date: s.start_date, type: 'Scheme', detail: `Enrolled in "${s.name}"` }))
    ].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 40)

    const openInvoices = invoices.filter(i => !i.paid_date).sort((a, b) => a.due_date.localeCompare(b.due_date))
    return { retailer, score, timeline, openInvoices, memories, orders }
  }, [data, params.id])

  if (!data) return <LoadingGrid />
  if (!view) return <Typography sx={{ p: 3 }}>Retailer not found.</Typography>
  const { retailer, score, timeline, openInvoices } = view

  const saveNote = async () => {
    if (!noteText.trim()) return
    const rec = await addMemoryNote(retailer.id, noteText.trim(), noteTag, 'Console User')
    setLocalNotes(prev => [{ date: rec.date, type: 'Note', detail: `${rec.note} — ${rec.author}`, tag: rec.tag }, ...prev])
    setNoteText('')
  }

  return (
    <Box data-testid="retailer-360-page">
      <DemoBanner source={data.source} />
      <Button data-testid="back-to-retailers-btn" startIcon={<ArrowBack />} onClick={() => router.push('/erp/oi/retailers')} sx={{ mb: 1 }}>Retailer Intelligence</Button>
      <PageHeader
        title={retailer.name}
        subtitle={`${retailer.owner} · ${retailer.area} · ${retailer.phone} · Partner since ${retailer.since}`}
        action={<Stack direction="row" spacing={2} alignItems="center"><TrustRing score={score.score} size={72} /><GradeChip grade={score.grade} /></Stack>}
      />

      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={6} md={3}><KpiCard testId="r360-ontime" label="On-time payment rate" value={`${score.on_time_rate}%`} color="#10B981" sub={`Avg delay ${score.avg_delay_days} days`} /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="r360-business" label="Business (90 days)" value={fmtINR(score.total_business_90d)} color="#FF7D00" sub={`${view.orders.length} orders`} /></Grid>
        <Grid item xs={6} md={3}><KpiCard testId="r360-outstanding" label="Outstanding" value={fmtINR(score.outstanding)} color="#EF4444" sub={`${fmtINR(score.overdue)} overdue · ${score.open_invoices} open bills`} /></Grid>
        <Grid item xs={6} md={3}>
          <Card sx={{ height: '100%', borderLeft: '4px solid #3B82F6' }}>
            <CardContent sx={{ py: 2 }}>
              <Typography variant="body2" color="text.secondary">Credit limit utilisation</Typography>
              <Typography variant="h5" sx={{ fontWeight: 700, my: 0.5 }}>{score.credit_utilization}%</Typography>
              <LinearProgress variant="determinate" value={Math.min(100, score.credit_utilization)} color={score.credit_utilization > 90 ? 'error' : 'primary'} sx={{ height: 8, borderRadius: 4 }} />
              <Typography variant="caption" color="text.secondary">{fmtINR(retailer.credit_limit)} limit · {retailer.credit_days} days terms</Typography>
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
                <Typography variant="h6">Business Memory</Typography>
                <Typography variant="caption" color="text.secondary">— everything your business knows about this retailer</Typography>
              </Stack>

              <Stack direction="row" spacing={1} sx={{ mb: 2 }}>
                <TextField data-testid="memory-note-input" size="small" fullWidth placeholder="Add a memory note (preferences, credit behavior, opportunities...)" value={noteText} onChange={e => setNoteText(e.target.value)} />
                <TextField data-testid="memory-tag-select" size="small" select value={noteTag} onChange={e => setNoteTag(e.target.value)} sx={{ minWidth: 140 }}>
                  {Object.keys(tagColor).map(t => <MenuItem key={t} value={t}>{t}</MenuItem>)}
                </TextField>
                <Button data-testid="save-memory-note-btn" variant="contained" onClick={saveNote}>Save</Button>
              </Stack>

              <Box data-testid="business-memory-timeline" sx={{ maxHeight: 480, overflow: 'auto' }}>
                {[...localNotes, ...timeline].map((t: any, i) => (
                  <Box key={i} sx={{ display: 'flex', gap: 2, py: 1 }}>
                    <Typography variant="caption" color="text.secondary" sx={{ minWidth: 78 }}>{t.date}</Typography>
                    <Chip size="small" label={t.type} sx={{ minWidth: 72, bgcolor: t.tag ? tagColor[t.tag] : '#eee', color: t.tag ? '#fff' : 'inherit' }} />
                    <Typography variant="body2">{t.detail}</Typography>
                  </Box>
                ))}
              </Box>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={5}>
          <Card sx={{ mb: 2 }} data-testid="trust-breakdown">
            <CardContent>
              <Typography variant="h6" sx={{ mb: 1 }}>Trust Score Breakdown</Typography>
              {[
                ['On-time payments (40%)', score.on_time_rate],
                ['Payment speed (20%)', Math.max(0, Math.round((1 - score.avg_delay_days / 30) * 100))],
                ['Order consistency (20%)', score.order_consistency],
                ['Credit headroom (10%)', Math.max(0, 100 - score.credit_utilization)],
                ['No overdue bonus (10%)', score.overdue > 0 ? 0 : 100]
              ].map(([label, val]) => (
                <Box key={label as string} sx={{ mb: 1.5 }}>
                  <Stack direction="row" justifyContent="space-between">
                    <Typography variant="body2">{label}</Typography>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{val}%</Typography>
                  </Stack>
                  <LinearProgress variant="determinate" value={Number(val)} sx={{ height: 6, borderRadius: 3 }} />
                </Box>
              ))}
              <Divider sx={{ my: 1 }} />
              <Typography variant="caption" color="text.secondary">
                Measured from actual payment and ordering behavior over the last 90 days. Not a rating.
              </Typography>
            </CardContent>
          </Card>

          <Card data-testid="open-invoices-panel">
            <CardContent>
              <Typography variant="h6" sx={{ mb: 1 }}>Open Invoices</Typography>
              {openInvoices.length === 0 && <Typography variant="body2" color="text.secondary">No open invoices. Fully settled.</Typography>}
              {openInvoices.length > 0 && (
                <Table size="small">
                  <TableHead>
                    <TableRow><TableCell>Invoice</TableCell><TableCell>Due</TableCell><TableCell align="right">Amount</TableCell></TableRow>
                  </TableHead>
                  <TableBody>
                    {openInvoices.map(i => {
                      const overdue = new Date(i.due_date) < new Date()
                      return (
                        <TableRow key={i.id}>
                          <TableCell>{i.id}</TableCell>
                          <TableCell sx={{ color: overdue ? 'error.main' : 'inherit' }}>{i.due_date}{overdue ? ' ⚠' : ''}</TableCell>
                          <TableCell align="right">{fmtINR(i.amount)}</TableCell>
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
  )
}
