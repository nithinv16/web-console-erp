'use client'
/**
 * Collections: who owes what by days past due, promises and disputes, statements,
 * one-click collection, and WhatsApp payment reminders (manual and scheduled).
 * 20261227000000_statements_and_reminders.sql + the payment-reminders edge function.
 */
import { useEffect, useMemo, useState } from 'react'
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  Grid, IconButton, InputAdornment, LinearProgress, Menu, MenuItem, Switch, Table, TableBody, TableCell, TableContainer,
  TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material'
import { MoreVert, Search } from '@mui/icons-material'
import { toast } from 'react-hot-toast'
import PageShell from '@/components/erp/PageShell'
import { useAuth } from '@/contexts/AuthContext'
import RecordCollectionDialog from '@/components/erp/RecordCollectionDialog'
import CustomerStatementDialog from '@/components/erp/CustomerStatementDialog'
import {
  fetchAgeing, getReminderSettings, listReminders, saveCollectionNote, saveReminderSettings, sendReminderNow,
  setReminderOptOut, whatsappShareLink, type AgeingRow, type ReminderRow, type ReminderSettings,
} from '@/lib/repositories/collections'
import { localDate } from '@/lib/services/print-document'

const money = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
const fmt = (d: string | null) => (d ? new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }) : '—')
const STATUS_COLOR: Record<string, any> = { sent: 'success', queued: 'info', sending: 'info', failed: 'error', unknown: 'warning', suppressed: 'default', cancelled: 'default' }

