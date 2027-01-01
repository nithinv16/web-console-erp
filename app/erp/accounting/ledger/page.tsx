'use client'
/**
 * Accounting → Ledger & period close (F15): trial balance for a period (opening, debits,
 * credits, closing by account), drill into an account down to the bill, payment, expense
 * or stock movement, the exceptions that block a clean close, and closing / reopening a
 * month. 20270106000000_general_ledger.sql; data in lib/repositories/ledger.ts.
 */
import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Drawer, IconButton, LinearProgress,
  MenuItem, Stack, Tab, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material'
import { Close } from '@mui/icons-material'
import { toast } from 'react-hot-toast'
import PageShell from '@/components/erp/PageShell'
import { useAuth } from '@/contexts/AuthContext'
import { buildCsv } from '@/lib/utils/csv'
import {
  EXCEPTION_LABEL, GlException, JournalLineInput, LedgerLine, POSTING_MATRIX, Reconciliation, SOURCE_LABEL, TbRow,
  accountLedger, closePeriod, decideCorrection, explainException, exportLines, listAccounts, listCorrections, periodHistory,
  postManualJournal, proposeCorrection, reconcile, reopenPeriod, reviewMapping, sourceLink, startBooks,
} from '@/lib/repositories/ledger'
import { newRequestId } from '@/lib/services/erp-rpc'

const money = (v: number | null | undefined) =>
  v == null ? '—' : `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const signed = (v: number) => (v === 0 ? '—' : v > 0 ? `${money(v)} Dr` : `${money(-v)} Cr`)
const ist = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10)
const monthStart = (iso: string) => `${iso.slice(0, 7)}-01`
const monthEnd = (iso: string) => {
  const [y, m] = iso.slice(0, 7).split('-').map(Number)
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10)
}
const lastMonth = () => {
  const d = new Date(`${monthStart(ist())}T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() - 1)
  return d.toISOString().slice(0, 10)
}
const monthLabel = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })
const TYPE_ORDER = ['asset', 'liability', 'equity', 'income', 'expense']
const TYPE_LABEL: Record<string, string> = { asset: 'Assets', liability: 'Liabilities', equity: 'Equity', income: 'Income', expense: 'Expenses' }

type Account = { id: string; code: string; name: string; type: string; role: string | null; is_active: boolean }

