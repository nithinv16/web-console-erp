'use client';

/**
 * Create a credit note against an invoice (goods returned, overcharge, damaged stock).
 *
 * Lists the invoice's lines with what is still creditable (invoiced minus earlier credit
 * notes), lets the user pick quantities, previews the credit exactly as
 * erp_create_credit_note will compute it (prorated from what the line was charged), and
 * submits once through POST /api/erp/invoices/[id]/credit-notes. One idempotency key per
 * dialog session: resubmitting after an error replays rather than duplicates.
 *
 * Products that track batches: returned units go back to a batch this bill sold
 * (automatic: the latest sold first), or to the one the user picks from that list.
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Checkbox,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { Receipt as ReceiptIcon } from '@mui/icons-material';
import { formatCurrency } from '@/lib/utils/formatting';
import { newRequestId } from '@/lib/services/erp-rpc';
import { allowsFractionalQuantity, prorateCreditAmount } from '@/lib/services/invoice-totals';
import {
  CreatedCreditNote,
  CreditableInvoiceLine,
  InvoiceCreditNotes,
  createCreditNote,
  fetchInvoiceCreditNotes,
} from '@/lib/repositories/invoice-commands';
import { invoiceLots, type InvoiceLot } from '@/lib/repositories/batches';
import { useAuth } from '@/contexts/AuthContext';

export interface CreditNoteDialogProps {
  open: boolean;
  /** The invoice being credited. Only id and number are needed; lines are loaded. */
  invoice: { id: string; invoice_number?: string | null } | null;
  onClose: () => void;
  /** Called after the credit note was issued (e.g. to refresh a list). */
  onCreated?: (creditNote: CreatedCreditNote) => void;
}

const MAX_REASON = 500;

