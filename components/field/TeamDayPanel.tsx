'use client';

/**
 * One day of the field team (F10): each rep's route with its stops and visits, route
 * planning (shops in order, visit windows, collection target), reassigning a stop that is
 * not visited yet, and the visits waiting for review. Used by the owner (ERP) and by a
 * supervisor in the rep app; the server decides who may do what.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton,
  LinearProgress, MenuItem, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { ArrowDownward, ArrowUpward, Close } from '@mui/icons-material';
import {
  StopInput, TeamDay, TeamMember, TeamRoute, TeamStop, cancelRoute, reassignStop, resolveConflict, saveRoute, teamCustomers, teamDay, teamMembers,
} from '@/lib/repositories/field-team';

const money = (v: number) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const time = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '');
const hhmm = (t: string | null) => (t ? t.slice(0, 5) : '');

const STOP_COLOR: Record<string, 'default' | 'success' | 'warning' | 'info'> = { pending: 'default', visited: 'success', skipped: 'warning', reassigned: 'info' };
const STOP_LABEL: Record<string, string> = { pending: 'To visit', visited: 'Visited', skipped: 'Skipped', reassigned: 'Moved' };
const LOCATION_LABEL: Record<string, string> = { gps: 'GPS', manual: 'No GPS (reason given)', off: 'Location off', none: 'No location' };

export function istToday(): string {
  return new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
}

interface Props { sellerId: string; compact?: boolean }

interface EditStop { customer_id: string; name: string; window_start: string; window_end: string; locked: boolean }
interface Editor { routeId: string | null; memberId: string; name: string; target: string; notes: string; stops: EditStop[] }

export default function TeamDayPanel({ sellerId, compact }: Props) {
  const [date, setDate] = useState(istToday());
  const [day, setDay] = useState<TeamDay | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [options, setOptions] = useState<{ id: string; name: string; address: string | null }[]>([]);
  const [term, setTerm] = useState('');
  const [reassign, setReassign] = useState<{ stop: TeamStop; from: TeamRoute; to: string; note: string } | null>(null);
  const [review, setReview] = useState<{ id: string; decision: 'accept' | 'reject'; note: string } | null>(null);

  const load = useCallback(async () => {
    if (!sellerId) return;
    setLoading(true);
    try {
      const [d, m] = await Promise.all([teamDay(sellerId, date), teamMembers(sellerId)]);
      setDay(d);
      setMembers(m);
      setError(null);
    } catch (e: any) {
      setError(e?.message || 'Could not load the team day');
    } finally {
      setLoading(false);
    }
  }, [sellerId, date]);
  useEffect(() => { void load(); }, [load]);

  useEffect(() => {
    if (!editor) return;
    let cancelled = false;
    const t = setTimeout(() => {
      teamCustomers(sellerId, term).then((rows) => { if (!cancelled) setOptions(rows); }).catch(() => undefined);
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [editor, term, sellerId]);

  const act = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
      await load();
      return true;
    } catch (e: any) {
      setError(e?.message || 'That did not work');
      return false;
    } finally {
      setBusy(false);
    }
  };

  const past = date < istToday();
  const activeMembers = members.filter((m) => m.status !== 'disabled');
  const withRoute = new Set((day?.routes || []).map((r) => r.member_id));

  const openNew = () => {
    const free = activeMembers.find((m) => !withRoute.has(m.id));
    setEditor({ routeId: null, memberId: free?.id ?? '', name: '', target: '', notes: '', stops: [] });
    setTerm('');
  };
  const openEdit = (r: TeamRoute) => setEditor({
    routeId: r.id, memberId: r.member_id, name: r.name ?? '', target: r.collection_target ? String(r.collection_target) : '', notes: r.notes ?? '',
    stops: r.stops.filter((s) => s.status !== 'reassigned').map((s) => ({
      customer_id: s.customer_id, name: s.customer_name, window_start: hhmm(s.window_start), window_end: hhmm(s.window_end), locked: s.status !== 'pending',
    })),
  });
  const move = (i: number, d: -1 | 1) => setEditor((e) => {
    if (!e) return e;
    const stops = [...e.stops];
    const k = i + d;
    if (k < 0 || k >= stops.length) return e;
    [stops[i], stops[k]] = [stops[k], stops[i]];
    return { ...e, stops };
  });
  const saveEditor = async () => {
    if (!editor) return;
    if (!editor.memberId) return setError('Choose the rep');
    const stops: StopInput[] = editor.stops.map((s) => ({ customer_id: s.customer_id, window_start: s.window_start || null, window_end: s.window_end || null }));
    const target = Number(editor.target || 0);
    if (!Number.isFinite(target) || target < 0) return setError('The collection target must be zero or more');
    const done = await act(() => saveRoute(sellerId, {
      routeId: editor.routeId, memberId: editor.memberId, date, name: editor.name, collectionTarget: target, stops, notes: editor.notes,
    }));
    if (done) setEditor(null);
  };

  return (
    <Box>
      <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} sx={{ mb: 2 }}>
        <TextField type="date" size="small" label="Day" value={date} onChange={(e) => setDate(e.target.value)} InputLabelProps={{ shrink: true }} />
        <Box sx={{ flexGrow: 1 }} />
        <Button onClick={() => void load()} disabled={loading}>Refresh</Button>
        <Button variant="contained" onClick={openNew} disabled={past || activeMembers.length === 0}>Assign a route</Button>
      </Stack>
      {loading && <LinearProgress sx={{ mb: 1 }} />}
      {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}
      {members.length === 0 && !loading && (
        <Alert severity="info" sx={{ mb: 2 }}>Add your reps first (Field team → Team). Each rep signs in on their own phone.</Alert>
      )}

      {(day?.conflicts.length ?? 0) > 0 && (
        <Card variant="outlined" sx={{ mb: 2, borderColor: 'warning.main' }}>
          <CardContent>
            <Typography variant="subtitle1" fontWeight={700} gutterBottom>Visits waiting for review</Typography>
            {day!.conflicts.map((k) => (
              <Stack key={k.id} direction={{ xs: 'column', sm: 'row' }} spacing={1} alignItems={{ sm: 'center' }} sx={{ mb: 1 }}>
                <Typography variant="body2" sx={{ flexGrow: 1 }}>
                  <b>{k.member_name}</b> at {k.customer_name ?? 'a shop'} {k.check_in_at ? `(${time(k.check_in_at)})` : ''}: {k.message}
                  {k.outcome ? ` · outcome: ${k.outcome}` : ''}
                </Typography>
                <Button size="small" variant="outlined" onClick={() => setReview({ id: k.id, decision: 'accept', note: '' })}>Accept as a visit</Button>
                <Button size="small" color="error" onClick={() => setReview({ id: k.id, decision: 'reject', note: '' })}>Reject</Button>
              </Stack>
            ))}
            <Typography variant="caption" color="text.secondary">
              Accepting records the visit for the rep who made it. The shop stays with whoever it is assigned to now.
            </Typography>
          </CardContent>
        </Card>
      )}

      {day && day.routes.length === 0 && !loading && (
        <Typography variant="body2" color="text.secondary">No routes on this day.</Typography>
      )}
      {day?.routes.map((r) => {
        const visited = r.stops.filter((s) => s.status === 'visited').length;
        const assigned = r.stops.filter((s) => s.status !== 'reassigned').length;
        return (
          <Card key={r.id} sx={{ mb: 2 }}>
            <CardContent>
              <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ mb: 1 }}>
                <Typography variant="subtitle1" fontWeight={700}>{r.member_name}</Typography>
                {r.name && <Typography variant="body2" color="text.secondary">{r.name}</Typography>}
                <Chip size="small" label={r.status === 'planned' ? 'Not started' : r.status === 'started' ? `Started ${time(r.started_at)}` : `Finished ${time(r.finished_at)}`}
                  color={r.status === 'finished' ? 'success' : r.status === 'started' ? 'info' : 'default'} />
                <Typography variant="body2" color="text.secondary">{visited} of {assigned} visited{r.collection_target ? ` · collect ${money(r.collection_target)}` : ''}</Typography>
                <Box sx={{ flexGrow: 1 }} />
                {!past && r.status !== 'finished' && <Button size="small" onClick={() => openEdit(r)}>Edit</Button>}
                {!past && r.status !== 'finished' && visited === 0 && (
                  <Button size="small" color="error" onClick={() => {
                    const reason = prompt('Why is this route cancelled?');
                    if (reason) void act(() => cancelRoute(sellerId, r.id, reason));
                  }}>Cancel</Button>
                )}
              </Stack>
              <Table size="small">
                {!compact && (
                  <TableHead><TableRow><TableCell>#</TableCell><TableCell>Shop</TableCell><TableCell>Window</TableCell><TableCell>Status</TableCell><TableCell>Visit</TableCell><TableCell /></TableRow></TableHead>
                )}
                <TableBody>
                  {r.stops.map((s) => (
                    <TableRow key={s.stop_id} sx={s.status === 'reassigned' ? { opacity: 0.6 } : undefined}>
                      {!compact && <TableCell>{s.sequence}</TableCell>}
                      <TableCell>{s.customer_name}</TableCell>
                      {!compact && <TableCell>{s.window_start || s.window_end ? `${hhmm(s.window_start)}–${hhmm(s.window_end)}` : ''}</TableCell>}
                      <TableCell>
                        <Chip size="small" color={STOP_COLOR[s.status]} label={s.status === 'reassigned' && s.moved_to ? `Moved to ${s.moved_to}` : STOP_LABEL[s.status]} />
                        {s.status === 'skipped' && s.skip_reason && <Typography variant="caption" display="block">{s.skip_reason}</Typography>}
                      </TableCell>
                      <TableCell>
                        {(s.booked > 0 || s.collected > 0 || s.held_orders > 0) && (
                          <Typography variant="body2" color="success.main">
                            {s.booked > 0 ? `Booked ${money(s.booked)}` : ''}{s.booked > 0 && s.collected > 0 ? ' · ' : ''}
                            {s.collected > 0 ? `Collected ${money(s.collected)}` : ''}
                            {s.held_orders > 0 ? ` · ${s.held_orders} order${s.held_orders === 1 ? '' : 's'} held for review` : ''}
                          </Typography>
                        )}
                        {s.visit && (
                          <Typography variant="body2">
                            {time(s.visit.check_in_at)}{s.visit.outcome ? ` · ${s.visit.outcome}` : ''}
                            <Typography component="span" variant="caption" color="text.secondary" display="block">
                              {LOCATION_LABEL[s.visit.location_source ?? 'none'] ?? ''}{s.visit.manual_location_reason ? `: ${s.visit.manual_location_reason}` : ''}
                            </Typography>
                          </Typography>
                        )}
                      </TableCell>
                      <TableCell align="right">
                        {s.status === 'pending' && !past && activeMembers.length > 1 && (
                          <Button size="small" onClick={() => setReassign({ stop: s, from: r, to: '', note: '' })}>Reassign</Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        );
      })}

      {/* Route editor */}
      <Dialog open={!!editor} onClose={() => !busy && setEditor(null)} maxWidth="md" fullWidth>
        <DialogTitle>{editor?.routeId ? 'Edit route' : 'Assign a route'} · {date}</DialogTitle>
        <DialogContent dividers>
          {editor && (
            <Stack spacing={2}>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
                <TextField select size="small" label="Rep" value={editor.memberId} disabled={!!editor.routeId} sx={{ minWidth: 200 }}
                  onChange={(e) => setEditor({ ...editor, memberId: e.target.value })}>
                  {activeMembers.map((m) => (
                    <MenuItem key={m.id} value={m.id} disabled={!editor.routeId && withRoute.has(m.id)}>
                      {m.name}{m.status === 'invited' ? ' (not signed in yet)' : ''}{!editor.routeId && withRoute.has(m.id) ? ' · has a route' : ''}
                    </MenuItem>
                  ))}
                </TextField>
                <TextField size="small" label="Route or territory" value={editor.name} onChange={(e) => setEditor({ ...editor, name: e.target.value })} inputProps={{ maxLength: 80 }} />
                <TextField size="small" type="number" label="Collection target ₹" value={editor.target} onChange={(e) => setEditor({ ...editor, target: e.target.value })} inputProps={{ min: 0 }} />
              </Stack>
              <Autocomplete
                options={options.filter((o) => !editor.stops.some((s) => s.customer_id === o.id))}
                getOptionLabel={(o) => `${o.name}${o.address ? ` · ${o.address}` : ''}`}
                onInputChange={(_, v) => setTerm(v)}
                onChange={(_, o) => o && setEditor({ ...editor, stops: [...editor.stops, { customer_id: o.id, name: o.name, window_start: '', window_end: '', locked: false }] })}
                value={null}
                renderInput={(p) => <TextField {...p} size="small" label="Add a shop" />}
              />
              {editor.stops.length === 0 ? (
                <Typography variant="body2" color="text.secondary">Add the shops in the order the rep should visit them.</Typography>
              ) : (
                <Table size="small">
                  <TableBody>
                    {editor.stops.map((s, i) => (
                      <TableRow key={s.customer_id}>
                        <TableCell sx={{ width: 30 }}>{i + 1}</TableCell>
                        <TableCell>{s.name}{s.locked && <Typography variant="caption" color="text.secondary" display="block">Visited or skipped: stays on the route</Typography>}</TableCell>
                        <TableCell sx={{ width: 120 }}>
                          <TextField type="time" size="small" label="From" InputLabelProps={{ shrink: true }} value={s.window_start} disabled={s.locked}
                            onChange={(e) => setEditor({ ...editor, stops: editor.stops.map((x, k) => (k === i ? { ...x, window_start: e.target.value } : x)) })} />
                        </TableCell>
                        <TableCell sx={{ width: 120 }}>
                          <TextField type="time" size="small" label="To" InputLabelProps={{ shrink: true }} value={s.window_end} disabled={s.locked}
                            onChange={(e) => setEditor({ ...editor, stops: editor.stops.map((x, k) => (k === i ? { ...x, window_end: e.target.value } : x)) })} />
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          <IconButton size="small" onClick={() => move(i, -1)} aria-label="Earlier"><ArrowUpward fontSize="small" /></IconButton>
                          <IconButton size="small" onClick={() => move(i, 1)} aria-label="Later"><ArrowDownward fontSize="small" /></IconButton>
                          <IconButton size="small" disabled={s.locked} aria-label="Remove"
                            onClick={() => setEditor({ ...editor, stops: editor.stops.filter((_, k) => k !== i) })}><Close fontSize="small" /></IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
              <TextField size="small" label="Notes for the rep (optional)" value={editor.notes} onChange={(e) => setEditor({ ...editor, notes: e.target.value })} inputProps={{ maxLength: 500 }} />
            </Stack>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setEditor(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" onClick={saveEditor} disabled={busy}>Save route</Button>
        </DialogActions>
      </Dialog>

      {/* Reassign */}
      <Dialog open={!!reassign} onClose={() => !busy && setReassign(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Give {reassign?.stop.customer_name} to another rep</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ pt: 1 }}>
            <TextField select size="small" label="To" value={reassign?.to ?? ''} onChange={(e) => reassign && setReassign({ ...reassign, to: e.target.value })}>
              {activeMembers.filter((m) => m.id !== reassign?.from.member_id).map((m) => <MenuItem key={m.id} value={m.id}>{m.name}</MenuItem>)}
            </TextField>
            <TextField size="small" label="Note (optional)" value={reassign?.note ?? ''} onChange={(e) => reassign && setReassign({ ...reassign, note: e.target.value })} />
            <Typography variant="caption" color="text.secondary">
              If {reassign?.from.member_name} is offline and records this visit anyway, it comes here for review. The new assignment stays.
            </Typography>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReassign(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" disabled={busy || !reassign?.to}
            onClick={async () => { if (reassign && await act(() => reassignStop(sellerId, reassign.stop.stop_id, reassign.to, reassign.note))) setReassign(null); }}>
            Reassign
          </Button>
        </DialogActions>
      </Dialog>

      {/* Conflict review */}
      <Dialog open={!!review} onClose={() => !busy && setReview(null)} maxWidth="xs" fullWidth>
        <DialogTitle>{review?.decision === 'accept' ? 'Accept this visit' : 'Reject this visit'}</DialogTitle>
        <DialogContent>
          <TextField fullWidth sx={{ mt: 1 }} label="Why (required)" value={review?.note ?? ''} onChange={(e) => review && setReview({ ...review, note: e.target.value })} inputProps={{ maxLength: 300 }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReview(null)} disabled={busy}>Cancel</Button>
          <Button variant="contained" color={review?.decision === 'accept' ? 'primary' : 'error'} disabled={busy || (review?.note.trim().length ?? 0) < 3}
            onClick={async () => { if (review && await act(() => resolveConflict(sellerId, review.id, review.decision, review.note))) setReview(null); }}>
            {review?.decision === 'accept' ? 'Accept' : 'Reject'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
