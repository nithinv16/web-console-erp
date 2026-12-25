'use client';
/**
 * Shown when a bill or order is refused for credit (CREDIT_LIMIT / CREDIT_HOLD /
 * CREDIT_OVERDUE). Explains why and, for the limit, lets the owner allow the extra
 * amount for today with a reason (erp_approve_customer_credit); the seller then saves
 * again. A hold or an overdue block is lifted on the customer, not here.
 */
import { useEffect, useState } from 'react';
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, TextField, Typography } from '@mui/material';
import { toast } from 'react-hot-toast';
import { approveCustomerCredit, parseCreditError } from '@/lib/repositories/credit';

export default function CreditBlockDialog({
  message, sellerId, customerId, onClose,
}: {
  /** The error message from the save, or null when closed. */
  message: string | null;
  sellerId: string;
  customerId: string | null | undefined;
  onClose: (approved: boolean) => void;
}) {
  const info = message ? parseCreditError(message) : null;
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    setAmount(info?.overBy ? String(Math.ceil(info.overBy)) : '');
    setReason('');
    setError(null);
  }, [message]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!info) return null;
  const approve = async () => {
    if (!customerId) return;
    const a = Number(amount);
    if (!(a > 0)) return setError('Enter how much more credit to allow');
    if (reason.trim().length < 3) return setError('Give a reason');
    setBusy(true);
    try {
      await approveCustomerCredit(sellerId, customerId, Math.round(a * 100) / 100, reason.trim());
      toast.success('Allowed for today. Save the bill again.');
      onClose(true);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog open onClose={() => onClose(false)} maxWidth="sm" fullWidth>
      <DialogTitle>{info.kind === 'limit' ? 'Over the credit limit' : info.kind === 'hold' ? 'Customer on credit hold' : 'Overdue bills'}</DialogTitle>
      <DialogContent>
        <Alert severity="warning" sx={{ mb: 2 }}>{info.text}</Alert>
        {info.kind === 'limit' && customerId ? (
          <>
            <Typography variant="body2" sx={{ mb: 1 }}>To bill anyway, allow extra credit for this customer until the end of today. The reason is kept in the customer&apos;s credit history.</Typography>
            <TextField fullWidth type="number" label="Allow extra (₹)" value={amount} onChange={(e) => setAmount(e.target.value)} sx={{ mb: 1.5 }} />
            <TextField fullWidth label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. regular customer, paying on Friday" />
          </>
        ) : (
          <Typography variant="body2">Take payment in full for this bill, or change the customer&apos;s credit terms on the Customers page.</Typography>
        )}
        {error && <Alert severity="error" sx={{ mt: 1.5 }}>{error}</Alert>}
      </DialogContent>
      <DialogActions>
        <Button onClick={() => onClose(false)} disabled={busy}>Close</Button>
        {info.kind === 'limit' && customerId && (
          <Button variant="contained" color="warning" onClick={approve} disabled={busy}>Allow and close</Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