function localToday(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${mm}-${dd}`;
}

function formatQty(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(3).replace(/0+$/, '').replace(/\.$/, '');
}

/** Parse a quantity input. Returns null for blank/zero, NaN for invalid. */
function parseQty(raw: string, line: CreditableInvoiceLine): number | null {
  const text = raw.trim();
  if (text === '') return null;
  if (!/^\d+(\.\d{0,3})?$/.test(text)) return Number.NaN;
  const n = Number(text);
  if (n === 0) return null;
  if (!allowsFractionalQuantity(line.unit, line.quantity) && !Number.isInteger(n)) return Number.NaN;
  if (n > line.remaining_quantity + 1e-9) return Number.NaN;
  return n;
}

export default function CreditNoteDialog({ open, invoice, onClose, onCreated }: CreditNoteDialogProps) {
  const { user } = useAuth();
  const sellerId = user?.id || '';
  const [data, setData] = useState<InvoiceCreditNotes | null>(null);
  const [lotsByProduct, setLotsByProduct] = useState<Record<string, InvoiceLot[]>>({});
  const [batches, setBatches] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [restock, setRestock] = useState(true);
  const [creditDate, setCreditDate] = useState(localToday());
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [created, setCreated] = useState<CreatedCreditNote | null>(null);

  // One key per dialog session = one user intent.
  const requestKeyRef = useRef<string>('');
  const invoiceId = invoice?.id ?? null;

  const load = useCallback(async (id: string, signal?: AbortSignal) => {
    setLoading(true);
    setLoadError(null);
    try {
      const result = await fetchInvoiceCreditNotes(id, signal);
      setData(result);
    } catch (error) {
      if (signal?.aborted) return;
      setLoadError(error instanceof Error ? error.message : 'Failed to load invoice lines');
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open || !invoiceId) return;
    requestKeyRef.current = newRequestId('credit_note');
    setData(null);
    setQuantities({});
    setReason('');
    setRestock(true);
    setCreditDate(localToday());
    setSubmitError(null);
    setCreated(null);
    setSubmitting(false);
    setLotsByProduct({});
    setBatches({});
    const controller = new AbortController();
    void load(invoiceId, controller.signal);
    // Batches this bill sold (only for products that track batches; empty otherwise).
    if (sellerId) {
      invoiceLots(sellerId, invoiceId)
        .then((rows) => {
          if (controller.signal.aborted) return;
          const by: Record<string, InvoiceLot[]> = {};
          for (const r of rows) (by[r.product_id] ||= []).push(r);
          setLotsByProduct(by);
        })
        .catch(() => { /* batches not available: returns go back automatically */ });
    }
    return () => controller.abort();
  }, [open, invoiceId, load, sellerId]);

  const lines = useMemo(() => data?.lines ?? [], [data]);

  const parsed = useMemo(
    () => lines.map((line) => ({ line, qty: parseQty(quantities[line.invoice_item_id] ?? '', line) })),
    [lines, quantities]
  );

  /** The chosen batch for a line, and whether the quantity fits what the bill sold from it. */
  const batchFor = (line: CreditableInvoiceLine) => {
    const name = batches[line.invoice_item_id] || '';
    const lot = name ? (lotsByProduct[line.product_id || ''] || []).find((l) => l.lot_number === name) : undefined;
    return { name, lot };
  };
  const batchTooMany = (line: CreditableInvoiceLine, qty: number | null) => {
    const { lot } = batchFor(line);
    return !!lot && restock && qty !== null && !Number.isNaN(qty) && qty > lot.returnable + 1e-9;
  };
  const hasInvalid = parsed.some(({ line, qty }) => (qty !== null && Number.isNaN(qty)) || batchTooMany(line, qty));
  const selected = parsed.filter(
    (entry): entry is { line: CreditableInvoiceLine; qty: number } =>
      entry.qty !== null && !Number.isNaN(entry.qty)
  );
  const previewTotal = selected.reduce(
    (sum, { line, qty }) =>
      sum +
      prorateCreditAmount(
        {
          quantity: line.quantity,
          total_amount: line.total_amount,
          credited_quantity: line.credited_quantity,
          credited_amount: line.credited_amount,
        },
        qty
      ),
    0
  );

  const blockedReason = (() => {
    if (!data) return null;
    if (data.invoice.is_credit_note) return 'This document is itself a credit note.';
    if (data.invoice.status === 'cancelled') return 'Cancelled invoices cannot be credited.';
    if (data.invoice.status === 'draft') return 'Send the invoice before issuing a credit note against it.';
    if (lines.length > 0 && lines.every((l) => l.remaining_quantity <= 0)) {
      return 'Every line of this invoice has already been fully credited.';
    }
    return null;
  })();

  // Returning paid units of an offer that gave free goods can mean the customer no
  // longer qualifies: remind the seller to take the free items back too.
  const offerWarning = (() => {
    const returnedPaid = selected.filter(({ line }) => line.scheme_role === 'qualifying' && line.scheme_id);
    if (returnedPaid.length === 0) return null;
    const schemeIds = new Set(returnedPaid.map(({ line }) => line.scheme_id));
    const freeLines = lines.filter((l) => l.scheme_role === 'reward' && schemeIds.has(l.scheme_id ?? null) && l.remaining_quantity > 0);
    if (freeLines.length === 0) return null;
    const freeReturned = selected.some(({ line }) => line.scheme_role === 'reward' && schemeIds.has(line.scheme_id ?? null));
    return freeReturned ? null
      : `This bill got free items from an offer (${freeLines.map((l) => l.description).join(', ')}). If the paid units returned mean the customer no longer qualifies, credit the free items too.`;
  })();

  const canSubmit =
    !!data && !blockedReason && !submitting && !created && !hasInvalid &&
    selected.length > 0 && reason.trim().length > 0;

  const handleSubmit = async () => {
    if (!invoiceId || !canSubmit) return;
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await createCreditNote(
        invoiceId,
        {
          lines: selected.map(({ line, qty }) => {
            const { name } = batchFor(line);
            return restock && name
              ? { invoice_item_id: line.invoice_item_id, quantity: qty, batch_number: name }
              : { invoice_item_id: line.invoice_item_id, quantity: qty };
          }),
          reason: reason.trim(),
          restock,
          credit_date: creditDate || null,
        },
        requestKeyRef.current
      );
      setCreated(result.credit_note);
      onCreated?.(result.credit_note);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : 'Failed to create credit note');
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    if (submitting) return;
    onClose();
  };

  const fillRemaining = (line: CreditableInvoiceLine) => {
    setQuantities((prev) => ({ ...prev, [line.invoice_item_id]: formatQty(line.remaining_quantity) }));
  };

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
      <DialogTitle>
        Create credit note{invoice?.invoice_number ? ` for ${invoice.invoice_number}` : ''}
      </DialogTitle>
      <DialogContent dividers>
        {loading && (
          <Box sx={{ display: 'flex', justifyContent: 'center', py: 4 }}>
            <CircularProgress size={28} />
          </Box>
        )}

        {loadError && <Alert severity="error" sx={{ mb: 2 }}>{loadError}</Alert>}

        {created && (
          <Alert severity="success" sx={{ mb: 2 }}>
            Credit note <strong>{created.credit_note_number}</strong> issued for{' '}
            {formatCurrency(Math.abs(Number(created.total_amount ?? 0)))}.
            {Number(created.refund_due ?? 0) > 0 &&
              ` The customer has already paid more than is now owed: refund ${formatCurrency(Number(created.refund_due))}.`}
            {created.restocked ? ' Returned goods were added back to stock.' : ''}
          </Alert>
        )}

        {data && !created && (
          <>
            {blockedReason && <Alert severity="info" sx={{ mb: 2 }}>{blockedReason}</Alert>}
            {offerWarning && <Alert severity="warning" sx={{ mb: 2 }}>{offerWarning}</Alert>}

            <TableContainer component={Paper} variant="outlined" sx={{ mb: 2 }}>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Item</TableCell>
                    <TableCell align="right">Invoiced</TableCell>
                    <TableCell align="right">Credited</TableCell>
                    <TableCell align="right">Remaining</TableCell>
                    <TableCell align="right">Credit qty</TableCell>
                    <TableCell align="right">Credit amount</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {parsed.map(({ line, qty }) => {
                    const fractional = allowsFractionalQuantity(line.unit, line.quantity);
                    const invalid = qty !== null && Number.isNaN(qty);
                    const amount =
                      qty !== null && !invalid
                        ? prorateCreditAmount(
                            {
                              quantity: line.quantity,
                              total_amount: line.total_amount,
                              credited_quantity: line.credited_quantity,
                              credited_amount: line.credited_amount,
                            },
                            qty
                          )
                        : 0;
                    const exhausted = line.remaining_quantity <= 0;
                    return (
                      <TableRow key={line.invoice_item_id}>
                        <TableCell>
                          <Typography variant="body2">{line.description || 'Item'}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            {formatCurrency(line.total_amount)} charged
                            {line.unit ? ` · ${line.unit}` : ''}
                          </Typography>
                          {restock && !exhausted && (lotsByProduct[line.product_id || ''] || []).length > 0 && (
                            <TextField
                              select
                              size="small"
                              label="Back to batch"
                              value={batches[line.invoice_item_id] ?? ''}
                              onChange={(e) => setBatches((prev) => ({ ...prev, [line.invoice_item_id]: e.target.value }))}
                              disabled={!!blockedReason || submitting}
                              error={batchTooMany(line, qty)}
                              helperText={batchTooMany(line, qty) ? `Only ${formatQty(batchFor(line).lot!.returnable)} of this batch can come back` : undefined}
                              sx={{ mt: 1, minWidth: 220, display: 'flex' }}
                              SelectProps={{ displayEmpty: true }}
                              InputLabelProps={{ shrink: true }}
                            >
                              <MenuItem value="">Automatic (the batch sold last)</MenuItem>
                              {(lotsByProduct[line.product_id || ''] || []).map((l) => (
                                <MenuItem key={l.lot_id} value={l.lot_number} disabled={l.returnable <= 0}>
                                  {l.lot_number}
                                  {l.expiry_date ? ` · exp ${new Date(`${l.expiry_date}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' })}` : ''}
                                  {` · ${formatQty(l.returnable)} of ${formatQty(l.sold)} returnable`}
                                </MenuItem>
                              ))}
                            </TextField>
                          )}
                        </TableCell>
                        <TableCell align="right">{formatQty(line.quantity)}</TableCell>
                        <TableCell align="right">{formatQty(line.credited_quantity)}</TableCell>
                        <TableCell align="right">
                          {exhausted ? (
                            '0'
                          ) : (
                            <Button size="small" onClick={() => fillRemaining(line)} disabled={!!blockedReason || submitting}>
                              {formatQty(line.remaining_quantity)}
                            </Button>
                          )}
                        </TableCell>
                        <TableCell align="right">
                          <TextField
                            size="small"
                            value={quantities[line.invoice_item_id] ?? ''}
                            onChange={(e) =>
                              setQuantities((prev) => ({ ...prev, [line.invoice_item_id]: e.target.value }))
                            }
                            disabled={exhausted || !!blockedReason || submitting}
                            error={invalid}
                            helperText={
                              invalid
                                ? `0 to ${formatQty(line.remaining_quantity)}${fractional ? '' : ', whole units'}`
                                : undefined
                            }
                            placeholder="0"
                            inputProps={{
                              inputMode: fractional ? 'decimal' : 'numeric',
                              'aria-label': `Credit quantity for ${line.description || 'item'}`,
                              style: { textAlign: 'right' },
                            }}
                            sx={{ width: 110 }}
                          />
                        </TableCell>
                        <TableCell align="right">{amount > 0 ? formatCurrency(amount) : '—'}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>

            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mb: 2 }}>
              <TextField
                type="date"
                label="Credit note date"
                value={creditDate}
                onChange={(e) => setCreditDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
                size="small"
                disabled={submitting}
              />
              <FormControlLabel
                control={
                  <Checkbox checked={restock} onChange={(e) => setRestock(e.target.checked)} disabled={submitting} />
                }
                label="Return goods to stock"
              />
            </Box>

            <TextField
              fullWidth
              required
              multiline
              minRows={2}
              label="Reason"
              value={reason}
              onChange={(e) => setReason(e.target.value.slice(0, MAX_REASON))}
              placeholder="e.g. Goods returned, damaged in transit, price corrected"
              disabled={submitting}
              sx={{ mb: 2 }}
            />

            <Box sx={{ display: 'flex', justifyContent: 'flex-end', p: 2, bgcolor: 'action.hover', borderRadius: 1 }}>
              <Typography variant="h6">Credit preview: {formatCurrency(previewTotal)}</Typography>
            </Box>
            <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
              Amounts are prorated from what each line was charged, including GST. The server
              computes the final figures.
            </Typography>

            {submitError && <Alert severity="error" sx={{ mt: 2 }}>{submitError}</Alert>}
          </>
        )}
      </DialogContent>
      <DialogActions>
        {created ? (
          <Button onClick={onClose} variant="contained">Close</Button>
        ) : (
          <>
            <Button onClick={handleClose} disabled={submitting}>Cancel</Button>
            <Button
              onClick={handleSubmit}
              variant="contained"
              startIcon={submitting ? <CircularProgress size={16} color="inherit" /> : <ReceiptIcon />}
              disabled={!canSubmit}
            >
              {submitting ? 'Issuing…' : 'Issue credit note'}
            </Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
