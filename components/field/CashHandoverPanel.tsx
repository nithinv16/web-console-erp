'use client';

/**
 * Cash handover (F10 step 3): what each rep holds (cash and cheques collected and not
 * handed over yet, UPI today for reference), receiving it, and resolving a shortage.
 * Receipts are never changed: a shortage is recorded on the handover and stays open until
 * it is resolved with a note. Used by the owner (ERP) and supervisors (rep app).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, LinearProgress,
  MenuItem, Stack, Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { Custody, Handover, recordHandover, resolveShortage, teamCash } from '@/lib/repositories/field-team';
import { localId } from '@/lib/services/pos-counter/local-store';

const money = (v: number) => `₹${Number(v || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }) : '');
const ACTION_LABEL: Record<string, string> = { recorded: 'Received', paid: 'Rep paid the rest', salary_deduction: 'Deducted from salary', write_off: 'Written off' };

type Member = Custody & { member_id: string; name: string };

export default function CashHandoverPanel({ sellerId, compact }: { sellerId: string; compact?: boolean }) {
  const [members, setMembers] = useState<Member[]>([]);
  const [handovers, setHandovers] = useState<Handover[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [receive, setReceive] = useState<{ m: Member; counted: string; cheques: boolean; note: string } | null>(null);
  const [resolve, setResolve] = useState<{ h: Handover; action: 'paid' | 'salary_deduction' | 'write_off'; amount: string; note: string; evidence: string } | null>(null);
  const key = useRef(localId('handover'));

  const load = useCallback(async () => {
    if (!sellerId) return;
    setLoading(true);
    try {
      const r = await teamCash(sellerId);
      setMembers(r.members);
      setHandovers(r.handovers);
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Could not load the cash');
    } finally {
      setLoading(false);
    }
  }, [sellerId]);
  useEffect(() => { void load(); }, [load]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      key.current = localId('handover');
      await load();
      return true;
    } catch (e: any) {
      setError(e?.message || 'That did not work');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const countedNum = Number(receive?.counted ?? '');
  const diff = receive && receive.counted.trim() !== '' && Number.isFinite(countedNum) ? Math.round((countedNum - receive.m.cash) * 100) / 100 : null;

  const saveReceive = async () => {
    if (!receive || diff === null || countedNum < 0) return setError('Enter the cash counted');
    if (diff > 0 && receive.note.trim().length < 3) return setError(`That is ${money(diff)} more than the receipts. Say why.`);
    const m = receive.m;
    const ok = await act(async () => {
      const r = await recordHandover(sellerId, { memberId: m.member_id, cashCounted: countedNum, chequesReceived: receive.cheques, note: receive.note, requestId: key.current });
      setNotice(r.status === 'short' ? `${m.name}: ${money(r.shortage_open)} short. It stays open until resolved.` : `${m.name}: handover settled.`);
    });
    if (ok) setReceive(null);
  };

  const saveResolve = async () => {
    if (!resolve) return;
    if (resolve.note.trim().length < 3) return setError('Write down how it was resolved');
    const amount = resolve.action === 'paid' ? Number(resolve.amount) : null;
    if (resolve.action === 'paid' && !(Number(amount) > 0)) return setError('Enter the amount handed over');
    const ok = await act(() => resolveShortage(sellerId, {
      handoverId: resolve.h.id, action: resolve.action, amount, note: resolve.note, evidence: resolve.evidence, requestId: key.current,
    }));
    if (ok) setResolve(null);
  };

  const open = handovers.filter((h) => h.status === 'short');
  const holding = members.filter((m) => m.cash > 0 || m.cheque > 0 || m.shortage_open > 0 || !compact);

  return (
    <Box>
      {loading && <LinearProgress sx={{ mb: 1 }} />}
      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}
      {notice && <Alert severity="info" onClose={() => setNotice(null)} sx={{ mb: 2 }}>{notice}</Alert>}

      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Typography variant="subtitle1" fontWeight={700} gutterBottom>With the reps now</Typography>
          {holding.length === 0 ? (
            <Typography variant="body2" color="text.secondary">Nobody is holding collected money.</Typography>
          ) : (
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Rep</TableCell><TableCell align="right">Cash</TableCell><TableCell align="right">Cheques</TableCell>
                  {!compact && <TableCell align="right">UPI today</TableCell>}<TableCell align="right">Short</TableCell><TableCell />
                </TableRow>
              </TableHead>
              <TableBody>
                {holding.map((m) => (
                  <TableRow key={m.member_id}>
                    <TableCell>{m.name}</TableCell>
                    <TableCell align="right">{money(m.cash)}</TableCell>
                    <TableCell align="right">{m.cheque_count ? `${money(m.cheque)} (${m.cheque_count})` : '—'}</TableCell>
                    {!compact && <TableCell align="right">{m.upi_today ? money(m.upi_today) : '—'}</TableCell>}
                    <TableCell align="right" sx={{ color: m.shortage_open ? 'error.main' : undefined }}>{m.shortage_open ? money(m.shortage_open) : '—'}</TableCell>
                    <TableCell align="right">
                      <Button size="small" variant="outlined" disabled={busy || (m.cash === 0 && m.cheque === 0)}
                        onClick={() => setReceive({ m, counted: '', cheques: m.cheque_count > 0, note: '' })}>Receive</Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            UPI goes to the bank account, so it is never expected in cash.
          </Typography>
        </CardContent>
      </Card>

      {open.length > 0 && (
        <Card variant="outlined" sx={{ mb: 2, borderColor: 'error.main' }}>
          <CardContent>
            <Typography variant="subtitle1" fontWeight={700} gutterBottom>Open shortages</Typography>
            {open.map((h) => (
              <Stack key={h.id} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} sx={{ mb: 1 }}>
                <Typography variant="body2" sx={{ flexGrow: 1 }}>
                  <b>{h.member_name}</b> · {when(h.created_at)}: expected {money(h.cash_expected)}, received {money(h.cash_counted)} · <b>{money(h.shortage_open)} open</b>
                </Typography>
                <Button size="small" variant="outlined" onClick={() => setResolve({ h, action: 'paid', amount: String(h.shortage_open), note: '', evidence: '' })}>Resolve</Button>
              </Stack>
            ))}
          </CardContent>
        </Card>
      )}

      {!compact && (
        <Card>
          <CardContent>
            <Typography variant="subtitle1" fontWeight={700} gutterBottom>Handovers (30 days)</Typography>
            {handovers.length === 0 ? <Typography variant="body2" color="text.secondary">None yet.</Typography> : (
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>When</TableCell><TableCell>Rep</TableCell><TableCell align="right">Expected cash</TableCell>
                    <TableCell align="right">Received</TableCell><TableCell align="right">Cheques</TableCell><TableCell align="right">Difference</TableCell><TableCell>Status</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {handovers.map((h) => (
                    <TableRow key={h.id}>
                      <TableCell>{when(h.created_at)}</TableCell>
                      <TableCell>{h.member_name}</TableCell>
                      <TableCell align="right">{money(h.cash_expected)}</TableCell>
                      <TableCell align="right">{money(h.cash_counted)}</TableCell>
                      <TableCell align="right">{h.cheques_count ? `${money(h.cheques_amount)} (${h.cheques_count})` : '—'}</TableCell>
                      <TableCell align="right" sx={{ color: h.difference < 0 ? 'error.main' : h.difference > 0 ? 'warning.main' : undefined }}>
                        {h.difference ? `${h.difference > 0 ? '+' : '-'}${money(Math.abs(h.difference))}` : '—'}
                      </TableCell>
                      <TableCell>
                        <Chip size="small" color={h.status === 'short' ? 'error' : 'success'} label={h.status === 'short' ? `${money(h.shortage_open)} open` : 'Settled'} />
                        {h.events.filter((e) => e.action !== 'recorded').map((e, i) => (
                          <Typography key={i} variant="caption" display="block">{ACTION_LABEL[e.action]} {money(e.amount)}: {e.note}{e.evidence ? ` (${e.evidence})` : ''}</Typography>
                        ))}
                        {h.note && <Typography variant="caption" display="block" color="text.secondary">{h.note}</Typography>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      )}

      <Dialog open={!!receive} onClose={() => !busy && setReceive(null)} fullWidth maxWidth="xs">
        <DialogTitle>Receive from {receive?.m.name}</DialogTitle>
        <DialogContent dividers>
          {receive && (
            <Stack spacing={2}>
              <Typography variant="body2">
                Cash receipts not handed over: <b>{money(receive.m.cash)}</b> ({receive.m.receipts.filter((x) => x.method === 'cash').length} receipt(s)).
              </Typography>
              <TextField label="Cash counted" type="number" value={receive.counted} onChange={(e) => setReceive({ ...receive, counted: e.target.value })} inputProps={{ min: 0 }} />
              {receive.m.cheque_count > 0 && (
                <FormControlLabel control={<Switch checked={receive.cheques} onChange={(e) => setReceive({ ...receive, cheques: e.target.checked })} />}
                  label={`Cheques received too: ${money(receive.m.cheque)} (${receive.m.cheque_count})`} />
              )}
              {diff !== null && (
                <Alert severity={diff === 0 ? 'success' : diff < 0 ? 'error' : 'warning'}>
                  {diff === 0 ? 'Matches the receipts.' : diff < 0 ? `${money(-diff)} short. It stays open until resolved; the receipts do not change.` : `${money(diff)} more than the receipts.`}
                </Alert>
              )}
              <TextField label={diff !== null && diff > 0 ? 'Why (required)' : 'Note (optional)'} value={receive.note} onChange={(e) => setReceive({ ...receive, note: e.target.value })} inputProps={{ maxLength: 500 }} />
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReceive(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" onClick={saveReceive} disabled={busy || diff === null}>Save handover</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!resolve} onClose={() => !busy && setResolve(null)} fullWidth maxWidth="xs">
        <DialogTitle>Resolve {resolve ? money(resolve.h.shortage_open) : ''} short · {resolve?.h.member_name}</DialogTitle>
        <DialogContent dividers>
          {resolve && (
            <Stack spacing={2}>
              <TextField select label="What happened" value={resolve.action} onChange={(e) => setResolve({ ...resolve, action: e.target.value as typeof resolve.action })}>
                <MenuItem value="paid">The rep handed over the rest (or part of it)</MenuItem>
                <MenuItem value="salary_deduction">Deduct from salary</MenuItem>
                <MenuItem value="write_off">Write off</MenuItem>
              </TextField>
              {resolve.action === 'paid' && (
                <TextField label="Amount received now" type="number" value={resolve.amount} onChange={(e) => setResolve({ ...resolve, amount: e.target.value })} inputProps={{ min: 0 }} />
              )}
              <TextField label="How it was resolved (required)" value={resolve.note} onChange={(e) => setResolve({ ...resolve, note: e.target.value })} inputProps={{ maxLength: 500 }} />
              <TextField label="Evidence (optional)" placeholder="Slip number, who witnessed it" value={resolve.evidence} onChange={(e) => setResolve({ ...resolve, evidence: e.target.value })} inputProps={{ maxLength: 500 }} />
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setResolve(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" onClick={saveResolve} disabled={busy}>Save</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
