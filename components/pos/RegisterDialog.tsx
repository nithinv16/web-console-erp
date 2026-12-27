'use client';

/**
 * Register for this counter (F12.3): open with the cash in the drawer, record cash that
 * goes in or out without a sale, and close the day by counting the drawer.
 *
 * Expected cash = opening + cash taken with this register's bills since it opened
 * + cash added - expenses - refunds - cash taken out. Digital payments are shown apart.
 * A drawer that does not match needs a reason before it closes. Held bills and pending
 * prints on this device are listed at day end (they are not sales).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, Divider,
  MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import {
  CashMovementKind, CashMovementRow, MOVEMENT_LABEL, PosSession, SessionSummary,
  closeSession, forgetOpenSession, getOpenSession, openSession, recentSessions, recordCashMovement,
  sessionMovements, sessionSummary,
} from '@/lib/repositories/counter';
import { newRequestId } from '@/lib/services/erp-rpc';

const money = (v: number | null | undefined) =>
  `₹${Number(v ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const when = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
const METHOD_LABEL: Record<string, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', bank_transfer: 'Bank transfer', cheque: 'Cheque' };

interface Props {
  open: boolean;
  onClose: () => void;
  sellerId: string;
  deviceId: string;
  /** Held bills and pending prints on this device, listed at day end. */
  heldCount: number;
  pendingPrints: number;
  onSessionChange: (session: PosSession | null) => void;
}

