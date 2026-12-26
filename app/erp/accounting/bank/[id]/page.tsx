'use client'
/**
 * One bank statement: unmatched bank lines next to unmatched book entries. Tick lines and
 * entries (several of each, or part amounts) and match them; a bank charge is entered
 * explicitly. Suggestions are only suggestions. Outstanding items need a reason and a
 * next review date. Close only when it adds up; reopening is recorded.
 * 20261229000000_bank_reconciliation.sql.
 */
import { useEffect, useMemo, useRef, useState } from 'react'
import { useParams, useRouter } from 'next/navigation'
import {
  Alert, Box, Button, Card, CardContent, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  Grid, IconButton, InputAdornment, LinearProgress, Menu, MenuItem, Paper, Switch, Tab, Table, TableBody, TableCell, TableHead,
  TableRow, Tabs, TextField, Tooltip, Typography,
} from '@mui/material'
import { MoreVert, Search } from '@mui/icons-material'
import { toast } from 'react-hot-toast'
import PageShell from '@/components/erp/PageShell'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'
import {
  BOOK_LABEL, addLine, balanceOf, bookEntriesByKey, closeStatement, correctBalances, deleteStatement, getStatement, keyOf, listGroups,
  listLines, matchLines, newRequestId, openBookEntries, reopenStatement, reviewLine, round2, statementSummary, suggestions, unmatchGroup,
  type BankLine, type BankStatement, type BookEntry, type MatchGroup, type StatementSummary, type Suggestion,
} from '@/lib/repositories/bank'
import { localDate } from '@/lib/services/print-document'

