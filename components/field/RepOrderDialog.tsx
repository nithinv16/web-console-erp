'use client';

/**
 * Take an order at a shop on the rep's route (F10 step 2). The rep picks products and
 * quantities; the rates shown are the shop's own (price lists, quantity slabs) and are
 * the rates the server charges, which the rep cannot change. A credit refusal can be
 * held for the office with its reason instead. Needs a connection; a retry after a
 * dropped connection sends the same request, so the order is placed once.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, List, ListItem, ListItemText,
  Stack, TextField, Typography, useMediaQuery, useTheme,
} from '@mui/material';
import { Add, Remove } from '@mui/icons-material';
import { Catalogue, CatalogueProduct, RepStop, creditRefusal, placeRepOrder, rateFor, repCatalogue } from '@/lib/repositories/field-team';
import { isNetworkError } from '@/lib/services/field/visit-queue';
import { localId } from '@/lib/services/pos-counter/local-store';

const money = (v: number) => `₹${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

interface Props { open: boolean; sellerId: string; stop: RepStop | null; online: boolean; onClose: () => void; onPlaced: (message: string) => void }

export default function RepOrderDialog({ open, sellerId, stop, online, onClose, onPlaced }: Props) {
  const theme = useTheme();
  const fullScreen = useMediaQuery(theme.breakpoints.down('sm'));
  const [term, setTerm] = useState('');
  const [cat, setCat] = useState<Catalogue | null>(null);
  const [cart, setCart] = useState<Map<string, { product: CatalogueProduct; quantity: number }>>(new Map());
  const [notes, setNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [credit, setCredit] = useState<string | null>(null);
  const requestId = useRef(localId('order'));

  useEffect(() => {
    if (!open) return;
    setTerm(''); setCart(new Map()); setNotes(''); setError(null); setCredit(null);
    requestId.current = localId('order');
  }, [open, stop?.stop_id]);

  useEffect(() => {
    if (!open || !stop || !online) return;
    let cancelled = false;
    const t = setTimeout(() => {
      repCatalogue(sellerId, stop.stop_id, term).then((c) => { if (!cancelled) setCat(c); })
        .catch((e) => { if (!cancelled) setError(e?.message || 'Could not load the products'); });
    }, 250);
    return () => { cancelled = true; clearTimeout(t); };
  }, [open, stop, term, sellerId, online]);

  // A different cart is a different order.
  const cartKey = Array.from(cart.values()).map((l) => `${l.product.id}:${l.quantity}`).join('|');
  useEffect(() => { requestId.current = localId('order'); setCredit(null); }, [cartKey]);

  const lines = Array.from(cart.values()).filter((l) => l.quantity > 0);
  const total = useMemo(() => lines.reduce((s, l) => s + Math.round(l.quantity * rateFor(l.product, l.quantity) * 100) / 100, 0), [lines]);

  const setQty = (p: CatalogueProduct, q: number) => setCart((c) => {
    const next = new Map(c);
    const qty = Math.max(0, Math.round(q * 1000) / 1000);
    if (qty === 0) next.delete(p.id); else next.set(p.id, { product: p, quantity: qty });
    return next;
  });

  const submit = async (hold: boolean) => {
    if (!stop || lines.length === 0) return;
    setBusy(true);
    setError(null);
    try {
      const r = await placeRepOrder(sellerId, {
        stopId: stop.stop_id, lines: lines.map((l) => ({ product_id: l.product.id, quantity: l.quantity })), notes,
        holdForReview: hold, reviewNote: hold ? credit : null, requestId: requestId.current,
      });
      onPlaced(r.held ? `Order ${r.so_number} (${money(r.total_amount)}) held for the office.` : `Order ${r.so_number} placed: ${money(r.total_amount)}.`);
    } catch (e: any) {
      const msg = e?.message || 'Could not place the order';
      const refusal = creditRefusal(msg);
      if (refusal) setCredit(refusal);
      else setError(isNetworkError(e) ? 'No connection. Try again: the order will be placed once.' : msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={busy ? undefined : onClose} fullScreen={fullScreen} fullWidth maxWidth="sm">
      <DialogTitle>Order for {stop?.customer.name}</DialogTitle>
      <DialogContent dividers>
        {!online && <Alert severity="warning" sx={{ mb: 2 }}>Taking an order needs a connection.</Alert>}
        {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}
        {credit && (
          <Alert severity="warning" sx={{ mb: 2 }}>
            {credit}
            <Typography variant="body2" sx={{ mt: 1 }}>Collect a payment first, or hold the order for the office to decide.</Typography>
          </Alert>
        )}
        {cat?.credit && (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Due {money(cat.credit.amount_due)}{cat.credit.available != null ? ` · credit left ${money(cat.credit.available)}` : ''}
          </Typography>
        )}
        {(cat?.offers.length ?? 0) > 0 && (
          <Box sx={{ mb: 1 }}>
            {cat!.offers.map((o) => <Chip key={o.id} size="small" color="success" variant="outlined" label={o.name} sx={{ mr: 0.5, mb: 0.5 }} />)}
          </Box>
        )}
        <TextField fullWidth size="small" label="Search products" value={term} onChange={(e) => setTerm(e.target.value)} disabled={!online} sx={{ mb: 1 }} />
        <List dense sx={{ maxHeight: fullScreen ? undefined : 320, overflowY: 'auto' }}>
          {(cat?.products || []).map((p) => {
            const q = cart.get(p.id)?.quantity ?? 0;
            const rate = rateFor(p, Math.max(q, 1));
            return (
              <ListItem key={p.id} disableGutters secondaryAction={
                <Stack direction="row" alignItems="center" spacing={0.5}>
                  <IconButton size="small" onClick={() => setQty(p, q - 1)} disabled={q <= 0} aria-label={`Fewer ${p.name}`}><Remove fontSize="small" /></IconButton>
                  <TextField size="small" value={q || ''} placeholder="0" sx={{ width: 64 }} inputProps={{ inputMode: 'decimal', style: { textAlign: 'center' }, 'aria-label': `Quantity of ${p.name}` }}
                    onChange={(e) => setQty(p, Number(e.target.value) || 0)} />
                  <IconButton size="small" onClick={() => setQty(p, q + 1)} aria-label={`More ${p.name}`}><Add fontSize="small" /></IconButton>
                </Stack>
              }>
                <ListItemText sx={{ pr: 18 }} primary={p.name}
                  secondary={`${money(rate)}${p.unit ? ` / ${p.unit}` : ''}${p.slabs.length ? ` · ${p.slabs.map((s) => `${s.min_quantity}+ at ${money(s.price)}`).join(', ')}` : ''} · stock ${p.stock ?? 0}`} />
              </ListItem>
            );
          })}
        </List>
        {lines.length > 0 && (
          <>
            <Divider sx={{ my: 1 }} />
            {lines.map((l) => (
              <Typography key={l.product.id} variant="body2">{l.quantity} × {l.product.name} @ {money(rateFor(l.product, l.quantity))}
                {l.product.stock != null && l.quantity > l.product.stock ? ' (more than in stock)' : ''}</Typography>
            ))}
            <Typography variant="subtitle1" fontWeight={700} sx={{ mt: 1 }}>About {money(total)}</Typography>
            <Typography variant="caption" color="text.secondary">The office bill shows the final amount with GST.</Typography>
            <TextField fullWidth size="small" label="Note for the office (optional)" value={notes} onChange={(e) => setNotes(e.target.value)} sx={{ mt: 1 }} inputProps={{ maxLength: 500 }} />
          </>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        {credit && <Button color="warning" variant="outlined" onClick={() => submit(true)} disabled={busy || !online}>Hold for the office</Button>}
        <Button variant="contained" onClick={() => submit(false)} disabled={busy || !online || lines.length === 0}>{busy ? 'Placing…' : 'Place order'}</Button>
      </DialogActions>
    </Dialog>
  );
}
