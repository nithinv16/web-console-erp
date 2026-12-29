'use client';

/**
 * Collect a payment at a shop on the rep's route (F10 step 2): a receipt applied to the
 * oldest bills first, credited to this rep, for at most what the shop owes. Needs a
 * connection; a retry sends the same request, so the money is recorded once.
 */
import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { RepStop, repCollect } from '@/lib/repositories/field-team';
import { isNetworkError } from '@/lib/services/field/visit-queue';
import { localId } from '@/lib/services/pos-counter/local-store';

const money = (v: number) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

interface Props { open: boolean; sellerId: string; stop: RepStop | null; online: boolean; onClose: () => void; onCollected: (message: string) => void }

export default function RepCollectDialog({ open, sellerId, stop, online, onClose, onCollected }: Props) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'cash' | 'upi' | 'cheque'>('cash');
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const requestId = useRef(localId('collect'));
  const due = stop?.credit?.amount_due ?? 0;

  useEffect(() => {
    if (!open) return;
    setAmount(due > 0 ? String(due) : ''); setMethod('cash'); setReference(''); setError(null);
    requestId.current = localId('collect');
  }, [open, stop?.stop_id, due]);
  useEffect(() => { requestId.current = localId('collect'); }, [amount, method, reference]);

  const submit = async () => {
    if (!stop) return;
    const a = Number(amount);
    if (!(a > 0)) return setError('Enter the amount collected');
    if (a > due + 0.005) return setError(`The shop owes ${money(due)} on bills`);
    if (method === 'cheque' && reference.trim().length < 3) return setError('Enter the cheque number');
    setBusy(true);
    setError(null);
    try {
      const r = await repCollect(sellerId, { stopId: stop.stop_id, amount: a, method, reference: reference || null, requestId: requestId.current });
      onCollected(`Receipt ${r.receipt_number}: ${money(r.amount)} ${method === 'upi' ? 'UPI' : method} from ${stop.customer.name}.`);
    } catch (e: any) {
      setError(isNetworkError(e) ? 'No connection. Try again: it will be recorded once.' : e?.message || 'Could not record the payment');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullWidth maxWidth="xs">
      <DialogTitle>Collect from {stop?.customer.name}</DialogTitle>
      <DialogContent dividers>
        {!online && <Alert severity="warning" sx={{ mb: 2 }}>Recording a payment needs a connection.</Alert>}
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Typography variant="body2" sx={{ mb: 2 }}>Owes {money(due)} on bills. The payment clears the oldest bills first.</Typography>
        <Stack spacing={2}>
          <TextField label="Amount" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} inputProps={{ min: 0, inputMode: 'decimal' }} />
          <TextField select label="Paid by" value={method} onChange={(e) => setMethod(e.target.value as typeof method)}>
            <MenuItem value="cash">Cash</MenuItem>
            <MenuItem value="upi">UPI</MenuItem>
            <MenuItem value="cheque">Cheque</MenuItem>
          </TextField>
          {method !== 'cash' && (
            <TextField label={method === 'cheque' ? 'Cheque number' : 'UPI reference (optional)'} value={reference} onChange={(e) => setReference(e.target.value)} inputProps={{ maxLength: 80 }} />
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={busy || !online || due <= 0}>{busy ? 'Saving…' : 'Record payment'}</Button>
      </DialogActions>
    </Dialog>
  );
}
