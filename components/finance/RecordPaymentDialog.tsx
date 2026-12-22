'use client';
/**
 * Record a customer payment against an issued invoice.
 *
 * Posts to POST /api/erp/invoices/[id]/payment, which calls erp_record_payment: the
 * payment row and the invoice's paid/balance/status change together, the amount is
 * capped at the open balance, and one Idempotency-Key per dialog session makes a
 * double click or a retry record the payment once.
 *
 * The invoice list's "Record Payment" used to navigate to
 * /erp/accounting/invoices/[id]/payment, a page that does not exist, so a credit sale
 * could never be settled from the ERP.
 */
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  MenuItem,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import { callErpApi } from '@/lib/repositories/erp-api-client';
import { newRequestId } from '@/lib/services/erp-rpc';

export interface RecordPaymentInvoice {
  id: string;
  invoice_number: string;
  /** Open balance; the dialog defaults the amount to it. */
  balance: number;
}

export interface RecordPaymentDialogProps {
  open: boolean;
  invoice: RecordPaymentInvoice | null;
  onClose: () => void;
  onRecorded?: () => void;
}

const METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'bank_transfer', label: 'Bank transfer' },
  { value: 'cheque', label: 'Cheque' },
  { value: 'card', label: 'Card' },
];

function localToday(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export default function RecordPaymentDialog({ open, invoice, onClose, onRecorded }: RecordPaymentDialogProps) {
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash');
  const [paymentDate, setPaymentDate] = useState(localToday());
  const [reference, setReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const requestKeyRef = useRef('');

  // Reset only when the dialog opens or switches to another invoice. The parent passes a
  // new `invoice` object on every render, and depending on it reset the dialog right after
  // a successful payment (the list refresh re-renders the parent): the form came back with
  // the old balance and a NEW idempotency key, so a second click recorded the money twice.
  const invoiceId = invoice?.id;
  useEffect(() => {
    if (!open || !invoice) return;
    requestKeyRef.current = newRequestId('payment');
    setAmount(invoice.balance > 0 ? String(invoice.balance) : '');
    setMethod('cash');
    setPaymentDate(localToday());
    setReference('');
    setError(null);
    setDone(false);
    setSubmitting(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on the invoice id on purpose
  }, [open, invoiceId]);

  const parsedAmount = Number(amount);
  const amountValid = Number.isFinite(parsedAmount) && parsedAmount > 0;
  const overBalance = !!invoice && amountValid && parsedAmount > invoice.balance + 0.005;

  const handleSubmit = async () => {
    if (!invoice || !amountValid || overBalance || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      await callErpApi(`/api/erp/invoices/${encodeURIComponent(invoice.id)}/payment`, {
        method: 'POST',
        body: {
          amount: parsedAmount,
          payment_method: method,
          payment_date: paymentDate || null,
          reference_number: reference.trim() || null,
        },
        idempotencyKey: requestKeyRef.current,
      });
      setDone(true);
      onRecorded?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not record the payment');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={() => !submitting && onClose()} maxWidth="xs" fullWidth>
      <DialogTitle>Record payment{invoice ? ` · ${invoice.invoice_number}` : ''}</DialogTitle>
      <DialogContent>
        {invoice && invoice.balance <= 0 ? (
          <Alert severity="info">This invoice has no balance left to collect.</Alert>
        ) : done ? (
          <Alert severity="success">Payment recorded.</Alert>
        ) : (
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2" color="text.secondary">
              Balance due: ₹{(invoice?.balance ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
            </Typography>
            <TextField
              label="Amount received"
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              inputProps={{ min: 0, step: '0.01' }}
              error={amount !== '' && (!amountValid || overBalance)}
              helperText={overBalance ? 'More than the balance due' : ' '}
              required
              fullWidth
            />
            <TextField select label="Method" value={method} onChange={(e) => setMethod(e.target.value)} fullWidth>
              {METHODS.map((m) => (
                <MenuItem key={m.value} value={m.value}>
                  {m.label}
                </MenuItem>
              ))}
            </TextField>
            <TextField
              label="Payment date"
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              InputLabelProps={{ shrink: true }}
              fullWidth
            />
            <TextField
              label="Reference (UPI / cheque no.)"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              inputProps={{ maxLength: 100 }}
              fullWidth
            />
            {error && <Alert severity="error">{error}</Alert>}
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={submitting}>
          {done ? 'Close' : 'Cancel'}
        </Button>
        {!done && invoice && invoice.balance > 0 && (
          <Button variant="contained" onClick={handleSubmit} disabled={!amountValid || overBalance || submitting}>
            {submitting ? 'Recording…' : 'Record payment'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
