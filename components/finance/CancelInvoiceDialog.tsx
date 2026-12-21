'use client';

/**
 * Confirm and cancel an invoice through DELETE /api/erp/invoices/[id] (erp_cancel_invoice).
 *
 * Cancellation voids the whole invoice and reverses the stock it moved. The server allows
 * it only while the invoice has no payments and no credit notes; after that, a credit
 * note is the correct GST document.
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from '@mui/material';
import { newRequestId } from '@/lib/services/erp-rpc';
import { cancelInvoice } from '@/lib/repositories/invoice-commands';

export interface CancelInvoiceDialogProps {
  open: boolean;
  invoice: { id: string; invoice_number?: string | null } | null;
  onClose: () => void;
  onCancelled?: () => void;
}

export default function CancelInvoiceDialog({ open, invoice, onClose, onCancelled }: CancelInvoiceDialogProps) {
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const requestKeyRef = useRef('');

  useEffect(() => {
    if (!open) return;
    requestKeyRef.current = newRequestId('cancel_invoice');
    setReason('');
    setSubmitting(false);
    setError(null);
    setDone(false);
  }, [open, invoice?.id]);

  const handleConfirm = async () => {
    if (!invoice || submitting || done) return;
    setSubmitting(true);
    setError(null);
    try {
      await cancelInvoice(invoice.id, reason.trim() || null, requestKeyRef.current);
      setDone(true);
      onCancelled?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to cancel invoice');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={() => !submitting && onClose()} maxWidth="sm" fullWidth>
      <DialogTitle>Cancel invoice {invoice?.invoice_number ?? ''}</DialogTitle>
      <DialogContent dividers>
        {done ? (
          <Alert severity="success">
            Invoice {invoice?.invoice_number} was cancelled and its stock movement reversed.
          </Alert>
        ) : (
          <>
            <Typography variant="body2" sx={{ mb: 1 }}>
              Cancelling voids the whole invoice and puts back any stock it took out. The
              invoice number stays used and the invoice remains on record as cancelled.
            </Typography>
            <Alert severity="info" sx={{ mb: 2 }}>
              This is only possible while the invoice has no payments and no credit notes.
              If the customer has paid or returned part of it, issue a credit note instead.
            </Alert>
            <TextField
              fullWidth
              multiline
              minRows={2}
              label="Reason (optional)"
              value={reason}
              onChange={(e) => setReason(e.target.value.slice(0, 500))}
              disabled={submitting}
            />
            {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
          </>
        )}
      </DialogContent>
      <DialogActions>
        {done ? (
          <Button variant="contained" onClick={onClose}>Close</Button>
        ) : (
          <>
            <Button onClick={onClose} disabled={submitting}>Keep invoice</Button>
            <Button
              color="error"
              variant="contained"
              onClick={handleConfirm}
              disabled={submitting || !invoice}
              startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : undefined}
            >
              {submitting ? 'Cancelling…' : 'Cancel invoice'}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
