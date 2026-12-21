'use client';

/**
 * Confirm and raise the invoice for a sales order
 * (POST /api/erp/sales-orders/[id]/invoice → erp_convert_sales_order_to_invoice).
 *
 * The invoice takes the order's customer, lines, prices, discounts and GST rates and moves
 * the stock (a sales order reserves nothing). One idempotency key per dialog session, so a
 * resubmit after a dropped response returns the same invoice.
 */

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  TextField,
  Typography,
} from '@mui/material';
import { ReceiptLong } from '@mui/icons-material';
import { newRequestId } from '@/lib/services/erp-rpc';
import {
  ConvertSalesOrderResult,
  ErpApiError,
  convertSalesOrderToInvoice,
} from '@/lib/repositories/sales-orders-repository';

export interface InvoiceSalesOrderDialogProps {
  open: boolean;
  order: { id: string; so_number?: string | null } | null;
  onClose: () => void;
  /** Called once the order is linked to an invoice (new, replayed, or already existing). */
  onInvoiced?: (invoice: { id: string | null; invoice_number: string | null }) => void;
}

function localToday(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Where an invoice number is shown in the ERP: the invoices list, filtered to it. */
export function invoiceHref(invoiceNumber: string): string {
  return `/erp/accounting/invoices?search=${encodeURIComponent(invoiceNumber)}`;
}

export default function InvoiceSalesOrderDialog({ open, order, onClose, onInvoiced }: InvoiceSalesOrderDialogProps) {
  const [invoiceDate, setInvoiceDate] = useState(localToday());
  const [dueDate, setDueDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ConvertSalesOrderResult | null>(null);
  const requestKeyRef = useRef('');

  useEffect(() => {
    if (!open) return;
    requestKeyRef.current = newRequestId('convert_sales_order');
    setInvoiceDate(localToday());
    setDueDate('');
    setSubmitting(false);
    setError(null);
    setResult(null);
  }, [open, order?.id]);

  const handleSubmit = async () => {
    if (!order || submitting || result) return;
    if (dueDate && invoiceDate && dueDate < invoiceDate) {
      setError('Due date cannot be before the invoice date.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await convertSalesOrderToInvoice(order.id, requestKeyRef.current, {
        invoice_date: invoiceDate || null,
        due_date: dueDate || null,
      });
      setResult(created);
      onInvoiced?.({ id: created.invoice?.id ?? null, invoice_number: created.invoice?.invoice_number ?? null });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create the invoice');
      if (err instanceof ErpApiError && err.status === 409) {
        // Already invoiced elsewhere (another tab or user): refresh the caller's view.
        onInvoiced?.({ id: null, invoice_number: null });
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onClose={() => !submitting && onClose()} maxWidth="sm" fullWidth>
      <DialogTitle>Create invoice{order?.so_number ? ` from ${order.so_number}` : ''}</DialogTitle>
      <DialogContent dividers>
        {result ? (
          <Alert severity="success">
            Invoice{' '}
            <Link href={invoiceHref(result.invoice.invoice_number)}>
              <strong>{result.invoice.invoice_number}</strong>
            </Link>{' '}
            created{result.sales_order?.so_number ? ` from ${result.sales_order.so_number}` : ''}.
          </Alert>
        ) : (
          <>
            <Typography variant="body2" sx={{ mb: 2 }}>
              The invoice copies the order&apos;s customer, items, prices, discounts and GST rates
              and takes the goods out of stock now. An order can be invoiced only once.
            </Typography>
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
              <TextField
                type="date"
                label="Invoice date"
                value={invoiceDate}
                onChange={(e) => setInvoiceDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
                size="small"
                disabled={submitting}
              />
              <TextField
                type="date"
                label="Due date (optional)"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
                size="small"
                disabled={submitting}
              />
            </Box>
            {error && <Alert severity="error" sx={{ mt: 2 }}>{error}</Alert>}
          </>
        )}
      </DialogContent>
      <DialogActions>
        {result ? (
          <Button variant="contained" onClick={onClose}>Close</Button>
        ) : (
          <>
            <Button onClick={onClose} disabled={submitting}>Cancel</Button>
            <Button
              variant="contained"
              onClick={handleSubmit}
              disabled={submitting || !order}
              startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : <ReceiptLong />}
            >
              {submitting ? 'Creating…' : 'Create invoice'}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
