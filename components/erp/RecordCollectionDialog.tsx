'use client';
/**
 * Record one collection from a customer and split it across their open bills:
 * oldest due first, or amounts typed per bill. Saved by erp_record_receipt in one
 * transaction (each part is an ordinary payment). Prints a receipt with the breakdown.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Autocomplete, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel,
  Grid, LinearProgress, MenuItem, Radio, RadioGroup, Table, TableBody, TableCell, TableHead, TableRow,
  TextField, Typography,
} from '@mui/material';
import { toast } from 'react-hot-toast';
import { useAuth } from '@/contexts/AuthContext';
import { fetchCustomersOnline } from '@/lib/repositories/customers-repository';
import {
  allocateOldestFirst, listOpenInvoices, recordReceipt, type OpenInvoice, type ReceiptResult,
} from '@/lib/repositories/credit';
import { newRequestId } from '@/lib/services/erp-rpc';
import { localDate, printReceipt, sellerBlock } from '@/lib/services/print-document';

const money = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
const METHODS = [['cash', 'Cash'], ['upi', 'UPI'], ['bank_transfer', 'Bank transfer'], ['cheque', 'Cheque'], ['card', 'Card']] as const;
const methodLabel = (m: string) => METHODS.find(([v]) => v === m)?.[1] ?? m;
const fmtDate = (d: string | null) => (d ? new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

export default function RecordCollectionDialog({
  open, onClose, customerId: presetCustomer, customerName: presetName, onSaved,
}: {
  open: boolean;
  onClose: () => void;
  /** Collect from this customer (the picker is hidden). */
  customerId?: string | null;
  customerName?: string | null;
  onSaved?: (r: ReceiptResult) => void;
}) {
  const { user, sellerDetails } = useAuth();
  const sellerId = user?.id || '';
  const [customers, setCustomers] = useState<any[]>([]);
  const [customerId, setCustomerId] = useState<string | null>(presetCustomer ?? null);
  const [invoices, setInvoices] = useState<OpenInvoice[]>([]);
  const [loading, setLoading] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState('cash');
  const [date, setDate] = useState(localDate());
  const [reference, setReference] = useState('');
  const [mode, setMode] = useState<'oldest' | 'manual'>('oldest');
  const [manual, setManual] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<ReceiptResult | null>(null);
  const requestIdRef = useRef(newRequestId('record_receipt'));

  useEffect(() => {
    if (!open) return;
    setCustomerId(presetCustomer ?? null);
    setAmount(''); setReference(''); setMode('oldest'); setManual({}); setError(null); setSaved(null);
    setMethod('cash'); setDate(localDate());
    requestIdRef.current = newRequestId('record_receipt');
    if (!presetCustomer && sellerId) fetchCustomersOnline(sellerId).then(setCustomers).catch(() => setCustomers([]));
  }, [open, presetCustomer, sellerId]);

  useEffect(() => {
    if (!open || !sellerId || !customerId) { setInvoices([]); return; }
    let cancelled = false;
    setLoading(true);
    listOpenInvoices(sellerId, customerId)
      .then((rows) => { if (!cancelled) setInvoices(rows); })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, sellerId, customerId]);

  const due = r2(invoices.reduce((a, i) => a + i.balance, 0));
  const amt = Number(amount);
  const allocation = useMemo(() => {
    if (mode === 'oldest') return allocateOldestFirst(invoices, Number.isFinite(amt) ? amt : 0);
    const m = new Map<string, number>();
    for (const i of invoices) {
      const v = Number(manual[i.id]);
      if (Number.isFinite(v) && v > 0) m.set(i.id, r2(v));
    }
    return m;
  }, [mode, invoices, amt, manual]);
  const allocated = r2(Array.from(allocation.values()).reduce((a, b) => a + b, 0));
  const unallocated = r2((Number.isFinite(amt) ? amt : 0) - allocated);
  const overBill = invoices.find((i) => (allocation.get(i.id) ?? 0) > i.balance + 0.004);

  const problem = !customerId ? 'Choose the customer'
    : !(amt > 0) ? 'Enter the amount received'
    : Math.abs(amt * 100 - Math.round(amt * 100)) > 1e-6 ? 'Use rupees and paise'
    : amt > due + 0.004 ? `The customer owes ${money(due)} on open bills. Record at most that.`
    : overBill ? `${overBill.invoice_number} has only ${money(overBill.balance)} due`
    : Math.abs(unallocated) > 0.004 ? (unallocated > 0 ? `${money(unallocated)} is not applied to any bill` : `The parts are ${money(-unallocated)} more than the amount`)
    : null;

  const customerName = presetCustomer
    ? presetName ?? undefined
    : customers.find((c) => c.id === customerId)?.business_name;

  const print = (r: ReceiptResult, partyName?: string) => {
    const ok = printReceipt({
      number: r.receipt_number,
      date: fmtDate(r.payment_date),
      amount: Number(r.amount),
      method: methodLabel(method),
      reference: reference || null,
      partyName: partyName ?? customerName ?? null,
      seller: sellerBlock(sellerDetails),
      allocations: r.allocations.map((a) => ({ invoiceNumber: a.invoice_number, amount: Number(a.amount), balanceAfter: Number(a.balance_after) })),
    });
    if (!ok) toast.error('Allow pop-ups to print the receipt');
  };

  const save = async () => {
    if (problem || !customerId) return setError(problem);
    setSaving(true);
    setError(null);
    try {
      const r = await recordReceipt({
        sellerId, customerId, amount: amt, method, date, reference,
        allocations: mode === 'manual' ? Array.from(allocation.entries()).map(([invoice_id, a]) => ({ invoice_id, amount: a })) : null,
        requestId: requestIdRef.current,
      });
      setSaved(r);
      toast.success(`Receipt ${r.receipt_number} saved`);
      onSaved?.(r);
    } catch (e: any) {
      setError(String(e.message || e).replace(/^RECEIPT_[A-Z_]+:\s*/, ''));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onClose={() => !saving && onClose()} maxWidth="md" fullWidth>
      <DialogTitle>Record collection</DialogTitle>
      <DialogContent>
        {saved ? (
          <Box sx={{ mt: 1 }}>
            <Alert severity="success" sx={{ mb: 2 }}>Receipt {saved.receipt_number} for {money(Number(saved.amount))} saved.</Alert>
            <Table size="small">
              <TableHead><TableRow><TableCell>Bill</TableCell><TableCell align="right">Paid now</TableCell><TableCell align="right">Still due</TableCell></TableRow></TableHead>
              <TableBody>
                {saved.allocations.map((a) => (
                  <TableRow key={a.invoice_id}><TableCell>{a.invoice_number}</TableCell><TableCell align="right">{money(Number(a.amount))}</TableCell><TableCell align="right">{money(Number(a.balance_after))}</TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        ) : (
          <Grid container spacing={2} sx={{ mt: 0.5 }}>
            {!presetCustomer && (
              <Grid item xs={12}>
                <Autocomplete options={customers.map((c) => c.id)} value={customerId}
                  getOptionLabel={(cid) => {
                    const c = customers.find((x) => x.id === cid);
                    return c ? `${c.business_name}${c.phone_number ? ` · ${c.phone_number}` : ''}` : '';
                  }}
                  filterOptions={(opts, s) => {
                    const t = s.inputValue.trim().toLowerCase();
                    return opts.filter((cid) => {
                      const c = customers.find((x) => x.id === cid);
                      return !t || `${c?.business_name || ''} ${c?.phone_number || ''}`.toLowerCase().includes(t);
                    }).slice(0, 50);
                  }}
                  onChange={(_, v) => { setCustomerId(v); setManual({}); }}
                  renderInput={(p) => <TextField {...p} label="Customer" required />} />
              </Grid>
            )}
            <Grid item xs={12} sm={4}>
              <TextField fullWidth required type="number" label="Amount received" value={amount}
                onChange={(e) => setAmount(e.target.value)} inputProps={{ min: 0, step: '0.01' }}
                helperText={customerId ? `Owes ${money(due)} on ${invoices.length} bill${invoices.length === 1 ? '' : 's'}` : ' '} />
            </Grid>
            <Grid item xs={6} sm={4}>
              <TextField select fullWidth label="Mode" value={method} onChange={(e) => setMethod(e.target.value)}>
                {METHODS.map(([v, l]) => <MenuItem key={v} value={v}>{l}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={6} sm={4}>
              <TextField fullWidth type="date" label="Date" InputLabelProps={{ shrink: true }} value={date} onChange={(e) => setDate(e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField fullWidth label="Reference (UPI ref, cheque no.)" value={reference} onChange={(e) => setReference(e.target.value)} />
            </Grid>
            <Grid item xs={12} sm={6}>
              <RadioGroup row value={mode} onChange={(e) => setMode(e.target.value as any)}>
                <FormControlLabel value="oldest" control={<Radio size="small" />} label="Oldest bills first" />
                <FormControlLabel value="manual" control={<Radio size="small" />} label="I'll choose" />
              </RadioGroup>
            </Grid>
            <Grid item xs={12}>
              {loading && <LinearProgress />}
              {customerId && !loading && invoices.length === 0 && <Alert severity="info">This customer has no unpaid bills.</Alert>}
              {invoices.length > 0 && (
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Bill</TableCell><TableCell>Due</TableCell><TableCell align="right">Due amount</TableCell>
                      <TableCell align="right" sx={{ width: 150 }}>Apply</TableCell><TableCell align="right">Left after</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {invoices.map((i) => {
                      const a = allocation.get(i.id) ?? 0;
                      const late = (i.due_date || i.invoice_date) < localDate();
                      return (
                        <TableRow key={i.id}>
                          <TableCell>{i.invoice_number}<Typography variant="caption" color="text.secondary" sx={{ display: 'block' }}>{fmtDate(i.invoice_date)}</Typography></TableCell>
                          <TableCell sx={{ color: late ? 'error.main' : undefined }}>{fmtDate(i.due_date || i.invoice_date)}</TableCell>
                          <TableCell align="right">{money(i.balance)}</TableCell>
                          <TableCell align="right">
                            {mode === 'manual' ? (
                              <TextField size="small" type="number" value={manual[i.id] ?? ''} inputProps={{ min: 0, step: '0.01', style: { textAlign: 'right' } }}
                                error={a > i.balance + 0.004}
                                onChange={(e) => setManual((m) => ({ ...m, [i.id]: e.target.value }))} />
                            ) : money(a)}
                          </TableCell>
                          <TableCell align="right">{money(r2(i.balance - a))}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </Grid>
            {error && <Grid item xs={12}><Alert severity="error">{error}</Alert></Grid>}
            {!error && problem && amount && <Grid item xs={12}><Typography variant="body2" color="warning.main">{problem}</Typography></Grid>}
          </Grid>
        )}
      </DialogContent>
      <DialogActions>
        {saved ? (
          <>
            <Button onClick={() => print(saved)}>Print receipt</Button>
            <Button variant="contained" onClick={onClose}>Done</Button>
          </>
        ) : (
          <>
            <Button onClick={onClose} disabled={saving}>Cancel</Button>
            <Button variant="contained" onClick={save} disabled={saving || !!problem}>{saving ? 'Saving…' : 'Save receipt'}</Button>
          </>
        )}
      </DialogActions>
    </Dialog>
  );
}
