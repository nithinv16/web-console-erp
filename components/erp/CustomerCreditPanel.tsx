'use client';
/**
 * A customer's credit: what they owe, what is committed on confirmed orders, overdue,
 * and the terms (limit, days, hold, overdue block). Saved by erp_set_customer_credit.
 */
import { useEffect, useState } from 'react';
import { Alert, Box, Button, Chip, FormControlLabel, Grid, LinearProgress, Switch, TextField, Typography } from '@mui/material';
import { toast } from 'react-hot-toast';
import { getCustomerExposure, setCustomerCredit, type CustomerExposure } from '@/lib/repositories/credit';

const money = (n: number | null | undefined) => (n == null ? '—' : `₹${Number(n).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`);
const numOrNull = (v: string) => (v.trim() === '' ? null : Number(v));

export default function CustomerCreditPanel({
  sellerId, customerId, onCollect,
}: { sellerId: string; customerId: string; onCollect?: () => void }) {
  const [e, setE] = useState<CustomerExposure | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [limit, setLimit] = useState('');
  const [days, setDays] = useState('');
  const [hold, setHold] = useState(false);
  const [overdue, setOverdue] = useState('');
  const [saving, setSaving] = useState(false);

  const fill = (x: CustomerExposure) => {
    setE(x);
    setLimit(x.credit_limit == null ? '' : String(x.credit_limit));
    setDays(x.credit_days == null ? '' : String(x.credit_days));
    setHold(!!x.credit_hold);
    setOverdue(x.overdue_block_days == null ? '' : String(x.overdue_block_days));
  };
  useEffect(() => {
    let cancelled = false;
    setE(null);
    getCustomerExposure(sellerId, customerId)
      .then((x) => { if (!cancelled) { fill(x); setError(null); } })
      .catch((err) => { if (!cancelled) setError(err.message); });
    return () => { cancelled = true; };
  }, [sellerId, customerId]);

  const dirty = !!e && (numOrNull(limit) !== e.credit_limit || numOrNull(days) !== e.credit_days
    || hold !== !!e.credit_hold || numOrNull(overdue) !== e.overdue_block_days);

  const save = async () => {
    const l = numOrNull(limit), d = numOrNull(days), o = numOrNull(overdue);
    if (l != null && !(l >= 0)) return setError('The credit limit must be zero or more');
    if (d != null && !(Number.isInteger(d) && d >= 0 && d <= 365)) return setError('Credit days must be a whole number from 0 to 365');
    if (o != null && !(Number.isInteger(o) && o >= 0 && o <= 365)) return setError('Overdue days must be a whole number from 0 to 365');
    setSaving(true);
    try {
      fill(await setCustomerCredit(sellerId, customerId, { creditLimit: l, creditDays: d, creditHold: hold, overdueBlockDays: o }));
      setError(null);
      toast.success('Credit terms saved');
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (!e && !error) return <LinearProgress />;
  return (
    <Box>
      {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
      {e && (
        <>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', mb: 1.5 }}>
            <Chip label={`Owes ${money(e.invoiced_outstanding)}`} />
            {e.committed_orders > 0 && <Chip label={`On confirmed orders ${money(e.committed_orders)}`} />}
            {e.overdue_amount > 0 && <Chip color="error" label={`Overdue ${money(e.overdue_amount)} · ${e.oldest_overdue_days} days`} />}
            {e.credit_limit != null && (
              <Chip color={e.available != null && e.available < 0 ? 'error' : 'success'}
                label={`Available ${money(e.available)} of ${money(e.credit_limit)}${e.approved_extra ? ` (+${money(e.approved_extra)} allowed today)` : ''}`} />
            )}
            {e.blocked_reason && (
              <Chip color="warning" label={e.blocked_reason === 'hold' ? 'On hold: no new credit' : e.blocked_reason === 'overdue' ? 'Blocked: overdue bills' : 'Over the limit'} />
            )}
            {onCollect && e.invoiced_outstanding > 0 && <Button size="small" variant="outlined" onClick={onCollect}>Record collection</Button>}
          </Box>
          <Grid container spacing={1.5}>
            <Grid item xs={6} md={3}>
              <TextField size="small" fullWidth type="number" label="Credit limit (₹)" value={limit} onChange={(x) => setLimit(x.target.value)}
                helperText="Empty = no limit, 0 = cash only" />
            </Grid>
            <Grid item xs={6} md={3}>
              <TextField size="small" fullWidth type="number" label="Credit days" value={days} onChange={(x) => setDays(x.target.value)}
                helperText="Sets the due date of new bills" />
            </Grid>
            <Grid item xs={6} md={3}>
              <TextField size="small" fullWidth type="number" label="Block when overdue by (days)" value={overdue} onChange={(x) => setOverdue(x.target.value)}
                helperText="Empty = never block" />
            </Grid>
            <Grid item xs={6} md={3}>
              <FormControlLabel control={<Switch checked={hold} onChange={(x) => setHold(x.target.checked)} />} label="Credit hold" />
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>Only fully paid bills</Typography>
            </Grid>
          </Grid>
          <Box sx={{ mt: 1, display: 'flex', justifyContent: 'flex-end' }}>
            <Button size="small" variant="contained" disabled={!dirty || saving} onClick={save}>{saving ? 'Saving…' : 'Save credit terms'}</Button>
          </Box>
        </>
      )}
    </Box>
  );
}