export default function CollectionsPage() {
  const { user, sellerDetails } = useAuth()
  const sellerId = user?.id || ''
  const [rows, setRows] = useState<AgeingRow[]>([])
  const [reminders, setReminders] = useState<ReminderRow[]>([])
  const [settings, setSettings] = useState<ReminderSettings | null>(null)
  const [daysText, setDaysText] = useState('1, 7, 15, 30')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [bucket, setBucket] = useState('')
  const [statementFor, setStatementFor] = useState<string | null>(null)
  const [collectFor, setCollectFor] = useState<AgeingRow | null>(null)
  const [noteFor, setNoteFor] = useState<{ row: AgeingRow; kind: 'promise' | 'dispute' } | null>(null)
  const [noteText, setNoteText] = useState('')
  const [noteAmount, setNoteAmount] = useState('')
  const [noteDate, setNoteDate] = useState('')
  const [menu, setMenu] = useState<{ el: HTMLElement; row: AgeingRow } | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  const load = async () => {
    if (!sellerId) return
    setLoading(true)
    try {
      const [a, r, s] = await Promise.all([fetchAgeing(sellerId), listReminders(sellerId, 50), getReminderSettings(sellerId)])
      setRows(a)
      setReminders(r)
      setSettings(s)
      setDaysText(s.after_due_days.join(', '))
      setError(null)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [sellerId]) // eslint-disable-line react-hooks/exhaustive-deps

  const shown = useMemo(() => rows
    .filter((r) => !search.trim() || `${r.customer_name} ${r.phone || ''}`.toLowerCase().includes(search.trim().toLowerCase()))
    .filter((r) => !bucket || (bucket === 'overdue' ? r.total - r.not_due > 0.004 : bucket === '90' ? r.d90_plus > 0 : bucket === 'broken' ? r.promise_broken : bucket === 'disputed' ? r.disputed : true))
    .sort((a, b) => (b.total - b.not_due) - (a.total - a.not_due) || b.total - a.total), [rows, search, bucket])

  const kpi = useMemo(() => ({
    total: rows.reduce((s, r) => s + r.total, 0),
    overdue: rows.reduce((s, r) => s + r.total - r.not_due, 0),
    over90: rows.reduce((s, r) => s + r.d90_plus, 0),
    broken: rows.filter((r) => r.promise_broken).length,
  }), [rows])

  const remind = async (r: AgeingRow) => {
    setBusy(r.customer_id)
    try {
      const out = await sendReminderNow(sellerId, r.customer_id)
      toast.success(out.message)
      load()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setBusy(null)
    }
  }

  const shareOwn = (r: AgeingRow) => {
    const overdue = r.total - r.not_due
    const text = `Dear ${r.customer_name}, this is a reminder from ${sellerDetails?.business_name || 'us'}. `
      + `You have ${money(r.total)} due on ${r.bills} bill${r.bills === 1 ? '' : 's'}`
      + (overdue > 0.004 ? `, of which ${money(overdue)} is past the due date` : '') + '. Please pay at the earliest. Thank you.'
    window.open(whatsappShareLink(r.phone, text), '_blank', 'noopener')
  }

  const saveSettings = async (next: ReminderSettings) => {
    try {
      await saveReminderSettings(sellerId, next)
      setSettings(next)
      toast.success(next.enabled ? 'Automatic reminders are on' : 'Automatic reminders are off')
    } catch (e: any) {
      toast.error(e.message)
    }
  }

  const saveNote = async () => {
    if (!noteFor) return
    try {
      await saveCollectionNote(sellerId, noteFor.row.customer_id, {
        kind: noteFor.kind, note: noteText.trim() || null,
        amount: noteAmount ? Number(noteAmount) : null, promiseDate: noteFor.kind === 'promise' ? noteDate : null,
      })
      toast.success(noteFor.kind === 'promise' ? 'Promise saved. Reminders pause until that date.' : 'Dispute saved. Reminders pause until it is resolved.')
      setNoteFor(null)
      load()
    } catch (e: any) {
      toast.error(e.message)
    }
  }

  return (
    <PageShell
      title="Collections"
      subtitle="Who owes what by days past due. Send a statement or a WhatsApp reminder, record promises, and collect."
      actions={<Button variant="contained" onClick={() => setCollectFor({ customer_id: '', customer_name: '' } as AgeingRow)}>Record collection</Button>}
    >
      <Grid container spacing={2} sx={{ mb: 2 }}>
        {[['Outstanding', money(kpi.total)], ['Past due', money(kpi.overdue)], ['Over 90 days', money(kpi.over90)], ['Broken promises', kpi.broken]].map(([k, v]) => (
          <Grid item xs={6} md={3} key={String(k)}><Card><CardContent><Typography color="text.secondary">{k}</Typography><Typography variant="h5">{v}</Typography></CardContent></Card></Grid>
        ))}
      </Grid>

      {settings && (
        <Card sx={{ mb: 2 }}>
          <CardContent sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', alignItems: 'center' }}>
            <FormControlLabel control={<Switch checked={settings.enabled} onChange={(e) => {
              const days = daysText.split(/[\s,]+/).map(Number).filter((d) => Number.isInteger(d) && d >= 0)
              saveSettings({ ...settings, enabled: e.target.checked, after_due_days: days })
            }} />} label="Automatic WhatsApp reminders" />
            <TextField size="small" label="Days after the due date" value={daysText} onChange={(e) => setDaysText(e.target.value)} sx={{ width: 200 }}
              helperText="e.g. 1, 7, 15, 30" />
            <TextField size="small" type="number" label="Days before the due date" value={settings.before_due_days ?? ''} sx={{ width: 170 }}
              onChange={(e) => setSettings({ ...settings, before_due_days: e.target.value ? Number(e.target.value) : null })} helperText="Optional" />
            <TextField size="small" type="number" label="Only if at least" value={settings.min_amount} sx={{ width: 150 }}
              InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
              onChange={(e) => setSettings({ ...settings, min_amount: Number(e.target.value) || 1 })} />
            <Button size="small" variant="outlined" onClick={() => saveSettings({
              ...settings, after_due_days: daysText.split(/[\s,]+/).map(Number).filter((d) => Number.isInteger(d) && d >= 0),
            })}>Save</Button>
            <Typography variant="caption" color="text.secondary" sx={{ flexBasis: '100%' }}>
              Sent from DukaaOn&apos;s WhatsApp between 9 am and 8 pm, at most one a day per customer. Skipped when the customer has paid,
              opted out, disputes the amount or promised to pay by a date still to come.
            </Typography>
          </CardContent>
        </Card>
      )}

      <Card sx={{ mb: 2 }}>
        <CardContent sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <TextField size="small" placeholder="Search customer or phone" value={search} onChange={(e) => setSearch(e.target.value)}
            InputProps={{ startAdornment: <InputAdornment position="start"><Search /></InputAdornment> }} sx={{ minWidth: 260 }} />
          <TextField select size="small" label="Show" value={bucket} onChange={(e) => setBucket(e.target.value)} sx={{ minWidth: 180 }}>
            <MenuItem value="">Everyone who owes</MenuItem>
            <MenuItem value="overdue">Past due</MenuItem>
            <MenuItem value="90">Over 90 days</MenuItem>
            <MenuItem value="broken">Broken promises</MenuItem>
            <MenuItem value="disputed">Disputed</MenuItem>
          </TextField>
        </CardContent>
      </Card>

      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={load}>Retry</Button>}>{error}</Alert>}
      {!loading && !error && rows.length === 0 && <Alert severity="success">Nobody owes you anything on issued bills.</Alert>}

      {shown.length > 0 && (
        <Card sx={{ mb: 2 }}>
          <TableContainer>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Customer</TableCell><TableCell align="right">Owes</TableCell><TableCell align="right">Not due</TableCell>
                  <TableCell align="right">1–30</TableCell><TableCell align="right">31–60</TableCell><TableCell align="right">61–90</TableCell>
                  <TableCell align="right">90+</TableCell><TableCell>Follow-up</TableCell><TableCell>Last reminder</TableCell><TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {shown.map((r) => (
                  <TableRow key={r.customer_id} hover>
                    <TableCell>
                      <Typography variant="body2" fontWeight={600}>{r.customer_name}</Typography>
                      <Typography variant="caption" color="text.secondary">{r.phone || 'no phone'} · {r.bills} bill{r.bills === 1 ? '' : 's'}{r.oldest_days > 0 ? ` · oldest ${r.oldest_days} days late` : ''}</Typography>
                    </TableCell>
                    <TableCell align="right"><b>{money(r.total)}</b></TableCell>
                    <TableCell align="right">{r.not_due ? money(r.not_due) : '—'}</TableCell>
                    <TableCell align="right">{r.d1_30 ? money(r.d1_30) : '—'}</TableCell>
                    <TableCell align="right">{r.d31_60 ? money(r.d31_60) : '—'}</TableCell>
                    <TableCell align="right">{r.d61_90 ? money(r.d61_90) : '—'}</TableCell>
                    <TableCell align="right" sx={{ color: r.d90_plus ? 'error.main' : undefined }}>{r.d90_plus ? money(r.d90_plus) : '—'}</TableCell>
                    <TableCell>
                      {r.promise_date && <Chip size="small" color={r.promise_broken ? 'error' : 'info'} label={`${r.promise_broken ? 'Promise missed' : 'Promised'} ${fmt(r.promise_date)}`} sx={{ mr: 0.5 }} />}
                      {r.disputed && <Chip size="small" color="warning" label="Disputed" sx={{ mr: 0.5 }} />}
                      {r.opted_out && <Chip size="small" label="No reminders" />}
                    </TableCell>
                    <TableCell>
                      {r.last_reminder_at ? <Chip size="small" variant="outlined" color={STATUS_COLOR[r.last_reminder_status || ''] || 'default'} label={`${r.last_reminder_status} ${fmt(r.last_reminder_at)}`} /> : '—'}
                    </TableCell>
                    <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                      <Button size="small" onClick={() => setCollectFor(r)}>Collect</Button>
                      <Tooltip title={r.opted_out ? 'This customer asked for no reminders' : r.disputed ? 'Resolve the dispute first' : 'Send a WhatsApp reminder from DukaaOn'}>
                        <span><Button size="small" disabled={busy === r.customer_id || r.opted_out || r.disputed || !r.phone} onClick={() => remind(r)}>Remind</Button></span>
                      </Tooltip>
                      <IconButton size="small" aria-label="More actions" onClick={(e) => setMenu({ el: e.currentTarget, row: r })}><MoreVert fontSize="small" /></IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>
        </Card>
      )}

      {reminders.length > 0 && (
        <Card>
          <CardContent>
            <Typography variant="h6" sx={{ mb: 1 }}>Reminders</Typography>
            <Table size="small">
              <TableHead><TableRow><TableCell>When</TableCell><TableCell>Customer</TableCell><TableCell>How</TableCell><TableCell align="right">Due then</TableCell><TableCell>Status</TableCell><TableCell>Why</TableCell></TableRow></TableHead>
              <TableBody>
                {reminders.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>{new Date(m.sent_at || m.queued_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</TableCell>
                    <TableCell>{m.customer_name}</TableCell>
                    <TableCell>{m.trigger === 'manual' ? 'Sent by you' : 'Automatic'}</TableCell>
                    <TableCell align="right">{m.amount_due != null ? money(m.amount_due) : '—'}</TableCell>
                    <TableCell><Chip size="small" color={STATUS_COLOR[m.status] || 'default'} label={m.status} /></TableCell>
                    <TableCell><Typography variant="caption">{m.reason || ''}</Typography></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      <Menu anchorEl={menu?.el} open={!!menu} onClose={() => setMenu(null)}>
        <MenuItem onClick={() => { setStatementFor(menu!.row.customer_id); setMenu(null) }}>Statement</MenuItem>
        <MenuItem disabled={!menu?.row.phone} onClick={() => { shareOwn(menu!.row); setMenu(null) }}>Share on my WhatsApp</MenuItem>
        <MenuItem onClick={() => { setNoteFor({ row: menu!.row, kind: 'promise' }); setNoteText(''); setNoteAmount(''); setNoteDate(localDate()); setMenu(null) }}>Record promise to pay</MenuItem>
        <MenuItem onClick={() => { setNoteFor({ row: menu!.row, kind: 'dispute' }); setNoteText(''); setNoteAmount(''); setMenu(null) }}>Record dispute</MenuItem>
        <MenuItem onClick={async () => {
          const r = menu!.row
          setMenu(null)
          try { await setReminderOptOut(sellerId, r.customer_id, !r.opted_out); toast.success(r.opted_out ? 'Reminders on for this customer' : 'No more reminders to this customer'); load() } catch (e: any) { toast.error(e.message) }
        }}>{menu?.row.opted_out ? 'Allow reminders again' : 'Stop reminders to this customer'}</MenuItem>
      </Menu>

      <Dialog open={!!noteFor} onClose={() => setNoteFor(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{noteFor?.kind === 'promise' ? 'Promise to pay' : 'Dispute'}: {noteFor?.row.customer_name}</DialogTitle>
        <DialogContent>
          {noteFor?.kind === 'promise' && (
            <Box sx={{ display: 'flex', gap: 1.5, mt: 1, mb: 1.5 }}>
              <TextField type="date" label="Will pay by" InputLabelProps={{ shrink: true }} value={noteDate} onChange={(e) => setNoteDate(e.target.value)} />
              <TextField type="number" label="Amount (optional)" value={noteAmount} onChange={(e) => setNoteAmount(e.target.value)} />
            </Box>
          )}
          <TextField fullWidth multiline minRows={2} label={noteFor?.kind === 'dispute' ? 'What is disputed' : 'Note (optional)'} value={noteText}
            onChange={(e) => setNoteText(e.target.value)} sx={{ mt: noteFor?.kind === 'dispute' ? 1 : 0 }} />
          <Typography variant="caption" color="text.secondary">
            {noteFor?.kind === 'promise' ? 'Reminders pause until this date. If it passes unpaid, the promise shows as missed.' : 'Reminders pause until you resolve the dispute.'}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setNoteFor(null)}>Cancel</Button>
          <Button variant="contained" onClick={saveNote}>Save</Button>
        </DialogActions>
      </Dialog>

      <CustomerStatementDialog open={!!statementFor} customerId={statementFor} onClose={() => setStatementFor(null)} />
      <RecordCollectionDialog
        open={!!collectFor}
        customerId={collectFor?.customer_id || null}
        customerName={collectFor?.customer_name || null}
        onClose={() => setCollectFor(null)}
        onSaved={() => load()}
      />
    </PageShell>
  )
}
