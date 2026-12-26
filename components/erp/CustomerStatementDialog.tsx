'use client';
/**
 * A customer's statement for a period: opening balance, every bill, credit note and
 * receipt with a running balance, and the closing balance (erp_customer_statement).
 * Print / save as PDF, download CSV, or share the summary from the seller's WhatsApp.
 */
import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid, LinearProgress,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { toast } from 'react-hot-toast';
import { useAuth } from '@/contexts/AuthContext';
import { fetchStatement, whatsappShareLink, type Statement } from '@/lib/repositories/collections';
import { localDate, sellerBlock } from '@/lib/services/print-document';
import { downloadCsv } from '@/lib/utils/csv';

const money = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const fmt = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const KIND: Record<string, string> = { bill: 'Bill', credit_note: 'Credit note', payment: 'Payment' };

/** 1 April of the financial year that contains `today`. */
function fyStart(today: string): string {
  const [y, m] = today.split('-').map(Number);
  return `${m >= 4 ? y : y - 1}-04-01`;
}

export default function CustomerStatementDialog({
  open, customerId, onClose,
}: { open: boolean; customerId: string | null; onClose: () => void }) {
  const { user, sellerDetails } = useAuth();
  const sellerId = user?.id || '';
  const today = localDate();
  const [from, setFrom] = useState(fyStart(today));
  const [to, setTo] = useState(today);
  const [st, setSt] = useState<Statement | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !customerId || !sellerId) return;
    if (!from || !to || to < from) { setError('Choose a period: the start must be before the end'); return; }
    let cancelled = false;
    setLoading(true);
    fetchStatement(sellerId, customerId, from, to)
      .then((s) => { if (!cancelled) { setSt(s); setError(null); } })
      .catch((e) => { if (!cancelled) setError(e.message); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [open, customerId, sellerId, from, to]);

  const print = () => {
    if (!st) return;
    const seller = sellerBlock(sellerDetails);
    const rows = st.lines.map((l) => `<tr><td>${esc(fmt(l.date))}</td><td>${esc(KIND[l.kind])}</td><td>${esc(l.reference)}</td>
      <td class="r">${l.debit ? money(l.debit) : ''}</td><td class="r">${l.credit ? money(l.credit) : ''}</td><td class="r">${money(l.balance)}</td></tr>`).join('');
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>Statement ${esc(st.customer.name)}</title>
<style>body{font-family:system-ui,sans-serif;margin:32px;color:#111}h1{margin:0 0 4px;font-size:22px}.muted{color:#555;font-size:13px}
table{width:100%;border-collapse:collapse;margin-top:16px;font-size:13px}th,td{border:1px solid #ccc;padding:6px}th{background:#f4f4f4;text-align:left}
.r{text-align:right}.tot td{font-weight:700}@media print{button{display:none}}</style></head><body>
<h1>${esc(seller.name || '')}</h1><div class="muted">${esc(seller.address || '')}</div>${seller.gstin ? `<div class="muted">GSTIN: ${esc(seller.gstin)}</div>` : ''}
<h2>Statement of account</h2><div><b>${esc(st.customer.name)}</b>${st.customer.phone ? ` · ${esc(st.customer.phone)}` : ''}</div>
<div class="muted">${esc(fmt(st.from))} to ${esc(fmt(st.to))}</div>
<table><tr><th>Date</th><th>Type</th><th>Reference</th><th class="r">Billed</th><th class="r">Paid / credited</th><th class="r">Balance</th></tr>
<tr><td>${esc(fmt(st.from))}</td><td colspan="4">Opening balance</td><td class="r">${money(st.opening_balance)}</td></tr>
${rows}
<tr class="tot"><td colspan="3">Totals</td><td class="r">${money(st.total_billed)}</td><td class="r">${money(st.total_received + st.total_credited)}</td><td class="r">${money(st.closing_balance)}</td></tr>
</table><p><b>Balance due on ${esc(fmt(st.to))}: ${money(st.closing_balance)}</b></p>
<p class="muted">This is a computer-generated statement.</p><button onclick="window.print()">Print / Save as PDF</button></body></html>`;
    const w = window.open('', '_blank');
    if (!w) return toast.error('Allow pop-ups to print the statement');
    w.document.open(); w.document.write(html); w.document.close(); w.focus();
  };

  const csv = () => {
    if (!st) return;
    downloadCsv(`statement-${st.customer.name.replace(/[^\w\- ]+/g, '').trim() || 'customer'}-${st.from}-${st.to}.csv`, [
      ['date', 'type', 'reference', 'billed', 'paid_or_credited', 'balance'],
      [st.from, 'Opening balance', '', '', '', st.opening_balance],
      ...st.lines.map((l) => [l.date, KIND[l.kind], l.reference, l.debit || '', l.credit || '', l.balance]),
      [st.to, 'Closing balance', '', st.total_billed, st.total_received + st.total_credited, st.closing_balance],
    ]);
  };

  const share = () => {
    if (!st) return;
    const seller = sellerDetails?.business_name || 'us';
    const text = `Dear ${st.customer.name}, your account with ${seller} from ${fmt(st.from)} to ${fmt(st.to)}:\n`
      + `Opening balance ${money(st.opening_balance)}\nBills ${money(st.total_billed)}\n`
      + `Paid ${money(st.total_received)}${st.total_credited ? `\nCredit notes ${money(st.total_credited)}` : ''}\n`
      + `Balance due ${money(st.closing_balance)}.\nThank you.`;
    window.open(whatsappShareLink(st.customer.phone, text), '_blank', 'noopener');
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Statement{st ? `: ${st.customer.name}` : ''}</DialogTitle>
      <DialogContent>
        <Grid container spacing={2} sx={{ mt: 0.5, mb: 1 }}>
          <Grid item xs={6} sm={3}><TextField fullWidth size="small" type="date" label="From" InputLabelProps={{ shrink: true }} value={from} onChange={(e) => setFrom(e.target.value)} /></Grid>
          <Grid item xs={6} sm={3}><TextField fullWidth size="small" type="date" label="To" InputLabelProps={{ shrink: true }} value={to} onChange={(e) => setTo(e.target.value)} /></Grid>
        </Grid>
        {loading && <LinearProgress />}
        {error && <Alert severity="error">{error}</Alert>}
        {st && !error && (
          <>
            <Box sx={{ display: 'flex', gap: 3, flexWrap: 'wrap', my: 1 }}>
              {[['Opening', st.opening_balance], ['Billed', st.total_billed], ['Paid', st.total_received], ['Credit notes', st.total_credited], ['Balance due', st.closing_balance]].map(([k, v]) => (
                <Box key={String(k)}><Typography variant="caption" color="text.secondary">{k}</Typography><Typography fontWeight={k === 'Balance due' ? 700 : 500}>{money(Number(v))}</Typography></Box>
              ))}
            </Box>
            <Table size="small">
              <TableHead><TableRow><TableCell>Date</TableCell><TableCell>Type</TableCell><TableCell>Reference</TableCell><TableCell align="right">Billed</TableCell><TableCell align="right">Paid / credited</TableCell><TableCell align="right">Balance</TableCell></TableRow></TableHead>
              <TableBody>
                <TableRow><TableCell>{fmt(st.from)}</TableCell><TableCell colSpan={4}>Opening balance</TableCell><TableCell align="right">{money(st.opening_balance)}</TableCell></TableRow>
                {st.lines.map((l) => (
                  <TableRow key={`${l.kind}:${l.document_id}`}>
                    <TableCell>{fmt(l.date)}</TableCell><TableCell>{KIND[l.kind]}</TableCell><TableCell>{l.reference}</TableCell>
                    <TableCell align="right">{l.debit ? money(l.debit) : ''}</TableCell><TableCell align="right">{l.credit ? money(l.credit) : ''}</TableCell>
                    <TableCell align="right">{money(l.balance)}</TableCell>
                  </TableRow>
                ))}
                {st.lines.length === 0 && <TableRow><TableCell colSpan={6}><Typography variant="body2" color="text.secondary">No bills or payments in this period.</Typography></TableCell></TableRow>}
              </TableBody>
            </Table>
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={csv} disabled={!st}>Download CSV</Button>
        <Button onClick={share} disabled={!st}>Share on my WhatsApp</Button>
        <Button onClick={print} disabled={!st} variant="outlined">Print / PDF</Button>
        <Button onClick={onClose} variant="contained">Close</Button>
      </DialogActions>
    </Dialog>
  );
}