export default function LedgerPage() {
  const router = useRouter()
  const { user } = useAuth()
  const sellerId = user?.id || ''
  // Set in the browser: the page is pre-rendered at build time, when "last month" was another month.
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  useEffect(() => { setFrom(lastMonth()); setTo(monthEnd(lastMonth())) }, [])
  const [rec, setRec] = useState<Reconciliation | null>(null)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [corrections, setCorrections] = useState<any[]>([])
  const [history, setHistory] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<'tb' | 'exceptions' | 'corrections' | 'mapping'>('tb')
  const [drill, setDrill] = useState<{ account: TbRow; party: string | null; data: Awaited<ReturnType<typeof accountLedger>> | null } | null>(null)
  const [explain, setExplain] = useState<{ x: GlException; text: string; who: string } | null>(null)
  const [closing, setClosing] = useState<{ month: string; note: string } | null>(null)
  const [reopening, setReopening] = useState<{ month: string; reason: string } | null>(null)
  const [journal, setJournal] = useState<{ mode: 'manual' | 'correction'; journalId?: string; label?: string; date: string; memo: string; lines: (JournalLineInput & { key: number })[] } | null>(null)
  const [reviewer, setReviewer] = useState('')
  const [syncLeft, setSyncLeft] = useState<number | null>(null)
  const [starting, setStarting] = useState<{ month: string; reason: string } | null>(null)

  const load = useCallback(async () => {
    if (!sellerId || !from || !to) return
    setLoading(true)
    try {
      const r = await reconcile(sellerId, from, to, setSyncLeft)
      setSyncLeft(null)
      setRec(r)
      const [a, c, h] = await Promise.all([listAccounts(sellerId), listCorrections(sellerId), periodHistory(sellerId)])
      setAccounts(a)
      setCorrections(c)
      setHistory(h)
      setError(null)
    } catch (e: any) {
      setError(e?.message || 'Could not reconcile')
    } finally {
      setSyncLeft(null)
      setLoading(false)
    }
  }, [sellerId, from, to])
  useEffect(() => { void load() }, [load])

  const act = async (fn: () => Promise<unknown>, done?: string) => {
    setBusy(true)
    setError(null)
    try {
      await fn()
      if (done) toast.success(done)
      await load()
      return true
    } catch (e: any) {
      setError(e?.message || 'That did not work')
      return false
    } finally {
      setBusy(false)
    }
  }

  const openDrill = async (account: TbRow, party: string | null = null) => {
    setDrill({ account, party, data: null })
    try {
      setDrill({ account, party, data: await accountLedger(sellerId, account.account_id, from, to, party) })
    } catch (e: any) {
      setError(e?.message || 'Could not load the account')
      setDrill(null)
    }
  }

  const grouped = useMemo(() => {
    const rows = rec?.trial_balance || []
    return TYPE_ORDER.map((t) => ({ type: t, rows: rows.filter((r) => r.type === t) })).filter((g) => g.rows.length)
  }, [rec])
  const open = (rec?.exceptions || []).filter((x) => x.status === 'open')
  const singleMonth = !!from && !!to && monthStart(from) === from && monthEnd(from) === to
  const thisPeriod = rec?.periods.find((p) => p.period === from)
  const ended = to < ist()
  const exportCsv = async () => {
    try {
      const rows = await exportLines(sellerId, from, to)
      const header = ['Date', 'Account code', 'Account', 'Debit', 'Credit', 'Party type', 'Party id', 'Source', 'Source id', 'Version', 'Status', 'Reference', 'Memo', 'Reverses', 'Corrects', 'Posted at']
      const body = rows.map((r: any) => [r.journal_date, r.account?.code, r.account?.name, r.debit, r.credit, r.party_type, r.party_id, r.source_type,
        r.source_id, r.version, r.status, r.reference, r.memo, r.reverses_journal_id, r.corrects_journal_id, r.posted_at])
      const tbRows = (rec?.trial_balance || []).map((a) => [a.code, a.name, a.type, a.opening, a.debit, a.credit, a.closing])
      const csv = buildCsv([['Trial balance', from, to], ['Code', 'Account', 'Type', 'Opening', 'Debit', 'Credit', 'Closing'], ...tbRows, [], header, ...body], { bom: true })
      const a = document.createElement('a')
      a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
      a.download = `ledger_${from}_${to}.csv`
      a.click()
      URL.revokeObjectURL(a.href)
    } catch (e: any) {
      setError(e?.message || 'Could not export')
    }
  }

  const saveJournal = async () => {
    if (!journal) return
    const lines = journal.lines.filter((l) => l.account_id && (Number(l.debit) > 0 || Number(l.credit) > 0))
      .map((l) => ({ account_id: l.account_id, debit: Number(l.debit) || undefined, credit: Number(l.credit) || undefined, memo: l.memo }))
    const dr = lines.reduce((s, l) => s + (l.debit || 0), 0), cr = lines.reduce((s, l) => s + (l.credit || 0), 0)
    if (lines.length < 2) return setError('Add at least two lines')
    if (Math.abs(dr - cr) > 0.004) return setError(`Debits ${money(dr)} and credits ${money(cr)} must be equal`)
    const ok = await act(() => journal.mode === 'manual'
      ? postManualJournal(sellerId, journal.date, journal.memo, lines, newRequestId('gl_manual'))
      : proposeCorrection(sellerId, journal.journalId!, journal.memo, lines),
    journal.mode === 'manual' ? 'Journal posted' : 'Correction proposed: approve it to post')
    if (ok) setJournal(null)
  }

  return (
    <PageShell
      title="Ledger & period close"
      subtitle="The books are built from your bills, payments, expenses and stock movements. Reconcile a month, explain or fix what does not agree, then close it so nothing dated in it can change."
      actions={(
        <Stack direction="row" spacing={1}>
          <Button variant="outlined" onClick={exportCsv} disabled={!rec}>Export</Button>
          <Button variant="outlined" onClick={() => setJournal({ mode: 'manual', date: ist(), memo: '', lines: [{ key: 1, account_id: '' }, { key: 2, account_id: '' }] })}>Journal entry</Button>
        </Stack>
      )}>
      <Card sx={{ mb: 2 }}>
        <CardContent sx={{ '& .MuiButton-root': { whiteSpace: 'nowrap', flexShrink: 0 } }}>
          <Stack direction={{ xs: 'column', md: 'row' }} spacing={2} alignItems={{ md: 'center' }} flexWrap="wrap" useFlexGap>
            <TextField type="month" size="small" label="Month" value={from.slice(0, 7)} InputLabelProps={{ shrink: true }}
              onChange={(e) => { if (e.target.value) { const m = `${e.target.value}-01`; setFrom(m); setTo(monthEnd(m)) } }} />
            <TextField type="date" size="small" label="From" value={from} onChange={(e) => setFrom(e.target.value)} InputLabelProps={{ shrink: true }} />
            <TextField type="date" size="small" label="To" value={to} onChange={(e) => setTo(e.target.value)} InputLabelProps={{ shrink: true }} />
            <Button onClick={() => void load()} disabled={loading}>Reconcile again</Button>
            <Box sx={{ flexGrow: 1 }} />
            {rec?.periods.map((p) => (
              <Chip key={p.period} color={p.status === 'closed' ? 'success' : 'default'} label={`${monthLabel(p.period)}: ${p.status === 'closed' ? 'closed' : 'open'}`} />
            ))}
            {singleMonth && thisPeriod?.status !== 'closed' && (
              <Tooltip title={!ended ? 'A month can be closed after it ends' : ''}>
                <span><Button variant="contained" disabled={busy || !ended} onClick={() => setClosing({ month: from, note: '' })}>Close {monthLabel(from)}</Button></span>
              </Tooltip>
            )}
            {singleMonth && thisPeriod?.status === 'closed' && (
              <Button color="warning" variant="outlined" disabled={busy} onClick={() => setReopening({ month: from, reason: '' })}>Reopen</Button>
            )}
          </Stack>
        </CardContent>
      </Card>
      {(loading || busy) && <LinearProgress sx={{ mb: 1 }} />}
      {syncLeft != null && (
        <Alert severity="info" sx={{ mb: 2 }}>Bringing your documents into the books for the first time: {syncLeft.toLocaleString('en-IN')} left…</Alert>
      )}
      {rec && history.length === 0 && !rec.books_start && (
        <Alert severity="info" sx={{ mb: 2, '& .MuiAlert-action': { alignItems: 'center', '& .MuiButton-root': { whiteSpace: 'nowrap' } } }}
          action={<Button color="inherit" size="small" disabled={busy || !rec.mapping_reviewed_at} onClick={() => setStarting({ month: monthStart(ist()), reason: '' })}>Start the books</Button>}>
          Start the books from a month: stock already on hand comes in as opening stock, and every earlier month is closed together, as it stands
          (so older records need not be reconciled month by month). Months then close in order.{!rec.mapping_reviewed_at ? ' Review the account mapping first.' : ''}
        </Alert>
      )}
      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}
      {rec && !rec.mapping_reviewed_at && (
        <Alert severity="warning" sx={{ mb: 2 }} action={<Button color="inherit" size="small" onClick={() => setTab('mapping')}>Review</Button>}>
          Have the account mapping reviewed (by you or your accountant) before the first close.
        </Alert>
      )}
      {rec && (
        <Alert severity={rec.blocking_open ? 'warning' : 'success'} sx={{ mb: 2 }}>
          Debits {money(rec.total_debit)} · credits {money(rec.total_credit)}{rec.total_debit === rec.total_credit ? ' (balanced)' : ' (NOT balanced)'}.{' '}
          {rec.blocking_open ? `${rec.blocking_open} exception(s) to fix or explain before closing.` : 'Nothing blocks closing.'}
        </Alert>
      )}

      <Card>
        <CardContent>
          <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 1 }}>
            <Tab value="tb" label="Trial balance" />
            <Tab value="exceptions" label={`Exceptions (${open.length})`} />
            <Tab value="corrections" label="Corrections & history" />
            <Tab value="mapping" label="Account mapping" />
          </Tabs>

          {tab === 'tb' && rec && (
            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow><TableCell>Account</TableCell><TableCell align="right">Opening</TableCell><TableCell align="right">Debit</TableCell>
                    <TableCell align="right">Credit</TableCell><TableCell align="right">Closing</TableCell></TableRow>
                </TableHead>
                <TableBody>
                  {grouped.map((g) => (
                    <Fragment key={g.type}>
                      <TableRow><TableCell colSpan={5} sx={{ fontWeight: 700, bgcolor: 'action.hover' }}>{TYPE_LABEL[g.type]}</TableCell></TableRow>
                      {g.rows.map((a) => (
                        <TableRow key={a.account_id} hover sx={{ cursor: 'pointer', opacity: a.opening || a.debit || a.credit ? 1 : 0.5 }} onClick={() => openDrill(a)}>
                          <TableCell>{a.code} · {a.name}</TableCell>
                          <TableCell align="right">{signed(a.opening)}</TableCell>
                          <TableCell align="right">{a.debit ? money(a.debit) : '—'}</TableCell>
                          <TableCell align="right">{a.credit ? money(a.credit) : '—'}</TableCell>
                          <TableCell align="right">{signed(a.closing)}</TableCell>
                        </TableRow>
                      ))}
                    </Fragment>
                  ))}
                  <TableRow>
                    <TableCell sx={{ fontWeight: 700 }}>Total</TableCell><TableCell />
                    <TableCell align="right" sx={{ fontWeight: 700 }}>{money(rec.total_debit)}</TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700 }}>{money(rec.total_credit)}</TableCell><TableCell />
                  </TableRow>
                </TableBody>
              </Table>
            </TableContainer>
          )}

          {tab === 'exceptions' && rec && (
            rec.exceptions.length === 0 ? <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>No exceptions.</Typography> : (
              <Table size="small">
                <TableHead><TableRow><TableCell>Month</TableCell><TableCell>What</TableCell><TableCell>Detail</TableCell><TableCell align="right">Amount</TableCell><TableCell>Status</TableCell><TableCell /></TableRow></TableHead>
                <TableBody>
                  {rec.exceptions.map((x) => {
                    const link = sourceLink(x.ref_type, x.ref_label)
                    return (
                      <TableRow key={x.id}>
                        <TableCell>{monthLabel(x.period)}</TableCell>
                        <TableCell>
                          <Chip size="small" color={!x.blocking ? 'default' : x.status === 'open' ? 'error' : 'success'} label={EXCEPTION_LABEL[x.kind] ?? x.kind} />
                        </TableCell>
                        <TableCell sx={{ maxWidth: 420 }}>
                          <Typography variant="body2">{x.message}</Typography>
                          {x.explanation && <Typography variant="caption" color="text.secondary" display="block">Explained: {x.explanation}</Typography>}
                          {x.assigned_to && <Typography variant="caption" color="text.secondary" display="block">With {x.assigned_to}</Typography>}
                        </TableCell>
                        <TableCell align="right">{x.amount == null ? '' : money(x.amount)}</TableCell>
                        <TableCell>{x.status === 'explained' ? 'Explained' : x.blocking ? 'Blocks close' : 'For information'}</TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          {link && <Button size="small" onClick={() => router.push(link)}>Open</Button>}
                          {x.kind === 'mapping_not_reviewed' && <Button size="small" onClick={() => setTab('mapping')}>Review</Button>}
                          {x.explainable && x.status === 'open' && <Button size="small" onClick={() => setExplain({ x, text: '', who: x.assigned_to ?? '' })}>Explain</Button>}
                          {!x.explainable && <Typography variant="caption" color="text.secondary">Fix at the source</Typography>}
                        </TableCell>
                      </TableRow>
                    )
                  })}
                </TableBody>
              </Table>
            )
          )}

          {tab === 'corrections' && (
            <Box>
              <Typography variant="subtitle2" gutterBottom>Corrections</Typography>
              {corrections.length === 0 ? <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>None. Open an account and pick a line in a closed month to correct it.</Typography> : (
                <Table size="small" sx={{ mb: 3 }}>
                  <TableHead><TableRow><TableCell>Original</TableCell><TableCell>Reason</TableCell><TableCell>Status</TableCell><TableCell /></TableRow></TableHead>
                  <TableBody>
                    {corrections.map((c) => (
                      <TableRow key={c.id}>
                        <TableCell>{c.original?.reference || c.original?.memo} ({c.original?.journal_date})</TableCell>
                        <TableCell>{c.reason}</TableCell>
                        <TableCell><Chip size="small" label={c.status} color={c.status === 'approved' ? 'success' : c.status === 'rejected' ? 'default' : 'warning'} /></TableCell>
                        <TableCell align="right">
                          {c.status === 'proposed' && (
                            <>
                              <Button size="small" disabled={busy} onClick={() => act(() => decideCorrection(sellerId, c.id, true), 'Correction posted')}>Approve</Button>
                              <Button size="small" disabled={busy} color="error" onClick={() => act(() => decideCorrection(sellerId, c.id, false), 'Rejected')}>Reject</Button>
                            </>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              <Typography variant="subtitle2" gutterBottom>Closing history</Typography>
              {history.length === 0 ? <Typography variant="body2" color="text.secondary">No month closed yet.</Typography> : history.map((h) => (
                <Typography key={h.id} variant="body2">{new Date(h.created_at).toLocaleString('en-IN')}: {monthLabel(h.period)} {h.action}{h.note ? ` — ${h.note}` : ''}</Typography>
              ))}
            </Box>
          )}

          {tab === 'mapping' && (
            <Box>
              <Typography variant="body2" sx={{ mb: 1 }}>
                Each document posts to these accounts. Have your accountant check them before you close a month.
                {rec?.mapping_reviewed_at ? ` Reviewed ${new Date(rec.mapping_reviewed_at).toLocaleDateString('en-IN')}.` : ''}
              </Typography>
              <Table size="small" sx={{ mb: 2 }}>
                <TableHead><TableRow><TableCell>Document</TableCell><TableCell>Debit</TableCell><TableCell>Credit</TableCell></TableRow></TableHead>
                <TableBody>
                  {POSTING_MATRIX.map((m) => <TableRow key={m.source}><TableCell>{m.source}</TableCell><TableCell>{m.debit}</TableCell><TableCell>{m.credit}</TableCell></TableRow>)}
                </TableBody>
              </Table>
              <Typography variant="caption" color="text.secondary" display="block" sx={{ mb: 2 }}>
                Stock is valued at the cost recorded when it moved; stock coming in without a cost takes the average cost on hand, and with none on hand it is listed as an exception, never guessed.
                Salaries post when paid. Purchase bills post as entered (drafts included).
                Matching a bank line to a receipt adds no income: the money is already in the books. Only cash matched to the bank moves between Cash in hand and Bank.
              </Typography>
              <Stack direction="row" spacing={1}>
                <TextField size="small" label="Reviewed by" placeholder="Name, CA" value={reviewer} onChange={(e) => setReviewer(e.target.value)} />
                <Button variant="contained" disabled={busy || reviewer.trim().length < 2} onClick={() => act(() => reviewMapping(sellerId, reviewer), 'Mapping marked reviewed')}>Mark reviewed</Button>
              </Stack>
            </Box>
          )}
        </CardContent>
      </Card>

      {/* Account drill-down */}
      <Drawer anchor="right" open={!!drill} onClose={() => setDrill(null)} PaperProps={{ sx: { width: { xs: '100%', md: 760 } } }}>
        {drill && (
          <Box sx={{ p: 2 }}>
            <Stack direction="row" alignItems="center" sx={{ mb: 1 }}>
              <Typography variant="h6" sx={{ flexGrow: 1 }}>{drill.account.code} · {drill.account.name}</Typography>
              <IconButton onClick={() => setDrill(null)}><Close /></IconButton>
            </Stack>
            {!drill.data ? <LinearProgress /> : (
              <>
                {drill.data.parties.length > 0 && (
                  <Box sx={{ mb: 2 }}>
                    <Typography variant="subtitle2">By {drill.data.parties[0].party_type} at {to}</Typography>
                    {drill.data.parties.map((p) => (
                      <Chip key={p.party_id} size="small" sx={{ mr: 0.5, mb: 0.5 }} color={drill.party === p.party_id ? 'primary' : 'default'}
                        label={`${p.name ?? 'Unknown'}: ${signed(p.balance)}`} onClick={() => openDrill(drill.account, drill.party === p.party_id ? null : p.party_id)} />
                    ))}
                  </Box>
                )}
                <Typography variant="body2" sx={{ mb: 1 }}>Opening {signed(drill.data.opening)}</Typography>
                <Table size="small">
                  <TableHead><TableRow><TableCell>Date</TableCell><TableCell>Source</TableCell><TableCell align="right">Debit</TableCell><TableCell align="right">Credit</TableCell><TableCell align="right">Balance</TableCell><TableCell /></TableRow></TableHead>
                  <TableBody>
                    {(() => {
                      let run = drill.data!.opening
                      return drill.data!.lines.map((l: LedgerLine, i) => {
                        run += l.debit - l.credit
                        const link = sourceLink(l.source_type, l.reference)
                        const closed = rec?.periods.find((p) => p.period === monthStart(l.date))?.status === 'closed'
                        return (
                          <TableRow key={`${l.journal_id}-${i}`} sx={l.status === 'reversed' ? { opacity: 0.6 } : undefined}>
                            <TableCell>{l.date}</TableCell>
                            <TableCell>
                              <Typography variant="body2">{SOURCE_LABEL[l.source_type] ?? l.source_type}{l.reference ? ` ${l.reference}` : ''}{l.version > 1 ? ` (v${l.version})` : ''}</Typography>
                              <Typography variant="caption" color="text.secondary">{l.memo}{l.party_name ? ` · ${l.party_name}` : ''}{l.status === 'reversed' ? ' · reversed' : ''}</Typography>
                            </TableCell>
                            <TableCell align="right">{l.debit ? money(l.debit) : ''}</TableCell>
                            <TableCell align="right">{l.credit ? money(l.credit) : ''}</TableCell>
                            <TableCell align="right">{signed(run)}</TableCell>
                            <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                              {link && <Button size="small" onClick={() => router.push(link)}>Open</Button>}
                              {closed && !['reversal', 'correction'].includes(l.source_type) && (
                                <Button size="small" onClick={() => setJournal({ mode: 'correction', journalId: l.journal_id, label: `${SOURCE_LABEL[l.source_type] ?? ''} ${l.reference ?? ''}`, date: ist(), memo: '',
                                  lines: [{ key: 1, account_id: '' }, { key: 2, account_id: '' }] })}>Correct</Button>
                              )}
                            </TableCell>
                          </TableRow>
                        )
                      })
                    })()}
                  </TableBody>
                </Table>
              </>
            )}
          </Box>
        )}
      </Drawer>

      <Dialog open={!!explain} onClose={() => !busy && setExplain(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Explain: {explain && (EXCEPTION_LABEL[explain.x.kind] ?? explain.x.kind)}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>{explain?.x.message}</Typography>
          <Stack spacing={2}>
            <TextField label="Explanation (kept with the close)" multiline minRows={2} value={explain?.text ?? ''} onChange={(e) => explain && setExplain({ ...explain, text: e.target.value })} />
            <TextField label="Reviewer (optional)" value={explain?.who ?? ''} onChange={(e) => explain && setExplain({ ...explain, who: e.target.value })} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setExplain(null)} disabled={busy}>Cancel</Button>
          <Button onClick={async () => { if (explain && await act(() => explainException(sellerId, explain.x.id, null, explain.who))) setExplain(null) }} disabled={busy || !explain?.who.trim()}>Assign only</Button>
          <Button variant="contained" disabled={busy || (explain?.text.trim().length ?? 0) < 5}
            onClick={async () => { if (explain && await act(() => explainException(sellerId, explain.x.id, explain.text, explain.who), 'Explained')) setExplain(null) }}>Save explanation</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!closing} onClose={() => !busy && setClosing(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Close {closing && monthLabel(closing.month)}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>
            After closing, bills, payments, receipts and expenses dated in this month cannot be added, changed or deleted.
            Make sure every counter and phone has synced: an offline bill for this month arriving later is refused until the month is reopened.
          </Typography>
          <TextField fullWidth label="Note (optional)" value={closing?.note ?? ''} onChange={(e) => closing && setClosing({ ...closing, note: e.target.value })} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setClosing(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" disabled={busy} onClick={async () => { if (closing && await act(() => closePeriod(sellerId, closing.month, closing.note), 'Month closed')) setClosing(null) }}>Close month</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!starting} onClose={() => !busy && setStarting(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Start the books</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>
            Every month before the one you choose is closed now, with its trial balance and anything still listed kept on record.
            Stock on hand that your recorded stock movements do not account for comes in as opening stock, at its average cost.
            Bills, payments and expenses dated in those months can no longer be added, changed or deleted. This is done once.
          </Typography>
          <Stack spacing={2}>
            <TextField type="month" size="small" label="Books start from" value={starting?.month.slice(0, 7) ?? ''} InputLabelProps={{ shrink: true }}
              onChange={(e) => starting && e.target.value && setStarting({ ...starting, month: `${e.target.value}-01` })} />
            <TextField fullWidth label="Why (required)" placeholder="e.g. Moving our accounts to DukaaOn from April" value={starting?.reason ?? ''}
              onChange={(e) => starting && setStarting({ ...starting, reason: e.target.value })} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setStarting(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" disabled={busy || (starting?.reason.trim().length ?? 0) < 5 || !starting || starting.month > monthStart(ist())}
            onClick={async () => {
              if (starting && await act(async () => {
                const r = await startBooks(sellerId, starting.month, starting.reason)
                const extra = [r.months_closed ? `${r.months_closed} earlier month(s) closed` : '', r.opening_stock ? `opening stock ${money(r.opening_stock)}` : ''].filter(Boolean).join(', ')
                toast.success(`Books start from ${monthLabel(starting.month)}${extra ? `: ${extra}` : ''}`)
              })) setStarting(null)
            }}>Start the books</Button>
        </DialogActions>
      </Dialog>
      <Dialog open={!!reopening} onClose={() => !busy && setReopening(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Reopen {reopening && monthLabel(reopening.month)}</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>Only the latest closed month can be reopened. It has to be reconciled and closed again.</Typography>
          <TextField fullWidth label="Why (required)" value={reopening?.reason ?? ''} onChange={(e) => reopening && setReopening({ ...reopening, reason: e.target.value })} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReopening(null)} disabled={busy}>Cancel</Button>
          <Button color="warning" variant="contained" disabled={busy || (reopening?.reason.trim().length ?? 0) < 5}
            onClick={async () => { if (reopening && await act(() => reopenPeriod(sellerId, reopening.month, reopening.reason), 'Month reopened')) setReopening(null) }}>Reopen</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!journal} onClose={() => !busy && setJournal(null)} maxWidth="md" fullWidth>
        <DialogTitle>{journal?.mode === 'manual' ? 'Journal entry' : `Correct ${journal?.label}`}</DialogTitle>
        <DialogContent dividers>
          {journal && (
            <Stack spacing={2}>
              {journal.mode === 'correction' && (
                <Alert severity="info">The original stays as it is. The correction is posted today, linked to it, after you approve it. An entry is corrected once.</Alert>
              )}
              <Stack direction="row" spacing={1}>
                {journal.mode === 'manual' && (
                  <TextField type="date" size="small" label="Date" value={journal.date} InputLabelProps={{ shrink: true }} onChange={(e) => setJournal({ ...journal, date: e.target.value })} />
                )}
                <TextField size="small" fullWidth label={journal.mode === 'manual' ? 'Description' : 'What is being corrected and why'} value={journal.memo}
                  onChange={(e) => setJournal({ ...journal, memo: e.target.value })} />
              </Stack>
              {journal.lines.map((l, i) => (
                <Stack key={l.key} direction="row" spacing={1}>
                  <TextField select size="small" label="Account" value={l.account_id} sx={{ minWidth: 280 }}
                    onChange={(e) => setJournal({ ...journal, lines: journal.lines.map((x, k) => (k === i ? { ...x, account_id: e.target.value } : x)) })}>
                    {accounts.filter((a) => a.is_active).map((a) => <MenuItem key={a.id} value={a.id}>{a.code} · {a.name}</MenuItem>)}
                  </TextField>
                  <TextField size="small" type="number" label="Debit" value={l.debit ?? ''} sx={{ width: 130 }}
                    onChange={(e) => setJournal({ ...journal, lines: journal.lines.map((x, k) => (k === i ? { ...x, debit: Number(e.target.value) || undefined, credit: undefined } : x)) })} />
                  <TextField size="small" type="number" label="Credit" value={l.credit ?? ''} sx={{ width: 130 }}
                    onChange={(e) => setJournal({ ...journal, lines: journal.lines.map((x, k) => (k === i ? { ...x, credit: Number(e.target.value) || undefined, debit: undefined } : x)) })} />
                  <IconButton onClick={() => setJournal({ ...journal, lines: journal.lines.filter((_, k) => k !== i) })} disabled={journal.lines.length <= 2}><Close /></IconButton>
                </Stack>
              ))}
              <Button size="small" sx={{ alignSelf: 'start' }} onClick={() => setJournal({ ...journal, lines: [...journal.lines, { key: Date.now(), account_id: '' }] })}>Add line</Button>
              <Typography variant="body2">
                Debits {money(journal.lines.reduce((s, l) => s + (Number(l.debit) || 0), 0))} · credits {money(journal.lines.reduce((s, l) => s + (Number(l.credit) || 0), 0))}
              </Typography>
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setJournal(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" onClick={saveJournal} disabled={busy}>{journal?.mode === 'manual' ? 'Post' : 'Propose correction'}</Button>
        </DialogActions>
      </Dialog>
    </PageShell>
  )
}