export default function RegisterDialog({ open, onClose, sellerId, deviceId, heldCount, pendingPrints, onSessionChange }: Props) {
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [session, setSession] = useState<PosSession | null>(null);
  const [summary, setSummary] = useState<SessionSummary | null>(null);
  const [movements, setMovements] = useState<CashMovementRow[]>([]);
  const [recent, setRecent] = useState<PosSession[]>([]);
  const [closed, setClosed] = useState<SessionSummary | null>(null);

  const [openingCash, setOpeningCash] = useState('');
  const [mode, setMode] = useState<'view' | 'move' | 'close'>('view');
  const [move, setMove] = useState<{ kind: CashMovementKind; amount: string; note: string; category: string; reference: string }>({
    kind: 'expense', amount: '', note: '', category: '', reference: '',
  });
  const moveKey = useRef(newRequestId('pos_cash'));
  const [counted, setCounted] = useState('');
  const [closeNote, setCloseNote] = useState('');

  const load = useCallback(async () => {
    if (!sellerId) return;
    setLoading(true);
    setError(null);
    try {
      const s = await getOpenSession(sellerId, deviceId);
      setSession(s);
      onSessionChange(s);
      if (s) {
        const [sum, mv] = await Promise.all([sessionSummary(sellerId, s.id), sessionMovements(sellerId, s.id)]);
        setSummary(sum);
        setMovements(mv);
      } else {
        setSummary(null);
        setMovements([]);
      }
      setRecent(await recentSessions(sellerId, 10));
    } catch (e: any) {
      setError(e?.message || 'Could not load the register. Check the connection.');
    } finally {
      setLoading(false);
    }
  }, [sellerId, deviceId, onSessionChange]);

  useEffect(() => {
    if (!open) return;
    setMode('view');
    setClosed(null);
    setNotice(null);
    void load();
  }, [open, load]);

  const handleOpen = async () => {
    const cash = Number(openingCash);
    if (openingCash.trim() === '' || !Number.isFinite(cash) || cash < 0) return setError('Enter the cash in the drawer (0 if empty)');
    setBusy(true);
    setError(null);
    try {
      const r = await openSession(sellerId, deviceId, Math.round(cash * 100) / 100);
      setNotice(r.alreadyOpen ? 'This register was already open; the earlier opening cash stands.' : `Register ${deviceId} opened with ${money(cash)}.`);
      setOpeningCash('');
      await load();
    } catch (e: any) {
      setError(e?.message || 'Could not open the register');
    } finally {
      setBusy(false);
    }
  };

  const noteNeeded = move.kind !== 'pay_in';
  const handleMove = async () => {
    if (!session) return;
    const amount = Number(move.amount);
    if (!(amount > 0)) return setError('Enter the amount');
    if (noteNeeded && move.note.trim().length < 3) return setError('Say what the cash was for');
    setBusy(true);
    setError(null);
    try {
      const r = await recordCashMovement(sellerId, session.id, {
        kind: move.kind, amount: Math.round(amount * 100) / 100, note: move.note,
        category: move.kind === 'expense' ? move.category : null, reference: move.reference,
      }, moveKey.current);
      moveKey.current = newRequestId('pos_cash');
      setNotice(r.replay ? 'Already recorded.' : `${MOVEMENT_LABEL[move.kind]}: ${money(amount)} recorded${r.expenseId ? ' (also a paid cash expense in Expenses)' : ''}.`);
      setMove({ kind: move.kind, amount: '', note: '', category: '', reference: '' });
      setMode('view');
      await load();
    } catch (e: any) {
      setError(e?.message || 'Could not record the cash');
    } finally {
      setBusy(false);
    }
  };

  const countedNum = Number(counted);
  const diff = useMemo(
    () => (summary && counted.trim() !== '' && Number.isFinite(countedNum) ? Math.round((countedNum - summary.expected_cash) * 100) / 100 : null),
    [summary, counted, countedNum]
  );
  const handleClose = async () => {
    if (!session || !summary) return;
    if (counted.trim() === '' || !Number.isFinite(countedNum) || countedNum < 0) return setError('Enter the cash you counted');
    if (diff !== null && diff !== 0 && closeNote.trim().length < 3) return setError(`The drawer is ${diff > 0 ? 'over' : 'short'} by ${money(Math.abs(diff))}. Say why before closing.`);
    setBusy(true);
    setError(null);
    try {
      const r = await closeSession(sellerId, session.id, Math.round(countedNum * 100) / 100, closeNote);
      forgetOpenSession(sellerId, deviceId);
      setClosed(r.unchanged ? summary : r);
      setSession(null);
      onSessionChange(null);
      setCounted('');
      setCloseNote('');
      setMode('view');
      setRecent(await recentSessions(sellerId, 10).catch(() => recent));
    } catch (e: any) {
      setError(e?.message || 'Could not close the register');
    } finally {
      setBusy(false);
    }
  };

  const methods = summary ? Object.entries(summary.by_method).sort(([a], [b]) => (a === 'cash' ? -1 : b === 'cash' ? 1 : a.localeCompare(b))) : [];

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        Register {deviceId}
        {session && <Chip size="small" color="success" label={`Open since ${when(session.opened_at)}`} sx={{ ml: 1 }} />}
        {!session && !loading && <Chip size="small" label="Closed" sx={{ ml: 1 }} />}
      </DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}
        {notice && <Alert severity="success" onClose={() => setNotice(null)} sx={{ mb: 2 }}>{notice}</Alert>}
        {loading && <Box sx={{ textAlign: 'center', py: 3 }}><CircularProgress size={28} /></Box>}

        {closed && (
          <Alert severity={closed.difference ? 'warning' : 'success'} sx={{ mb: 2 }}>
            Day closed. Expected {money(closed.expected_cash)}, counted {money(closed.counted_cash)}
            {closed.difference ? `, ${closed.difference > 0 ? 'over' : 'short'} by ${money(Math.abs(closed.difference))}` : ', the drawer matched'}.
          </Alert>
        )}

        {!loading && !session && (
          <Stack spacing={2} sx={{ mb: 2 }}>
            <Typography variant="body2" color="text.secondary">
              Open the register at the start of the day with the cash in the drawer. Bills rung up on this
              device after that count towards its day end.
            </Typography>
            <Stack direction="row" spacing={1}>
              <TextField label="Opening cash in the drawer" type="number" size="small" value={openingCash}
                onChange={(e) => setOpeningCash(e.target.value)} inputProps={{ min: 0, step: 1 }} sx={{ width: 240 }} />
              <Button variant="contained" onClick={handleOpen} disabled={busy}>Open register</Button>
            </Stack>
          </Stack>
        )}

        {!loading && session && summary && (
          <>
            <Table size="small" sx={{ mb: 2 }}>
              <TableBody>
                <Line label="Opening cash" value={money(summary.opening_cash)} />
                <Line label={`Bills on this register (${summary.bills})`} value={money(summary.sales_total)} />
                {methods.map(([m, v]) => (
                  <Line key={m} indent label={`Paid by ${METHOD_LABEL[m] ?? m}`} value={money(v)} />
                ))}
                {summary.on_credit > 0 && <Line indent label="On credit (to collect later)" value={money(summary.on_credit)} />}
                <Line label="Digital payments (not in the drawer)" value={money(summary.digital)} />
                {summary.pay_ins > 0 && <Line label="Cash added" value={`+${money(summary.pay_ins)}`} />}
                {summary.expenses > 0 && <Line label="Expenses paid from the drawer" value={`-${money(summary.expenses)}`} />}
                {summary.refunds > 0 && <Line label="Cash refunds" value={`-${money(summary.refunds)}`} />}
                {summary.payouts > 0 && <Line label="Cash taken out" value={`-${money(summary.payouts)}`} />}
                <TableRow>
                  <TableCell sx={{ fontWeight: 700 }}>Cash expected in the drawer</TableCell>
                  <TableCell align="right" sx={{ fontWeight: 700 }}>{money(summary.expected_cash)}</TableCell>
                </TableRow>
              </TableBody>
            </Table>

            {movements.length > 0 && (
              <>
                <Typography variant="subtitle2" gutterBottom>Cash in and out today</Typography>
                <Table size="small" sx={{ mb: 2 }}>
                  <TableHead><TableRow><TableCell>Time</TableCell><TableCell>What</TableCell><TableCell>Note</TableCell><TableCell align="right">Amount</TableCell></TableRow></TableHead>
                  <TableBody>
                    {movements.map((m) => (
                      <TableRow key={m.id}>
                        <TableCell>{when(m.created_at)}</TableCell>
                        <TableCell>{MOVEMENT_LABEL[m.kind]}</TableCell>
                        <TableCell>{m.note}{m.reference ? ` · ${m.reference}` : ''}</TableCell>
                        <TableCell align="right">{m.kind === 'pay_in' ? '+' : '-'}{money(m.amount)}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </>
            )}

            {mode === 'view' && (
              <Stack direction="row" spacing={1}>
                <Button variant="outlined" onClick={() => { setMode('move'); setError(null); }}>Cash in / out</Button>
                <Button variant="contained" color="warning" onClick={() => { setMode('close'); setError(null); }}>Close the day</Button>
                <Button onClick={() => void load()}>Refresh</Button>
              </Stack>
            )}

            {mode === 'move' && (
              <Stack spacing={1.5} sx={{ p: 2, bgcolor: 'grey.50', borderRadius: 1 }}>
                <TextField select size="small" label="What is it" value={move.kind}
                  onChange={(e) => setMove({ ...move, kind: e.target.value as CashMovementKind })}>
                  {(Object.keys(MOVEMENT_LABEL) as CashMovementKind[]).map((k) => <MenuItem key={k} value={k}>{MOVEMENT_LABEL[k]}</MenuItem>)}
                </TextField>
                <TextField size="small" type="number" label="Amount" value={move.amount}
                  onChange={(e) => setMove({ ...move, amount: e.target.value })} inputProps={{ min: 0, step: 1 }} />
                <TextField size="small" label={noteNeeded ? 'What was it for (required)' : 'Note (optional)'} value={move.note}
                  onChange={(e) => setMove({ ...move, note: e.target.value })} inputProps={{ maxLength: 300 }} />
                {move.kind === 'expense' && (
                  <TextField size="small" label="Expense category (optional)" placeholder="Counter expense" value={move.category}
                    onChange={(e) => setMove({ ...move, category: e.target.value })} inputProps={{ maxLength: 60 }} />
                )}
                {move.kind === 'refund' && (
                  <TextField size="small" label="Credit note or bill number (optional)" value={move.reference}
                    onChange={(e) => setMove({ ...move, reference: e.target.value })} inputProps={{ maxLength: 80 }} />
                )}
                {move.kind === 'expense' && (
                  <Typography variant="caption" color="text.secondary">Also recorded as a paid cash expense in Expenses.</Typography>
                )}
                {move.kind === 'refund' && (
                  <Typography variant="caption" color="text.secondary">
                    This only takes the cash out of the drawer. Issue the credit note for the returned goods from the bill.
                  </Typography>
                )}
                <Stack direction="row" spacing={1}>
                  <Button variant="contained" onClick={handleMove} disabled={busy}>Record</Button>
                  <Button onClick={() => setMode('view')} disabled={busy}>Cancel</Button>
                </Stack>
              </Stack>
            )}

            {mode === 'close' && (
              <Stack spacing={1.5} sx={{ p: 2, bgcolor: 'grey.50', borderRadius: 1 }}>
                {(heldCount > 0 || pendingPrints > 0) && (
                  <Alert severity="info">
                    On this device: {heldCount} held bill{heldCount === 1 ? '' : 's'} (not sales) and {pendingPrints} bill{pendingPrints === 1 ? '' : 's'} waiting to print.
                    They stay on the device after closing.
                  </Alert>
                )}
                <Typography variant="body2">Count the cash in the drawer. Expected: <b>{money(summary.expected_cash)}</b></Typography>
                <TextField size="small" type="number" label="Cash counted" value={counted}
                  onChange={(e) => setCounted(e.target.value)} inputProps={{ min: 0, step: 1 }} sx={{ width: 240 }} />
                {diff !== null && (
                  <Alert severity={diff === 0 ? 'success' : 'warning'}>
                    {diff === 0 ? 'The drawer matches.' : `The drawer is ${diff > 0 ? 'over' : 'short'} by ${money(Math.abs(diff))}.`}
                  </Alert>
                )}
                {diff !== null && diff !== 0 && (
                  <TextField size="small" label="Why is it different (required)" value={closeNote}
                    onChange={(e) => setCloseNote(e.target.value)} inputProps={{ maxLength: 500 }} />
                )}
                <Stack direction="row" spacing={1}>
                  <Button variant="contained" color="warning" onClick={handleClose} disabled={busy || diff === null}>Close the day</Button>
                  <Button onClick={() => setMode('view')} disabled={busy}>Cancel</Button>
                </Stack>
              </Stack>
            )}
          </>
        )}

        {!loading && recent.filter((r) => r.status === 'closed').length > 0 && (
          <>
            <Divider sx={{ my: 2 }} />
            <Typography variant="subtitle2" gutterBottom>Recent days (all registers)</Typography>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Register</TableCell><TableCell>Opened</TableCell><TableCell>Closed</TableCell>
                  <TableCell align="right">Expected</TableCell><TableCell align="right">Counted</TableCell>
                  <TableCell align="right">Difference</TableCell><TableCell>Reason</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {recent.filter((r) => r.status === 'closed').map((r) => (
                  <TableRow key={r.id}>
                    <TableCell>{r.device_id}</TableCell>
                    <TableCell>{when(r.opened_at)}</TableCell>
                    <TableCell>{when(r.closed_at)}</TableCell>
                    <TableCell align="right">{money(r.expected_cash)}</TableCell>
                    <TableCell align="right">{money(r.counted_cash)}</TableCell>
                    <TableCell align="right" sx={{ color: r.difference ? 'warning.main' : 'success.main' }}>
                      {r.difference ? `${r.difference > 0 ? '+' : '-'}${money(Math.abs(r.difference))}` : 'Matched'}
                    </TableCell>
                    <TableCell>{r.close_note ?? ''}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Done</Button>
      </DialogActions>
    </Dialog>
  );
}

function Line({ label, value, indent }: { label: string; value: string; indent?: boolean }) {
  return (
    <TableRow>
      <TableCell sx={indent ? { pl: 4, color: 'text.secondary' } : undefined}>{label}</TableCell>
      <TableCell align="right" sx={indent ? { color: 'text.secondary' } : undefined}>{value}</TableCell>
    </TableRow>
  );
}
