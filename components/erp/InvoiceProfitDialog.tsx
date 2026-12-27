'use client';
/**
 * Profit of one bill (and its credit notes): each line's net sales, the cost recorded
 * when the goods left stock, free goods, returns, and the stock movements behind it.
 * Seller-only view: cost never appears on the buyer's copy.
 */
import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid, LinearProgress, Table, TableBody, TableCell,
  TableHead, TableRow, Typography,
} from '@mui/material';
import { fetchInvoiceProfit, totalsOf, type CostStatus, type ProfitLine, type ProfitMovement } from '@/lib/repositories/profit';

const money = (n: number | null | undefined) => (n == null ? '—' : `₹${Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);
const STATUS: Record<CostStatus, { label: string; color: 'default' | 'warning' | 'error' | 'success' }> = {
  recorded: { label: 'Recorded cost', color: 'success' },
  unknown: { label: 'Cost unknown', color: 'error' },
  not_stock: { label: 'Not a stock item', color: 'default' },
  kept_as_loss: { label: 'Not restocked: cost kept as loss', color: 'warning' },
};

export default function InvoiceProfitDialog({ open, sellerId, invoice, onClose }: {
  open: boolean; sellerId: string; invoice: { id: string; invoice_number?: string | null } | null; onClose: () => void;
}) {
  const [lines, setLines] = useState<ProfitLine[]>([]);
  const [moves, setMoves] = useState<ProfitMovement[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showMoves, setShowMoves] = useState(false);

  useEffect(() => {
    if (!open || !invoice || !sellerId) return;
    setLoading(true);
    setError(null);
    setShowMoves(false);
    fetchInvoiceProfit(sellerId, invoice.id)
      .then((r) => { setLines(r.lines); setMoves(r.movements); })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false));
  }, [open, invoice, sellerId]);

  const t = totalsOf(lines);
  return (
    <Dialog open={open} onClose={onClose} maxWidth="lg" fullWidth>
      <DialogTitle>Profit on {invoice?.invoice_number || 'bill'}</DialogTitle>
      <DialogContent>
        {loading && <LinearProgress sx={{ mb: 2 }} />}
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        {!loading && !error && (
          <>
            <Grid container spacing={1.5} sx={{ mb: 2 }}>
              {[['Net sales', money(t.revenue)], ['Cost of goods', money(t.cost)], ['Free goods cost', money(t.free_cost)], ['Gross profit', money(t.profit)],
                ['Margin', t.margin == null ? '—' : `${t.margin}%`], ['Supplier share', money(t.supplier_share)]].map(([k, v]) => (
                <Grid item xs={6} md={2} key={k}>
                  <Typography variant="caption" color="text.secondary">{k}</Typography>
                  <Typography variant="h6" color={k === 'Gross profit' && t.profit < 0 ? 'error' : undefined}>{v}</Typography>
                </Grid>
              ))}
            </Grid>
            {t.unknown_lines > 0 && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                {t.unknown_lines} line(s) worth {money(t.unknown_revenue)} have no recorded issue cost (the goods did not leave stock through this bill, or no cost was known then). They are left out of the margin rather than costed at today&apos;s price.
              </Alert>
            )}
            <Table size="small">
              <TableHead><TableRow>
                <TableCell>Line</TableCell><TableCell align="right">Qty</TableCell><TableCell align="right">Net sales</TableCell><TableCell align="right">Unit cost</TableCell>
                <TableCell align="right">Cost</TableCell><TableCell align="right">Profit</TableCell><TableCell>Cost</TableCell>
              </TableRow></TableHead>
              <TableBody>
                {lines.map((l) => {
                  const profit = l.cost_status === 'unknown' ? null : l.net_revenue - (l.cost || 0);
                  return (
                    <TableRow key={l.item_id}>
                      <TableCell>
                        <Typography variant="body2">{l.product_name || l.description}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          {[l.is_return && `Return on ${l.invoice_number}`, l.is_free && 'Free (scheme)', l.batches && `Batch ${l.batches}`,
                            l.supplier_share ? `supplier share ${money(l.supplier_share)}` : null].filter(Boolean).join(' · ')}
                        </Typography>
                      </TableCell>
                      <TableCell align="right">{l.quantity}</TableCell>
                      <TableCell align="right">{money(l.net_revenue)}</TableCell>
                      <TableCell align="right">{money(l.unit_cost)}</TableCell>
                      <TableCell align="right">{money(l.cost)}</TableCell>
                      <TableCell align="right" sx={{ color: profit != null && profit < 0 ? 'error.main' : undefined }}>{money(profit)}</TableCell>
                      <TableCell><Chip size="small" variant="outlined" color={STATUS[l.cost_status].color} label={STATUS[l.cost_status].label} /></TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
            <Box sx={{ mt: 2 }}>
              <Button size="small" onClick={() => setShowMoves((v) => !v)}>{showMoves ? 'Hide' : 'Show'} the stock movements ({moves.length})</Button>
              {showMoves && (
                <Table size="small" sx={{ mt: 1 }}>
                  <TableHead><TableRow><TableCell>When</TableCell><TableCell>Document</TableCell><TableCell>Product</TableCell><TableCell>Direction</TableCell><TableCell align="right">Qty</TableCell><TableCell align="right">Unit cost</TableCell><TableCell>Batch</TableCell></TableRow></TableHead>
                  <TableBody>
                    {moves.map((m) => (
                      <TableRow key={m.movement_id}>
                        <TableCell>{new Date(m.created_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</TableCell>
                        <TableCell>{m.document || m.reference_type}{m.reference_type === 'credit_note' ? ' (return)' : m.reference_type === 'order' ? ' (app order delivery)' : ''}</TableCell>
                        <TableCell>{m.product_name}</TableCell>
                        <TableCell>{m.direction === 'out' ? 'Left stock' : 'Back in stock'}</TableCell>
                        <TableCell align="right">{m.quantity}</TableCell>
                        <TableCell align="right">{money(m.unit_cost)}</TableCell>
                        <TableCell>{m.batch_number || '—'}</TableCell>
                      </TableRow>
                    ))}
                    {moves.length === 0 && <TableRow><TableCell colSpan={7}>No stock movement is linked to this bill.</TableCell></TableRow>}
                  </TableBody>
                </Table>
              )}
            </Box>
          </>
        )}
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
}