const money = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const signed = (n: number) => <Typography component="span" variant="body2" sx={{ color: n < 0 ? 'error.main' : 'success.main', fontWeight: 600 }}>{n < 0 ? '−' : '+'}{money(Math.abs(n))}</Typography>
const fmt = (d: string | null) => (d ? new Date(d.length === 10 ? `${d}T00:00:00` : d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
const addDays = (d: string, k: number) => { const x = new Date(`${d}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + k); return x.toISOString().slice(0, 10) }
const EVENT_LABEL: Record<string, string> = {
  imported: 'Imported', matched: 'Matched', unmatched: 'Match undone', closed: 'Reconciled and closed', reopened: 'Reopened',
  balances_corrected: 'Balances corrected', line_added: 'Row added by hand', line_review: 'Line reviewed',
}

type Dlg = null | 'balances' | 'addLine' | 'close' | 'reopen' | 'remove' | { outstanding: BankLine } | { unmatch: MatchGroup }

export default function StatementPage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const { user } = useAuth()
  const sellerId = user?.id || ''
  const [stmt, setStmt] = useState<(BankStatement & { account: any }) | null>(null)
  const [sum, setSum] = useState<StatementSummary | null>(null)
  const [lines, setLines] = useState<BankLine[]>([])
  const [groups, setGroups] = useState<MatchGroup[]>([])
  const [books, setBooks] = useState<BookEntry[]>([])
  const [sugg, setSugg] = useState<Suggestion[]>([])
  const [names, setNames] = useState<Record<string, { number: string | null; party: string | null }>>({})
  const [events, setEvents] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [tab, setTab] = useState<'match' | 'matched' | 'review' | 'history'>('match')
  const [selLines, setSelLines] = useState<Record<string, string>>({})   // line id -> amount text
  const [selBooks, setSelBooks] = useState<Record<string, string>>({})   // book key -> amount text
  const [fee, setFee] = useState('')
  const [note, setNote] = useState('')
  const [search, setSearch] = useState('')
  const [withCash, setWithCash] = useState(false)
  const [wideDates, setWideDates] = useState(false)
  const [menu, setMenu] = useState<{ el: HTMLElement; line: BankLine } | null>(null)
  const [dlg, setDlg] = useState<Dlg>(null)
  const [f, setF] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const matchKey = useRef(newRequestId('match_bank_lines'))

  const load = async () => {
    if (!sellerId || !id) return
    setLoading(true)
    try {
      const s = await getStatement(sellerId, id)
      if (!s) throw new Error('Statement not found')
      setStmt(s)
      const [sm, g, sg, ev] = await Promise.all([
        statementSummary(sellerId, id), listGroups(sellerId, id), s.status === 'open' ? suggestions(sellerId, id) : Promise.resolve([]),
        (createClient() as any).from('bank_recon_events').select('id, kind, note, details, created_at').eq('seller_id', sellerId).eq('statement_id', id).order('created_at', { ascending: false }),
      ])
      setSum(sm)
      setGroups(g)
      setSugg(sg)
      setEvents(ev.data || [])
      setLines(await listLines(sellerId, id, g))
      setError(null)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }
  useEffect(() => { load() }, [sellerId, id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Book entries around the statement period (or everything).
  useEffect(() => {
    if (!sellerId || !stmt) return
    const from = wideDates || !stmt.period_from ? null : addDays(stmt.period_from, -30)
    const to = wideDates || !stmt.period_to ? null : addDays(stmt.period_to, 7)
    openBookEntries(sellerId, from, to).then(setBooks).catch((e) => toast.error(e.message))
  }, [sellerId, stmt, wideDates, groups])

  // Names for the entries inside matches.
  useEffect(() => {
    const keys = Array.from(new Set(groups.flatMap((g) => g.items.filter((i) => i.book_id).map((i) => `${i.book_type}:${i.book_id}`))))
    if (!sellerId || keys.length === 0) return
    bookEntriesByKey(sellerId, keys).then(setNames).catch(() => undefined)
  }, [sellerId, groups])

  const open = stmt?.status === 'open'
  const toMatch = lines.filter((l) => l.review === 'none' && l.remaining !== 0)
  const reviewed = lines.filter((l) => l.review !== 'none')
  const bookByKey = useMemo(() => new Map(books.map((b) => [keyOf(b), b])), [books])
  const lineById = useMemo(() => new Map(lines.map((l) => [l.id, l])), [lines])
  const suggByLine = useMemo(() => {
    const m = new Map<string, Suggestion[]>()
    for (const s of sugg) (m.get(s.line_id) || m.set(s.line_id, []).get(s.line_id)!).push(s)
    return m
  }, [sugg])
  const sure = sugg.filter((s) => s.sure && bookByKey.has(keyOf(s)))

  const term = search.trim().toLowerCase()
  const shownBooks = books.filter((b) => (withCash || String(b.method || '').toLowerCase() !== 'cash')
    && (!term || `${b.number || ''} ${b.party || ''} ${b.reference || ''} ${Math.abs(b.remaining)}`.toLowerCase().includes(term)))

  const bankTotal = round2(Object.entries(selLines).reduce((s, [lid, a]) => s + (a === '' ? (lineById.get(lid)?.remaining || 0) : Number(a) || 0), 0))
  const bookTotal = round2(Object.entries(selBooks).reduce((s, [k, a]) => s + (a === '' ? (bookByKey.get(k)?.remaining || 0) : Number(a) || 0), 0))
  const feeNum = round2(Number(fee) || 0)
  const bal = balanceOf(bankTotal, bookTotal)
  const balanced = Object.keys(selLines).length > 0 && Object.keys(selBooks).length > 0 && round2(bankTotal - (bookTotal - feeNum)) === 0

  const toggleLine = (l: BankLine) => setSelLines((p) => { const n = { ...p }; if (l.id in n) delete n[l.id]; else n[l.id] = ''; return n })
  const toggleBook = (b: BookEntry) => setSelBooks((p) => { const n = { ...p }; const k = keyOf(b); if (k in n) delete n[k]; else n[k] = ''; return n })
  const clearSel = () => { setSelLines({}); setSelBooks({}); setFee(''); setNote(''); matchKey.current = newRequestId('match_bank_lines') }

  const doMatch = async (lineSel = selLines, bookSel = selBooks, feeAmt = feeNum, n = note, key = matchKey.current) => {
    setBusy(true)
    try {
      await matchLines(sellerId,
        Object.entries(lineSel).map(([line_id, a]) => (a === '' ? { line_id } : { line_id, amount: Number(a) })),
        Object.entries(bookSel).map(([k, a]) => { const [type, bid] = k.split(':'); return a === '' ? { type: type as any, id: bid } : { type: type as any, id: bid, amount: Number(a) } }),
        feeAmt, n.trim() || null, key)
      return true
    } catch (e: any) {
      toast.error(e.message)
      return false
    } finally {
      setBusy(false)
    }
  }

  const matchSelected = async () => {
    if (await doMatch()) { toast.success(feeNum ? `Matched, with a ${money(feeNum)} bank charge recorded` : 'Matched'); clearSel(); load() }
  }

  const approveSure = async () => {
    const batch = newRequestId('sure')
    let done = 0
    for (const s of sure) {
      const line = lineById.get(s.line_id)
      if (!line || line.remaining === 0) continue
      // eslint-disable-next-line no-await-in-loop
      if (await doMatch({ [s.line_id]: '' }, { [keyOf(s)]: '' }, 0, 'Reference and amount match', `${batch}:${s.line_id}:${s.book_id}`)) done++
    }
    toast.success(`${done} sure match${done === 1 ? '' : 'es'} approved`)
    load()
  }

  const run = async (fn: () => Promise<any>, msg: string, after?: () => void) => {
    setBusy(true)
    try { await fn(); toast.success(msg); setDlg(null); after ? after() : load() } catch (e: any) { toast.error(e.message) } finally { setBusy(false) }
  }

  if (!stmt || !sum) {
    return <PageShell title="Bank statement" backPath="/erp/accounting/bank">{loading ? <LinearProgress /> : <Alert severity="error">{error || 'Not found'}</Alert>}</PageShell>
  }

  const activeGroups = groups.filter((g) => g.status === 'active')
  const canClose = sum.difference === 0 && sum.unmatched + sum.part_matched === 0 && sum.possible_duplicates === 0

  return (
    <PageShell
      title={`${stmt.account?.name || 'Bank'} · ${fmt(stmt.period_from)} – ${fmt(stmt.period_to)}`}
      subtitle={stmt.file_name || undefined}
      backPath="/erp/accounting/bank"
      actions={open ? <>
        {sure.length > 0 && <Button variant="outlined" disabled={busy} onClick={approveSure}>Approve {sure.length} sure match{sure.length === 1 ? '' : 'es'}</Button>}
        <Button variant="outlined" onClick={() => { setF({ opening: String(stmt.opening_balance), closing: String(stmt.closing_balance), reason: '' }); setDlg('balances') }}>Correct balances</Button>
        <Button variant="outlined" onClick={() => { setF({ date: stmt.period_to || localDate(), amount: '', description: '', reference: '', reason: '' }); setDlg('addLine') }}>Add missing row</Button>
        <Tooltip title={canClose ? '' : 'Every line must be matched or approved as outstanding, and the balances must agree'}>
          <span><Button variant="contained" disabled={!canClose} onClick={() => { setF({ note: '' }); setDlg('close') }}>Close statement</Button></span>
        </Tooltip>
      </> : <Button variant="outlined" color="warning" onClick={() => { setF({ reason: '' }); setDlg('reopen') }}>Reopen</Button>}
    >
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {stmt.status === 'closed' && <Alert severity="success" sx={{ mb: 2 }}>Reconciled and closed on {fmt(stmt.closed_at)}{stmt.close_note ? `: ${stmt.close_note}` : ''}. Reopen it to change anything; the reopening is recorded.</Alert>}

      <Grid container spacing={1.5} sx={{ mb: 2 }}>
        {[['Opening', money(sum.opening)], ['Money in', money(sum.money_in)], ['Money out', money(sum.money_out)], ['Opening + movements', money(sum.expected_closing)],
          ['Statement closing', money(sum.closing)], ['Difference', money(sum.difference)], ['Lines to match', `${sum.unmatched + sum.part_matched} of ${sum.lines - sum.excluded}`],
          ['Bank charges', money(sum.fees)]].map(([k, v]) => (
          <Grid item xs={6} sm={3} md={1.5 as any} key={k}>
            <Card variant="outlined" sx={{ borderColor: k === 'Difference' && sum.difference !== 0 ? 'error.main' : undefined }}>
              <CardContent sx={{ p: '10px !important' }}>
                <Typography variant="caption" color="text.secondary">{k}</Typography>
                <Typography variant="subtitle1" fontWeight={600} color={k === 'Difference' && sum.difference !== 0 ? 'error' : undefined}>{v}</Typography>
              </CardContent>
            </Card>
          </Grid>
        ))}
      </Grid>
      {sum.difference !== 0 && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Opening {money(sum.opening)} plus the rows gives {money(sum.expected_closing)}, but the statement closes at {money(sum.closing)}. Look for a missing row (Add missing row) or a misread balance (Correct balances) before closing.
        </Alert>
      )}
      {sum.possible_duplicates > 0 && <Alert severity="warning" sx={{ mb: 2 }}>{sum.possible_duplicates} row(s) look like rows of an earlier statement. Keep or exclude each one (marked below).</Alert>}

      <Tabs value={tab} onChange={(_, v) => setTab(v)} sx={{ mb: 2 }}>
        <Tab value="match" label={`To match (${toMatch.length})`} />
        <Tab value="matched" label={`Matched (${activeGroups.length})`} />
        <Tab value="review" label={`Outstanding & excluded (${reviewed.length})`} />
        <Tab value="history" label="History" />
      </Tabs>

      {tab === 'match' && (
        <>
          <Grid container spacing={2}>
            <Grid item xs={12} md={6}>
              <Card>
                <CardContent sx={{ pb: 1 }}><Typography variant="h6">Bank lines not matched</Typography></CardContent>
                <Box sx={{ maxHeight: 560, overflow: 'auto' }}>
                  <Table size="small" stickyHeader>
                    <TableHead><TableRow><TableCell padding="checkbox" /><TableCell>Date</TableCell><TableCell>Narration</TableCell><TableCell align="right">Left</TableCell><TableCell /></TableRow></TableHead>
                    <TableBody>
                      {toMatch.map((l) => {
                        const s = suggByLine.get(l.id) || []
                        return (
                          <TableRow key={l.id} hover selected={l.id in selLines}>
                            <TableCell padding="checkbox"><Checkbox size="small" disabled={!open} checked={l.id in selLines} onChange={() => toggleLine(l)} /></TableCell>
                            <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmt(l.txn_date)}</TableCell>
                            <TableCell>
                              <Typography variant="body2">{l.description || '—'}</Typography>
                              <Typography variant="caption" color="text.secondary">{[l.reference && `Ref ${l.reference}`, l.added_manually && 'added by hand', l.matched !== 0 && `${money(Math.abs(l.matched))} already matched`].filter(Boolean).join(' · ')}</Typography>
                              {l.possible_duplicate && (
                                <Box sx={{ mt: 0.5 }}>
                                  <Chip size="small" color="warning" label="Possible duplicate of an earlier statement" sx={{ mr: 1 }} />
                                  {open && <Button size="small" onClick={() => run(() => reviewLine(sellerId, l.id, 'none', 'kept after review', null), 'Kept')}>Keep</Button>}
                                  {open && <Button size="small" color="error" onClick={() => run(() => reviewLine(sellerId, l.id, 'excluded', 'duplicate of an earlier statement', null), 'Excluded')}>Exclude</Button>}
                                </Box>
                              )}
                              {s.slice(0, 3).map((x) => {
                                const b = bookByKey.get(keyOf(x))
                                if (!b) return null
                                return (
                                  <Chip key={keyOf(x)} size="small" variant={x.sure ? 'filled' : 'outlined'} color={x.kind === 'reference' ? 'primary' : 'default'} sx={{ mt: 0.5, mr: 0.5 }}
                                    label={`${x.sure ? 'Sure: ' : x.kind === 'reference' ? 'Reference: ' : 'Same amount: '}${b.number || BOOK_LABEL[b.book_type]}${b.party ? ` · ${b.party}` : ''}${x.days_apart ? ` · ${x.days_apart}d apart` : ''}`}
                                    onClick={open ? () => { setSelLines({ [l.id]: '' }); setSelBooks({ [keyOf(x)]: '' }); setFee('') } : undefined} />
                                )
                              })}
                              {s.length > 1 && !s.some((x) => x.sure) && <Typography variant="caption" display="block" color="warning.main">{s.length} entries fit: choose the right one.</Typography>}
                            </TableCell>
                            <TableCell align="right">{signed(l.remaining)}</TableCell>
                            <TableCell>{open && <IconButton size="small" aria-label="More" onClick={(e) => setMenu({ el: e.currentTarget, line: l })}><MoreVert fontSize="small" /></IconButton>}</TableCell>
                          </TableRow>
                        )
                      })}
                      {toMatch.length === 0 && <TableRow><TableCell colSpan={5}><Typography variant="body2" color="text.secondary">Every line is matched or reviewed.</Typography></TableCell></TableRow>}
                    </TableBody>
                  </Table>
                </Box>
              </Card>
            </Grid>
            <Grid item xs={12} md={6}>
              <Card>
                <CardContent sx={{ pb: 1, display: 'flex', gap: 1, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Typography variant="h6" sx={{ flex: 1 }}>Book entries not in the bank</Typography>
                  <TextField size="small" placeholder="Number, party, amount" value={search} onChange={(e) => setSearch(e.target.value)}
                    InputProps={{ startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> }} sx={{ width: 200 }} />
                  <FormControlLabel control={<Switch size="small" checked={withCash} onChange={(e) => setWithCash(e.target.checked)} />} label={<Typography variant="caption">Cash</Typography>} />
                  <FormControlLabel control={<Switch size="small" checked={wideDates} onChange={(e) => setWideDates(e.target.checked)} />} label={<Typography variant="caption">All dates</Typography>} />
                </CardContent>
                <Box sx={{ maxHeight: 560, overflow: 'auto' }}>
                  <Table size="small" stickyHeader>
                    <TableHead><TableRow><TableCell padding="checkbox" /><TableCell>Date</TableCell><TableCell>Entry</TableCell><TableCell align="right">Not in bank</TableCell></TableRow></TableHead>
                    <TableBody>
                      {shownBooks.map((b) => (
                        <TableRow key={keyOf(b)} hover selected={keyOf(b) in selBooks}>
                          <TableCell padding="checkbox"><Checkbox size="small" disabled={!open} checked={keyOf(b) in selBooks} onChange={() => toggleBook(b)} /></TableCell>
                          <TableCell sx={{ whiteSpace: 'nowrap' }}>{fmt(b.entry_date)}</TableCell>
                          <TableCell>
                            <Typography variant="body2"><Chip size="small" label={BOOK_LABEL[b.book_type]} sx={{ mr: 0.5 }} />{b.number}{b.party ? ` · ${b.party}` : ''}</Typography>
                            <Typography variant="caption" color="text.secondary">{[b.method, b.reference && `Ref ${b.reference}`, b.remaining !== b.amount && `of ${money(Math.abs(b.amount))}`].filter(Boolean).join(' · ')}</Typography>
                          </TableCell>
                          <TableCell align="right">{signed(b.remaining)}</TableCell>
                        </TableRow>
                      ))}
                      {shownBooks.length === 0 && <TableRow><TableCell colSpan={4}><Typography variant="body2" color="text.secondary">No unmatched receipts, payments or expenses{wideDates ? '' : ' around these dates (switch on All dates)'}.</Typography></TableCell></TableRow>}
                    </TableBody>
                  </Table>
                </Box>
              </Card>
            </Grid>
          </Grid>

          {(Object.keys(selLines).length > 0 || Object.keys(selBooks).length > 0) && (
            <Paper elevation={6} sx={{ position: 'sticky', bottom: 12, mt: 2, p: 2, zIndex: 5 }}>
              <Grid container spacing={2} alignItems="flex-start">
                <Grid item xs={12} md={4}>
                  <Typography variant="subtitle2">Bank {money(bankTotal)}</Typography>
                  {Object.keys(selLines).map((lid) => { const l = lineById.get(lid); if (!l) return null; return (
                    <Box key={lid} sx={{ display: 'flex', gap: 1, alignItems: 'center', mt: 0.5 }}>
                      <Typography variant="caption" sx={{ flex: 1 }} noWrap>{fmt(l.txn_date)} {l.description}</Typography>
                      <TextField size="small" type="number" placeholder={String(l.remaining)} value={selLines[lid]} sx={{ width: 120 }}
                        onChange={(e) => setSelLines({ ...selLines, [lid]: e.target.value })} helperText="part (optional)" />
                    </Box>) })}
                </Grid>
                <Grid item xs={12} md={4}>
                  <Typography variant="subtitle2">Books {money(bookTotal)}</Typography>
                  {Object.keys(selBooks).map((k) => { const b = bookByKey.get(k); if (!b) return null; return (
                    <Box key={k} sx={{ display: 'flex', gap: 1, alignItems: 'center', mt: 0.5 }}>
                      <Typography variant="caption" sx={{ flex: 1 }} noWrap>{b.number} {b.party}</Typography>
                      <TextField size="small" type="number" placeholder={String(b.remaining)} value={selBooks[k]} sx={{ width: 120 }}
                        onChange={(e) => setSelBooks({ ...selBooks, [k]: e.target.value })} helperText="part (optional)" />
                    </Box>) })}
                </Grid>
                <Grid item xs={12} md={4}>
                  <Typography variant="body2" color={bal.difference === 0 ? 'success.main' : 'error.main'}>Difference {money(bal.difference)}</Typography>
                  {bal.feeToBalance != null && bal.feeToBalance > 0 && feeNum !== bal.feeToBalance && (
                    <Button size="small" onClick={() => setFee(String(bal.feeToBalance))}>The bank kept {money(bal.feeToBalance)} as charges?</Button>
                  )}
                  <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                    <TextField size="small" type="number" label="Bank charge" value={fee} onChange={(e) => setFee(e.target.value)} sx={{ width: 130 }}
                      InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} />
                    <TextField size="small" label="Note" value={note} onChange={(e) => setNote(e.target.value)} sx={{ flex: 1 }} />
                  </Box>
                  {feeNum > 0 && <Typography variant="caption" color="text.secondary">Records one paid expense &quot;Bank charges&quot; of {money(feeNum)}.</Typography>}
                  <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
                    <Button onClick={clearSel}>Clear</Button>
                    <Button variant="contained" disabled={!balanced || busy} onClick={matchSelected}>Match</Button>
                  </Box>
                </Grid>
              </Grid>
            </Paper>
          )}
        </>
      )}

      {tab === 'matched' && (
        <Card>
          <Table size="small">
            <TableHead><TableRow><TableCell>Bank</TableCell><TableCell>Books</TableCell><TableCell align="right">Charge</TableCell><TableCell>When</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>
              {groups.map((g) => (
                <TableRow key={g.id} sx={{ opacity: g.status === 'active' ? 1 : 0.55 }}>
                  <TableCell>{g.items.filter((i) => i.line_id).map((i) => { const l = lineById.get(i.line_id!); return <div key={i.line_id}>{l ? `${fmt(l.txn_date)} ${l.description}` : 'line'} · {signed(i.amount)}</div> })}</TableCell>
                  <TableCell>{g.items.filter((i) => i.book_id).map((i) => { const nm = names[`${i.book_type}:${i.book_id}`]; return <div key={i.book_id}>{BOOK_LABEL[i.book_type!]} {nm?.number || ''}{nm?.party ? ` · ${nm.party}` : ''} · {signed(i.amount)}</div> })}</TableCell>
                  <TableCell align="right">{g.fee_amount ? money(g.fee_amount) : '—'}</TableCell>
                  <TableCell>{fmt(g.created_at)}{g.note && <Typography variant="caption" display="block" color="text.secondary">{g.note}</Typography>}
                    {g.status === 'unmatched' && <Typography variant="caption" display="block" color="error">Undone {fmt(g.unmatched_at)}: {g.unmatch_reason}</Typography>}</TableCell>
                  <TableCell>{g.status === 'active' && open && <Button size="small" color="error" onClick={() => { setF({ reason: '' }); setDlg({ unmatch: g }) }}>Unmatch</Button>}</TableCell>
                </TableRow>
              ))}
              {groups.length === 0 && <TableRow><TableCell colSpan={5}><Typography variant="body2" color="text.secondary">Nothing matched yet.</Typography></TableCell></TableRow>}
            </TableBody>
          </Table>
        </Card>
      )}

      {tab === 'review' && (
        <Card>
          <Table size="small">
            <TableHead><TableRow><TableCell>Date</TableCell><TableCell>Narration</TableCell><TableCell align="right">Amount</TableCell><TableCell>Review</TableCell><TableCell /></TableRow></TableHead>
            <TableBody>
              {reviewed.map((l) => (
                <TableRow key={l.id}>
                  <TableCell>{fmt(l.txn_date)}</TableCell>
                  <TableCell>{l.description}{l.reference && <Typography variant="caption" display="block" color="text.secondary">Ref {l.reference}</Typography>}</TableCell>
                  <TableCell align="right">{signed(l.amount)}</TableCell>
                  <TableCell>
                    <Chip size="small" color={l.review === 'outstanding' ? 'warning' : 'default'} label={l.review === 'outstanding' ? `Outstanding · look again ${fmt(l.next_review_date)}` : 'Excluded duplicate'} />
                    {l.review_reason && <Typography variant="caption" display="block" color="text.secondary">{l.review_reason}</Typography>}
                  </TableCell>
                  <TableCell>{open && <Button size="small" onClick={() => run(() => reviewLine(sellerId, l.id, 'none', 'back to matching', null), 'Back in the list to match')}>Back to matching</Button>}</TableCell>
                </TableRow>
              ))}
              {reviewed.length === 0 && <TableRow><TableCell colSpan={5}><Typography variant="body2" color="text.secondary">No outstanding or excluded lines.</Typography></TableCell></TableRow>}
            </TableBody>
          </Table>
        </Card>
      )}

      {tab === 'history' && (
        <Card><CardContent>
          {events.map((e) => (
            <Box key={e.id} sx={{ py: 0.75, borderBottom: 1, borderColor: 'divider' }}>
              <Typography variant="body2"><b>{EVENT_LABEL[e.kind] || e.kind}</b>{e.kind === 'matched' && e.details?.fee ? ` · bank charge ${money(Number(e.details.fee))}` : ''}{e.kind === 'imported' ? ` · ${e.details?.rows} rows` : ''}</Typography>
              {e.note && <Typography variant="body2" color="text.secondary">{e.note}</Typography>}
              <Typography variant="caption" color="text.secondary">{new Date(e.created_at).toLocaleString('en-IN')}</Typography>
            </Box>
          ))}
          {open && activeGroups.length === 0 && (
            <Button size="small" color="error" sx={{ mt: 2 }} onClick={() => setDlg('remove')}>Remove this statement (imported by mistake)</Button>
          )}
        </CardContent></Card>
      )}

      <Menu anchorEl={menu?.el} open={!!menu} onClose={() => setMenu(null)}>
        <MenuItem disabled={menu?.line.matched !== 0} onClick={() => { setF({ reason: '', next: addDays(localDate(), 7) }); setDlg({ outstanding: menu!.line }); setMenu(null) }}>Approve as outstanding…</MenuItem>
        {menu?.line.added_manually && <MenuItem onClick={() => { const l = menu.line; setMenu(null); run(() => reviewLine(sellerId, l.id, 'excluded', 'row added by mistake', null), 'Excluded') }}>Exclude (added by mistake)</MenuItem>}
      </Menu>

      <Dialog open={!!dlg} onClose={() => !busy && setDlg(null)} maxWidth="xs" fullWidth>
        {dlg === 'balances' && (<>
          <DialogTitle>Correct the statement balances</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
            <TextField type="number" label="Opening balance" value={f.opening} onChange={(e) => setF({ ...f, opening: e.target.value })} />
            <TextField type="number" label="Closing balance" value={f.closing} onChange={(e) => setF({ ...f, closing: e.target.value })} />
            <TextField label="Why" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="e.g. Misread the printed closing balance" />
          </DialogContent>
          <DialogActions><Button onClick={() => setDlg(null)}>Cancel</Button>
            <Button variant="contained" disabled={busy} onClick={() => run(() => correctBalances(sellerId, stmt.id, Number(f.opening), Number(f.closing), f.reason), 'Balances corrected')}>Save</Button></DialogActions>
        </>)}
        {dlg === 'addLine' && (<>
          <DialogTitle>Add a row the file missed</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
            <TextField type="date" label="Date" InputLabelProps={{ shrink: true }} value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} />
            <TextField type="number" label="Amount (money out as minus)" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} />
            <TextField label="Narration" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} />
            <TextField label="Reference" value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} />
            <TextField label="Why it is added by hand" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
          </DialogContent>
          <DialogActions><Button onClick={() => setDlg(null)}>Cancel</Button>
            <Button variant="contained" disabled={busy} onClick={() => run(() => addLine(sellerId, stmt.id, { date: f.date, amount: Number(f.amount), description: f.description, reference: f.reference || null }, f.reason), 'Row added')}>Add</Button></DialogActions>
        </>)}
        {dlg === 'close' && (<>
          <DialogTitle>Close this statement</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Everything adds up: opening {money(sum.opening)} + movements = closing {money(sum.closing)}. {sum.outstanding ? `${sum.outstanding} line(s) stay outstanding with a review date.` : ''} After closing, nothing on it can change until it is reopened.</Typography>
            <TextField fullWidth label="Note (optional)" value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} />
          </DialogContent>
          <DialogActions><Button onClick={() => setDlg(null)}>Cancel</Button>
            <Button variant="contained" disabled={busy} onClick={() => run(() => closeStatement(sellerId, stmt.id, f.note || null), 'Statement reconciled and closed')}>Close</Button></DialogActions>
        </>)}
        {dlg === 'reopen' && (<>
          <DialogTitle>Reopen this statement</DialogTitle>
          <DialogContent><TextField fullWidth label="Why" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} sx={{ mt: 1 }} /></DialogContent>
          <DialogActions><Button onClick={() => setDlg(null)}>Cancel</Button>
            <Button variant="contained" color="warning" disabled={busy} onClick={() => run(() => reopenStatement(sellerId, stmt.id, f.reason), 'Reopened')}>Reopen</Button></DialogActions>
        </>)}
        {dlg === 'remove' && (<>
          <DialogTitle>Remove this statement?</DialogTitle>
          <DialogContent><Typography variant="body2">Its {sum.lines} rows are removed so the file can be imported again. Nothing in your books changes.</Typography></DialogContent>
          <DialogActions><Button onClick={() => setDlg(null)}>Keep it</Button>
            <Button variant="contained" color="error" disabled={busy} onClick={() => run(() => deleteStatement(sellerId, stmt.id), 'Statement removed', () => router.push('/erp/accounting/bank'))}>Remove</Button></DialogActions>
        </>)}
        {dlg && typeof dlg === 'object' && 'outstanding' in dlg && (<>
          <DialogTitle>Approve as outstanding</DialogTitle>
          <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
            <Typography variant="body2" color="text.secondary">{fmt(dlg.outstanding.txn_date)} · {dlg.outstanding.description} · {money(dlg.outstanding.amount)}. It stays unmatched until you look at it again.</Typography>
            <TextField label="Why it stays unmatched" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} placeholder="e.g. Bank interest, to be booked" />
            <TextField type="date" label="Look at it again on" InputLabelProps={{ shrink: true }} value={f.next} onChange={(e) => setF({ ...f, next: e.target.value })} />
          </DialogContent>
          <DialogActions><Button onClick={() => setDlg(null)}>Cancel</Button>
            <Button variant="contained" disabled={busy} onClick={() => run(() => reviewLine(sellerId, dlg.outstanding.id, 'outstanding', f.reason, f.next), 'Approved as outstanding')}>Approve</Button></DialogActions>
        </>)}
        {dlg && typeof dlg === 'object' && 'unmatch' in dlg && (<>
          <DialogTitle>Undo this match</DialogTitle>
          <DialogContent>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>The bank lines and book entries go back to the lists to match.{dlg.unmatch.fee_amount ? ` The ${money(dlg.unmatch.fee_amount)} bank charge it recorded is removed.` : ''}</Typography>
            <TextField fullWidth label="Why" value={f.reason} onChange={(e) => setF({ ...f, reason: e.target.value })} />
          </DialogContent>
          <DialogActions><Button onClick={() => setDlg(null)}>Cancel</Button>
            <Button variant="contained" color="error" disabled={busy} onClick={() => run(() => unmatchGroup(sellerId, dlg.unmatch.id, f.reason), 'Match undone')}>Unmatch</Button></DialogActions>
        </>)}
      </Dialog>
    </PageShell>
  )
}
