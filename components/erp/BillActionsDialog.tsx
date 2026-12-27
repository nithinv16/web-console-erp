'use client';
/**
 * Print, reprint, download or share one stored bill with the design it was issued under.
 * Sharing is user-initiated: the system share sheet (with the PDF) or WhatsApp from the
 * seller's phone to a number the seller confirms. Every attempt is logged on the bill;
 * retrying a failed share only retries the delivery. Nothing here changes the bill,
 * its payments or stock.
 */
import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, MenuItem, Stack, TextField, Typography,
} from '@mui/material';
import { toast } from 'react-hot-toast';
import { PAPER_LABEL, type Paper } from '@/lib/services/invoice-render/design';
import {
  canShareFiles, downloadBillPdf, indianMobile, listShareEvents, logShare, printBill, shareBillPdf, whatsappLink, type ShareEvent,
} from '@/lib/repositories/invoice-designs';

const STATUS_COLOR: Record<string, 'success' | 'default' | 'error' | 'info'> = { done: 'success', cancelled: 'default', failed: 'error', started: 'info' };
const CHANNEL_LABEL: Record<string, string> = { share_sheet: 'Share', whatsapp: 'WhatsApp', download: 'Download', print: 'Print' };

export default function BillActionsDialog({ open, sellerId, invoice, onClose }: {
  open: boolean;
  sellerId: string;
  invoice: { id: string; invoice_number: string; total_amount?: number | null; customer_name?: string | null; customer_phone?: string | null; seller_name?: string | null } | null;
  onClose: () => void;
}) {
  const [paper, setPaper] = useState<Paper | ''>('');
  const [busy, setBusy] = useState(false);
  const [events, setEvents] = useState<ShareEvent[]>([]);
  const [phone, setPhone] = useState('');
  const [confirming, setConfirming] = useState<{ phone: string } | null>(null);
  const [awaiting, setAwaiting] = useState<{ eventId: string | null; phone: string } | null>(null);
  const [retryOf, setRetryOf] = useState<string | null>(null);

  const refresh = () => { if (invoice) listShareEvents(sellerId, invoice.id).then(setEvents).catch(() => undefined); };
  useEffect(() => {
    if (!open || !invoice) return;
    setPaper('');
    setPhone(invoice.customer_phone || '');
    setConfirming(null);
    setAwaiting(null);
    setRetryOf(null);
    refresh();
  }, [open, invoice]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!invoice) return null;
  const p = (paper || null) as Paper | null;
  const message = `${invoice.seller_name ? `${invoice.seller_name}: ` : ''}Bill ${invoice.invoice_number}${invoice.total_amount != null
    ? ` for ₹${Number(invoice.total_amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : ''}. Thank you!`;

  const run = async (fn: () => Promise<any>) => {
    setBusy(true);
    try { await fn(); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); refresh(); }
  };

  const share = () => run(async () => {
    try {
      const r = await shareBillPdf(sellerId, invoice.id, invoice.invoice_number, message, { paper: p, attemptOf: retryOf });
      toast[r.status === 'done' ? 'success' : 'error'](r.status === 'done' ? 'Shared' : 'Cancelled: nothing was sent');
      if (r.status === 'done') setRetryOf(null);
    } catch (e: any) {
      setRetryOf(e.eventId ?? null);
      throw e;
    }
  });

  const startWhatsapp = () => {
    const n = indianMobile(phone);
    if (!n) return toast.error('Enter a 10-digit Indian mobile number');
    setConfirming({ phone: n });
  };
  const sendWhatsapp = async () => {
    if (!confirming) return;
    const id = await logShare(sellerId, invoice.id, 'whatsapp', 'started', { recipient: confirming.phone, attemptOf: retryOf, paper: p });
    window.open(whatsappLink(confirming.phone, message), '_blank', 'noopener');
    setAwaiting({ eventId: id, phone: confirming.phone });
    setConfirming(null);
    refresh();
  };
  const settleWhatsapp = async (sent: boolean) => {
    if (!awaiting) return;
    const id = await logShare(sellerId, invoice.id, 'whatsapp', sent ? 'done' : 'failed', {
      recipient: awaiting.phone, attemptOf: awaiting.eventId, paper: p, error: sent ? null : 'not delivered (seller)',
    });
    setRetryOf(sent ? null : id);
    setAwaiting(null);
    refresh();
    if (sent) toast.success('Marked as sent');
  };

  return (
    <Dialog open={open} onClose={() => !busy && onClose()} maxWidth="sm" fullWidth>
      <DialogTitle>Print or share {invoice.invoice_number}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
          The bill is shown exactly as issued, with the design it was issued under. Printing or sharing again never changes its number, payments or stock.
        </Typography>
        <TextField select size="small" label="Paper" value={paper} onChange={(e) => setPaper(e.target.value as Paper | '')} sx={{ minWidth: 220, mb: 2 }}>
          <MenuItem value="">As designed</MenuItem>
          {(Object.keys(PAPER_LABEL) as Paper[]).map((k) => <MenuItem key={k} value={k}>{PAPER_LABEL[k]}</MenuItem>)}
        </TextField>
        <Stack direction="row" spacing={1} sx={{ mb: 2, flexWrap: 'wrap', rowGap: 1 }}>
          <Button variant="contained" disabled={busy} onClick={() => run(() => printBill(sellerId, invoice.id, p))}>Print</Button>
          <Button variant="outlined" disabled={busy} onClick={() => run(() => downloadBillPdf(sellerId, invoice.id, invoice.invoice_number, p))}>Download PDF</Button>
          {canShareFiles() && <Button variant="outlined" disabled={busy} onClick={share}>{retryOf ? 'Retry share' : 'Share PDF…'}</Button>}
        </Stack>
        <Divider sx={{ mb: 2 }} />
        <Typography variant="subtitle2" sx={{ mb: 1 }}>Send on WhatsApp from your phone</Typography>
        {!confirming && !awaiting && (
          <Box sx={{ display: 'flex', gap: 1, alignItems: 'flex-start' }}>
            <TextField size="small" label="Mobile number" value={phone} onChange={(e) => setPhone(e.target.value)} sx={{ flex: 1 }}
              helperText="WhatsApp opens with the message; attach the downloaded PDF there" />
            <Button variant="outlined" onClick={startWhatsapp}>{retryOf ? 'Retry' : 'Next'}</Button>
          </Box>
        )}
        {confirming && (
          <Alert severity="info" action={<><Button color="inherit" size="small" onClick={() => setConfirming(null)}>Cancel</Button><Button color="inherit" size="small" onClick={sendWhatsapp}>Open WhatsApp</Button></>}>
            Send to <b>+{confirming.phone.slice(0, 2)} {confirming.phone.slice(2)}</b>{invoice.customer_name ? ` (${invoice.customer_name}'s number on record: ${invoice.customer_phone || 'none'})` : ''}?
          </Alert>
        )}
        {awaiting && (
          <Alert severity="warning" action={<><Button color="inherit" size="small" onClick={() => settleWhatsapp(false)}>No</Button><Button color="inherit" size="small" onClick={() => settleWhatsapp(true)}>Yes, sent</Button></>}>
            Did the message to +{awaiting.phone} go out?
          </Alert>
        )}
        {events.length > 0 && (
          <>
            <Typography variant="subtitle2" sx={{ mt: 2, mb: 0.5 }}>History</Typography>
            {events.map((e) => (
              <Box key={e.id} sx={{ display: 'flex', gap: 1, alignItems: 'center', py: 0.25 }}>
                <Chip size="small" color={STATUS_COLOR[e.status]} label={e.status} />
                <Typography variant="body2">{CHANNEL_LABEL[e.channel]}{e.recipient ? ` to ${e.recipient}` : ''}</Typography>
                <Typography variant="caption" color="text.secondary">{new Date(e.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}{e.error ? ` · ${e.error}` : ''}</Typography>
              </Box>
            ))}
          </>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose} disabled={busy}>Close</Button></DialogActions>
    </Dialog>
  );
}
