'use client';

/**
 * The rep app (F10), for a phone: today's route, check in at each shop, record the
 * outcome, skip, next shop, finish the day. Supervisors also get the Team tab.
 *
 * Visits are saved on the phone first with their own id and sent when there is a
 * connection (lib/services/field/visit-queue.ts); sending twice is one visit. The day is
 * cached on the phone so the route shows offline. Location is read only after the phone
 * asks the rep, and only as the seller's rule allows.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Alert, AppBar, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, LinearProgress,
  ListItemIcon, Menu, MenuItem, Stack, Tab, Tabs, TextField, Toolbar, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import { CloudOff, DoNotDisturbOn, MoreVert, Phone, Place } from '@mui/icons-material';
import { ThemeProvider, createTheme, type Theme } from '@mui/material/styles';
import { createClient } from '@/lib/supabase';
import {
  Custody, RepDay, RepStop, Team, finishDay, myTeams, recordVisit, repCash, repDay, skipStop, startDay, toRepDay,
} from '@/lib/repositories/field-team';
import { QueuedVisit, dismissQueued, enqueueVisit, flushVisits, isNetworkError, listQueued, pendingCount } from '@/lib/services/field/visit-queue';
import { readJson, writeJson, localId } from '@/lib/services/pos-counter/local-store';
import TeamDayPanel from '@/components/field/TeamDayPanel';
import RepOrderDialog from '@/components/field/RepOrderDialog';
import RepCollectDialog from '@/components/field/RepCollectDialog';
import CashHandoverPanel from '@/components/field/CashHandoverPanel';

const money = (v: number | null | undefined) => `₹${Number(v ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`;
const hhmm = (t: string | null) => (t ? t.slice(0, 5) : '');
const time = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }) : '');
const OUTCOMES = [
  ['order', 'Order taken'], ['payment', 'Payment collected'], ['no_order', 'No order'], ['closed', 'Shop closed'], ['other', 'Other'],
] as const;
const NO_ORDER_REASONS = ['Stock still available', 'Owner not present', 'Cash crunch', 'Price too high', 'Bought from competitor'];
const TEAM_KEY = 'dukaaon-rep-team:v1';
const dayKey = (sellerId: string, memberId: string) => `dukaaon-rep-day:v1:${sellerId}:${memberId}`;

type Geo = { latitude: number; longitude: number; accuracy_m: number } | null;

function readLocation(): Promise<Geo> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return resolve(null);
    // Some phones never answer at all (no position and no error) when location is off or
    // the permission prompt is left open: give up after 15 s so the visit can still be saved.
    const giveUp = setTimeout(() => resolve(null), 15000);
    navigator.geolocation.getCurrentPosition(
      (p) => { clearTimeout(giveUp); resolve({ latitude: Math.round(p.coords.latitude * 1e6) / 1e6, longitude: Math.round(p.coords.longitude * 1e6) / 1e6, accuracy_m: Math.round(p.coords.accuracy) }); },
      () => { clearTimeout(giveUp); resolve(null); },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 60000 }
    );
  });
}

// The rep app on a phone: thumb-sized buttons, and none of the console's offset shadow and
// hover lift. A nested theme, so dialogs and menus (rendered outside the page) follow it.
const repTheme = (outer: Theme) => createTheme(outer, {
  components: {
    MuiButton: {
      styleOverrides: {
        root: { minHeight: 48, borderRadius: 12 },
        contained: { boxShadow: 'none', '&:hover': { boxShadow: 'none', transform: 'none' }, '&:active': { boxShadow: 'none', transform: 'none' } },
      },
    },
    MuiMenuItem: { styleOverrides: { root: { minHeight: 48 } } },
  },
});

export default function RepAppPage() {
  return (
    <ThemeProvider theme={repTheme}>
      <RepApp />
    </ThemeProvider>
  );
}

function RepApp() {
  const router = useRouter();
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const [teams, setTeams] = useState<Team[] | null>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [day, setDay] = useState<RepDay | null>(null);
  const [online, setOnline] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [queue, setQueue] = useState<QueuedVisit[]>([]);
  const [tab, setTab] = useState<'today' | 'team'>('today');
  const [active, setActive] = useState<RepStop | null>(null);
  const [form, setForm] = useState({ outcome: 'order', reason: NO_ORDER_REASONS[0], notes: '', manual: '' });
  const [geo, setGeo] = useState<Geo | 'pending' | 'denied'>(null);
  const [checkIn, setCheckIn] = useState<{ id: string; at: string } | null>(null);
  const [skip, setSkip] = useState<{ stop: RepStop; reason: string } | null>(null);
  const [more, setMore] = useState<{ el: HTMLElement; stop: RepStop } | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [ordering, setOrdering] = useState<RepStop | null>(null);
  const [collecting, setCollecting] = useState<RepStop | null>(null);
  const [myCash, setMyCash] = useState<Custody | null>(null);
  const flushing = useRef(false);

  // Who is signed in, and on which team.
  useEffect(() => {
    (async () => {
      const { data } = await createClient().auth.getSession();
      if (!data.session) return router.replace('/rep/login');
      try {
        const t = await myTeams();
        setTeams(t);
        const saved = readJson<string | null>(TEAM_KEY, null);
        setTeam(t.find((x) => x.member_id === saved) ?? t[0] ?? null);
      } catch (e) {
        // Offline: use the last team on this phone.
        const saved = readJson<Team | null>(`${TEAM_KEY}:obj`, null);
        if (saved && isNetworkError(e)) { setTeams([saved]); setTeam(saved); } else setError('Could not load your team');
      }
    })();
  }, [router]);
  useEffect(() => {
    if (!team) return;
    writeJson(TEAM_KEY, team.member_id);
    writeJson(`${TEAM_KEY}:obj`, team);
  }, [team]);

  useEffect(() => {
    const set = () => setOnline(navigator.onLine !== false);
    set();
    window.addEventListener('online', set);
    window.addEventListener('offline', set);
    return () => { window.removeEventListener('online', set); window.removeEventListener('offline', set); };
  }, []);

  const sellerId = team?.seller_id ?? '';
  const memberId = team?.member_id ?? '';

  const loadDay = useCallback(async () => {
    if (!sellerId || !memberId) return;
    setLoading(true);
    try {
      const d = await repDay(sellerId);
      setDay(d);
      repCash(sellerId).then(setMyCash).catch(() => undefined);
      writeJson(dayKey(sellerId, memberId), d);
      setError(null);
    } catch (e: any) {
      const cached = readJson<RepDay | null>(dayKey(sellerId, memberId), null);
      // Normalised again: a copy saved by an older version may lack newer fields.
      if (cached && isNetworkError(e)) { setDay(toRepDay(cached)); setNotice('Offline: showing the route saved on this phone.'); }
      else setError(e?.message || 'Could not load your route');
    } finally {
      setLoading(false);
    }
  }, [sellerId, memberId]);

  const flush = useCallback(async () => {
    if (!sellerId || !memberId || flushing.current) return;
    flushing.current = true;
    try {
      const rows = await flushVisits(sellerId, memberId, (p) => recordVisit(sellerId, p));
      setQueue(rows);
      if (rows.some((r) => r.state === 'sent')) await loadDay();
    } finally {
      flushing.current = false;
    }
  }, [sellerId, memberId, loadDay]);

  useEffect(() => {
    if (!sellerId || !memberId) return;
    setQueue(listQueued(sellerId, memberId));
    void loadDay().then(() => flush());
  }, [sellerId, memberId, loadDay, flush]);
  useEffect(() => { if (online) void flush(); }, [online, flush]);

  // Stops with visits saved on the phone but not on the server yet count as visited here.
  const queuedStops = useMemo(() => new Set(queue.filter((q) => q.state === 'pending' || q.state === 'sent').map((q) => q.payload.stop_id)), [queue]);
  const stops = day?.stops ?? [];
  const next = stops.find((s) => s.status === 'pending' && !queuedStops.has(s.stop_id));
  const mode = day?.location_mode ?? 'ask';

  const openStop = async (s: RepStop) => {
    setActive(s);
    // What happened is usually what was already done at the shop.
    const outcome = s.orders.length > 0 ? 'order' : s.collections.length > 0 ? 'payment' : 'order';
    setForm({ outcome, reason: NO_ORDER_REASONS[0], notes: '', manual: '' });
    setCheckIn({ id: localId(`v-${memberId.slice(0, 8)}`), at: new Date().toISOString() });
    if (mode === 'off') { setGeo(null); return; }
    setGeo('pending');
    const g = await readLocation();
    setGeo(g ?? 'denied');
  };

  const saveVisit = () => {
    if (!active || !checkIn) return;
    const located = geo && geo !== 'pending' && geo !== 'denied' ? geo : null;
    if (mode === 'ask' && !located && form.manual.trim().length < 3) return setError('No location: say where you are');
    const outcome = form.outcome === 'no_order' ? `No order: ${form.reason}` : OUTCOMES.find(([k]) => k === form.outcome)?.[1] ?? form.outcome;
    try {
      enqueueVisit(sellerId, memberId, {
        client_visit_id: checkIn.id, stop_id: active.stop_id, check_in_at: checkIn.at, check_out_at: new Date().toISOString(),
        latitude: located?.latitude ?? null, longitude: located?.longitude ?? null, accuracy_m: located?.accuracy_m ?? null,
        manual_location_reason: located ? null : form.manual.trim() || null, outcome, notes: form.notes.trim() || null,
      }, active.customer.name);
      setQueue(listQueued(sellerId, memberId));
      setActive(null);
      setError(null);
      setNotice(`Visit to ${active.customer.name} saved${online ? '' : ' on this phone; it will be sent when you are online'}.`);
      void flush();
    } catch (e: any) {
      setError(e?.message || 'Could not save the visit');
    }
  };

  const act = async (fn: () => Promise<unknown>, done?: string) => {
    try {
      await fn();
      if (done) setNotice(done);
      await loadDay();
    } catch (e: any) {
      setError(isNetworkError(e) ? 'No connection. Try again when you are online.' : e?.message || 'That did not work');
    }
  };

  const signOut = async () => {
    if (pendingCount(queue) > 0 && !confirm(`${pendingCount(queue)} visit(s) are not sent yet and will be lost. Sign out anyway?`)) return;
    await createClient().auth.signOut().catch(() => undefined);
    router.replace('/rep/login');
  };

  if (teams && teams.length === 0) {
    return (
      <Box sx={{ p: 3 }}>
        <Alert severity="warning">You are not on any team, or your access was turned off.</Alert>
        <Button sx={{ mt: 2 }} onClick={signOut}>Sign out</Button>
      </Box>
    );
  }

  const waiting = pendingCount(queue);
  const problems = queue.filter((q) => q.state === 'conflict' || q.state === 'failed');
  const visitedCount = stops.filter((s) => s.status === 'visited' || queuedStops.has(s.stop_id)).length;

  return (
    <Box sx={{ minHeight: '100vh', bgcolor: 'grey.100', pb: 'calc(32px + env(safe-area-inset-bottom))' }}>
      <AppBar position="sticky" color="primary" elevation={0} sx={{ borderRadius: 0, pt: 'env(safe-area-inset-top)' }}>
        <Toolbar sx={{ gap: 1 }}>
          <Box sx={{ flexGrow: 1, minWidth: 0 }}>
            <Typography variant="subtitle1" fontWeight={700} noWrap>{team?.business_name ?? 'DukaaOn'}</Typography>
            <Typography variant="caption" noWrap>{team?.display_name}{day ? ` · ${new Date(`${day.date}T00:00:00`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' })}` : ''}</Typography>
          </Box>
          {!online && <CloudOff fontSize="small" />}
          {waiting > 0 && <Chip size="small" color="warning" label={`${waiting} to send`} />}
          <Button color="inherit" size="small" onClick={signOut}>Sign out</Button>
        </Toolbar>
        {team?.role === 'supervisor' && (
          <Tabs value={tab} onChange={(_, v) => setTab(v)} textColor="inherit" indicatorColor="secondary" variant="fullWidth">
            <Tab value="today" label="My day" />
            <Tab value="team" label="Team" />
          </Tabs>
        )}
      </AppBar>
      {loading && <LinearProgress />}
      <Box sx={{ p: 2, maxWidth: 720, mx: 'auto' }}>
        {teams && teams.length > 1 && (
          <TextField select fullWidth size="small" label="Team" value={team?.member_id ?? ''} sx={{ mb: 2, bgcolor: 'white' }}
            onChange={(e) => setTeam(teams.find((t) => t.member_id === e.target.value) ?? null)}>
            {teams.map((t) => <MenuItem key={t.member_id} value={t.member_id}>{t.business_name}</MenuItem>)}
          </TextField>
        )}
        {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}
        {notice && <Alert severity="info" onClose={() => setNotice(null)} sx={{ mb: 2 }}>{notice}</Alert>}
        {problems.map((q) => (
          <Alert key={q.payload.client_visit_id} severity={q.state === 'conflict' ? 'warning' : 'error'} sx={{ mb: 1 }}
            action={<Button color="inherit" size="small" onClick={() => { dismissQueued(sellerId, memberId, q.payload.client_visit_id); setQueue(listQueued(sellerId, memberId)); }}>OK</Button>}>
            {q.customerName} ({time(q.payload.check_in_at)}): {q.message}
          </Alert>
        ))}

        {tab === 'team' && sellerId ? (
          <>
            <TeamDayPanel sellerId={sellerId} compact />
            <Typography variant="h6" sx={{ mt: 3, mb: 1 }}>Cash from the team</Typography>
            <CashHandoverPanel sellerId={sellerId} compact />
          </>
        ) : !day?.route ? (
          <Card><CardContent><Typography>No route for today. Ask your supervisor.</Typography></CardContent></Card>
        ) : (
          <>
            <Card sx={{ mb: 2 }}>
              <CardContent>
                <Typography variant="h6">{day.route.name || 'Today\u2019s route'}</Typography>
                <Typography variant="body2" color="text.secondary">
                  {visitedCount} of {stops.length} shops visited{day.route.collection_target ? ` · collect ${money(day.route.collection_target)}` : ''}
                </Typography>
                <LinearProgress variant="determinate" value={stops.length ? (visitedCount / stops.length) * 100 : 0}
                  aria-label={`${visitedCount} of ${stops.length} shops visited`} sx={{ my: 1, height: 6, borderRadius: 3 }} />
                <Typography variant="body2" color="text.secondary">
                  Booked {money(day.totals.booked)} · collected {money(Object.values(day.totals.collected).reduce((a, b) => a + b, 0))}
                  {Object.entries(day.totals.collected).map(([m, v]) => ` (${m === 'upi' ? 'UPI' : m} ${money(v)})`).join('')}
                </Typography>
                {day.route.notes && <Typography variant="body2" sx={{ mt: 1 }}>{day.route.notes}</Typography>}
                {myCash && (myCash.cash > 0 || myCash.cheque > 0 || myCash.shortage_open > 0) && (
                  <Alert severity={myCash.shortage_open > 0 ? 'warning' : 'info'} sx={{ mt: 1 }}>
                    You hold {money(myCash.cash)} cash{myCash.cheque_count ? ` and ${myCash.cheque_count} cheque(s) for ${money(myCash.cheque)}` : ''} to hand over.
                    {myCash.shortage_open > 0 ? ` ${money(myCash.shortage_open)} short from an earlier handover is still open.` : ''}
                  </Alert>
                )}
                {/* One main action at a time: start the day, then the next shop. */}
                <Stack spacing={1} sx={{ mt: 1.5 }}>
                  {day.route.status === 'planned' && (
                    <Button fullWidth size="large" variant="contained" onClick={() => act(() => startDay(sellerId, day.route!.id), 'Day started')}>Start day</Button>
                  )}
                  {day.route.status === 'started' && next && (
                    <Button fullWidth size="large" variant="contained" color="success" onClick={() => openStop(next)}
                      sx={{ justifyContent: 'center', textAlign: 'center' }}>
                      <Box component="span" sx={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>Check in: {next.customer.name}</Box>
                    </Button>
                  )}
                  {day.route.status === 'started' && !next && stops.length > 0 && (
                    <Typography variant="body2" color="success.main" fontWeight={600}>Every shop on the route is done.</Typography>
                  )}
                  {day.route.status !== 'finished' && (day.route.status === 'started' || visitedCount > 0) && (
                    <Button fullWidth variant={day.route.status === 'started' && !next ? 'contained' : 'text'} onClick={() => setFinishing(true)}>Finish day</Button>
                  )}
                  {day.route.status === 'finished' && <Chip color="success" label={`Day finished ${time(day.route.finished_at)}`} sx={{ alignSelf: 'flex-start' }} />}
                </Stack>
              </CardContent>
            </Card>
            {stops.map((s) => {
              const done = s.status === 'visited' || queuedStops.has(s.stop_id);
              const open = day.route!.status !== 'finished' && s.status !== 'skipped';
              const isNext = next?.stop_id === s.stop_id && day.route!.status === 'started';
              const due = s.credit?.amount_due ?? 0;
              return (
                <Card key={s.stop_id} sx={{ mb: 1.5, opacity: s.status === 'skipped' ? 0.6 : 1, ...(isNext ? { borderColor: 'success.main', borderWidth: 2 } : {}) }}>
                  <CardContent sx={{ pb: '12px !important' }}>
                    <Stack direction="row" spacing={1.5} alignItems="flex-start">
                      <Box aria-hidden sx={{ width: 28, height: 28, borderRadius: '50%', flexShrink: 0, mt: '1px', display: 'flex', alignItems: 'center', justifyContent: 'center',
                        bgcolor: done ? 'success.main' : 'grey.200', color: done ? 'common.white' : 'text.primary', fontSize: 13, fontWeight: 700 }}>
                        {s.sequence}
                      </Box>
                      <Box sx={{ flexGrow: 1, minWidth: 0 }}>
                        <Typography fontWeight={700} sx={{ lineHeight: 1.3 }}>{s.customer.name}</Typography>
                        {(s.customer.address || s.window_start || s.window_end) && (
                          <Typography variant="body2" color="text.secondary"
                            sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
                            {s.customer.address ?? ''}{s.window_start || s.window_end ? `${s.customer.address ? ' · ' : ''}${hhmm(s.window_start)}–${hhmm(s.window_end)}` : ''}
                          </Typography>
                        )}
                      </Box>
                      <Chip size="small" color={done ? 'success' : s.status === 'skipped' ? 'warning' : 'default'}
                        label={done ? 'Visited' : s.status === 'skipped' ? 'Skipped' : isNext ? 'Next' : 'To visit'} />
                    </Stack>
                    <Box sx={{ pl: '40px', mt: 0.75 }}>
                      {s.credit && (
                        <Typography variant="body2">
                          {due > 0 ? <>Due <b>{money(due)}</b></> : 'Nothing due'}
                          {s.credit.overdue > 0 && <Box component="span" sx={{ color: 'error.main', fontWeight: 700 }}> · {money(s.credit.overdue)} overdue</Box>}
                          {s.credit.available != null ? ` · credit left ${money(s.credit.available)}` : ''}
                          {s.credit.blocked_reason && <Box component="span" sx={{ color: 'error.main', fontWeight: 700 }}> · credit blocked</Box>}
                        </Typography>
                      )}
                      {(s.orders.length > 0 || s.collections.length > 0) && (
                        <Typography variant="body2" color="success.main" fontWeight={600}>
                          {s.orders.map((o) => `${o.so_number} ${money(o.total)}${o.status === 'cancelled' ? ' (cancelled)' : o.held ? ' (held)' : ''}`).join(', ')}
                          {s.orders.length > 0 && s.collections.length > 0 ? ' · ' : ''}
                          {s.collections.map((c) => `collected ${money(c.amount)}`).join(', ')}
                        </Typography>
                      )}
                      {s.status === 'skipped' && s.skip_reason && <Typography variant="body2" color="text.secondary">Skipped: {s.skip_reason}</Typography>}
                    </Box>
                    {open && (
                      <Stack spacing={1} sx={{ mt: 1.5 }}>
                        {!done && (
                          <Button fullWidth variant={isNext ? 'contained' : 'outlined'} color={isNext ? 'success' : 'primary'} onClick={() => openStop(s)}>
                            Check in
                          </Button>
                        )}
                        <Stack direction="row" spacing={1} alignItems="center">
                          <Button variant="outlined" sx={{ flex: 1, px: 1, whiteSpace: 'nowrap' }} disabled={!online} onClick={() => setOrdering(s)}>Order</Button>
                          {/* Nothing owed: nothing to collect (the line above says so). */}
                          {due > 0 && (
                            <Button variant="outlined" sx={{ flex: 1, px: 1, whiteSpace: 'nowrap' }} disabled={!online} onClick={() => setCollecting(s)}>Collect</Button>
                          )}
                          {done && <Button variant="text" sx={{ px: 1.5, whiteSpace: 'nowrap' }} onClick={() => openStop(s)}>Add visit</Button>}
                          {s.customer.phone && (
                            <IconButton component="a" href={`tel:${s.customer.phone}`} aria-label={`Call ${s.customer.name}`} sx={{ width: 48, height: 48 }}><Phone /></IconButton>
                          )}
                          {((s.customer.latitude != null && s.customer.longitude != null) || (!done && s.status === 'pending')) && (
                            <IconButton aria-label={`More for ${s.customer.name}`} onClick={(ev) => setMore({ el: ev.currentTarget, stop: s })} sx={{ width: 48, height: 48 }}><MoreVert /></IconButton>
                          )}
                        </Stack>
                      </Stack>
                    )}
                  </CardContent>
                </Card>
              );
            })}
            <Menu anchorEl={more?.el ?? null} open={!!more} onClose={() => setMore(null)}>
              {more && more.stop.customer.latitude != null && more.stop.customer.longitude != null && (
                <MenuItem component="a" href={`https://maps.google.com/?q=${more.stop.customer.latitude},${more.stop.customer.longitude}`} target="_blank" rel="noopener"
                  onClick={() => setMore(null)} sx={{ minHeight: 48 }}>
                  <ListItemIcon><Place fontSize="small" /></ListItemIcon>Open in Maps
                </MenuItem>
              )}
              {more && more.stop.status === 'pending' && !queuedStops.has(more.stop.stop_id) && (
                <MenuItem onClick={() => { const s = more.stop; setMore(null); setSkip({ stop: s, reason: '' }); }} sx={{ minHeight: 48, color: 'warning.dark' }}>
                  <ListItemIcon><DoNotDisturbOn fontSize="small" color="warning" /></ListItemIcon>Skip this shop
                </MenuItem>
              )}
            </Menu>
          </>
        )}
      </Box>

      {/* Visit */}
      <Dialog open={!!active} onClose={() => setActive(null)} fullScreen={fullScreen} fullWidth maxWidth="sm">
        <DialogTitle>{active?.customer.name}</DialogTitle>
        <DialogContent dividers>
          <Stack spacing={2}>
            <Typography variant="body2">Checked in {time(checkIn?.at)}.</Typography>
            {mode !== 'off' && geo === 'pending' && <Alert severity="info">Reading your location (the phone may ask for permission)…</Alert>}
            {mode !== 'off' && geo && geo !== 'pending' && geo !== 'denied' && <Alert severity="success">Location recorded (within {geo.accuracy_m} m).</Alert>}
            {mode !== 'off' && geo === 'denied' && (
              mode === 'required' ? (
                <Alert severity="warning">No location. Your seller requires it: this visit will go to your supervisor for review. Turn location on and reopen to retry.</Alert>
              ) : (
                <>
                  <Alert severity="warning">No location (turned off or not allowed).</Alert>
                  <TextField size="small" label="Where are you? (required)" placeholder="At the shop, GPS off" value={form.manual}
                    onChange={(e) => setForm({ ...form, manual: e.target.value })} inputProps={{ maxLength: 300 }} />
                </>
              )
            )}
            <TextField select size="small" label="What happened" value={form.outcome} onChange={(e) => setForm({ ...form, outcome: e.target.value })}>
              {OUTCOMES.map(([k, l]) => <MenuItem key={k} value={k}>{l}</MenuItem>)}
            </TextField>
            {form.outcome === 'no_order' && (
              <TextField select size="small" label="Why no order" value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })}>
                {NO_ORDER_REASONS.map((r) => <MenuItem key={r} value={r}>{r}</MenuItem>)}
              </TextField>
            )}
            <TextField size="small" multiline minRows={2} label="Notes (optional)" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            {active?.credit && (
              <Typography variant="body2" color="text.secondary">
                Amount due {money(active.credit.amount_due)}{active.credit.available != null ? ` · credit left ${money(active.credit.available)}` : ''}
              </Typography>
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setActive(null)}>Cancel</Button>
          <Button variant="contained" onClick={saveVisit} disabled={geo === 'pending'}>Save visit</Button>
        </DialogActions>
      </Dialog>

      <RepOrderDialog open={!!ordering} sellerId={sellerId} stop={ordering} online={online}
        onClose={() => setOrdering(null)} onPlaced={(m) => { setOrdering(null); setNotice(m); void loadDay(); }} />
      <RepCollectDialog open={!!collecting} sellerId={sellerId} stop={collecting} online={online}
        onClose={() => setCollecting(null)} onCollected={(m) => { setCollecting(null); setNotice(m); void loadDay(); }} />

      <Dialog open={!!skip} onClose={() => setSkip(null)} fullWidth maxWidth="xs">
        <DialogTitle>Skip {skip?.stop.customer.name}</DialogTitle>
        <DialogContent>
          <TextField fullWidth sx={{ mt: 1 }} label="Why (required)" value={skip?.reason ?? ''} onChange={(e) => skip && setSkip({ ...skip, reason: e.target.value })} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setSkip(null)}>Cancel</Button>
          <Button variant="contained" disabled={(skip?.reason.trim().length ?? 0) < 3}
            onClick={() => { const s = skip; setSkip(null); if (s) void act(() => skipStop(sellerId, s.stop.stop_id, s.reason), 'Skipped'); }}>Skip</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={finishing} onClose={() => setFinishing(false)} fullWidth maxWidth="xs">
        <DialogTitle>Finish the day?</DialogTitle>
        <DialogContent>
          <Typography variant="body2">
            {stops.length - visitedCount - stops.filter((s) => s.status === 'skipped').length} shop(s) not visited.
            {waiting > 0 ? ` ${waiting} visit(s) are still waiting to be sent: they will be sent when you are online.` : ''}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setFinishing(false)}>Not yet</Button>
          <Button variant="contained" onClick={() => { setFinishing(false); if (day?.route) void act(() => finishDay(sellerId, day.route!.id), 'Day finished'); }}>Finish day</Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
