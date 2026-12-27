'use client';

/**
 * Review an earlier basket before it reaches the cart (F12.2): a repeated bill or a held
 * bill whose prices or products changed. Every changed or unavailable line needs a
 * decision; nothing is substituted unless the cashier picks the replacement. Lines left
 * out stay listed.
 */
import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, List, ListItemButton, ListItemText,
  Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import {
  ComparedLine, CurrentProductInfo, RateFor, decide, linesToAdd, pendingCount, unavailableReason,
} from '@/lib/services/pos-counter/repeat';

const money = (v: number | null | undefined) =>
  v == null ? '—' : `₹${Number(v).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

interface Props {
  open: boolean;
  title: string;
  subtitle?: string | null;
  rows: ComparedLine[];
  rateFor: RateFor;
  searchProducts: (term: string) => Promise<CurrentProductInfo[]>;
  onApply: (rows: ComparedLine[]) => void;
  onCancel: () => void;
  applyLabel?: string;
}

const STATE_CHIP: Record<ComparedLine['state'], { label: string; color: 'default' | 'warning' | 'error' }> = {
  same: { label: 'Same', color: 'default' },
  price_changed: { label: 'Price changed', color: 'warning' },
  unavailable: { label: 'Not available', color: 'error' },
};

export default function BasketReviewDialog({ open, title, subtitle, rows: initial, rateFor, searchProducts, onApply, onCancel, applyLabel }: Props) {
  const [rows, setRows] = useState<ComparedLine[]>(initial);
  const [replacing, setReplacing] = useState<string | null>(null);
  const [term, setTerm] = useState('');
  const [results, setResults] = useState<CurrentProductInfo[]>([]);
  const [searchError, setSearchError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setRows(initial);
      setReplacing(null);
      setTerm('');
      setResults([]);
    }
  }, [open, initial]);

  const runSearch = async () => {
    if (!term.trim()) return;
    setSearchError(null);
    try {
      setResults(await searchProducts(term.trim()));
    } catch (e: any) {
      setSearchError(e?.message || 'Search failed');
    }
  };

  const pick = (row: ComparedLine, product: CurrentProductInfo) => {
    const reason = unavailableReason(product);
    if (reason) return setSearchError(`${product.name}: ${reason}`);
    setRows((r) => decide(r, row.key, 'replace', { product, rate: rateFor(product.id, row.quantity, Number(product.price ?? 0)) }));
    setReplacing(null);
    setResults([]);
    setTerm('');
  };

  const pending = pendingCount(rows);
  const adding = linesToAdd(rows).length;

  return (
    <Dialog open={open} onClose={onCancel} maxWidth="md" fullWidth>
      <DialogTitle>
        {title}
        {subtitle && <Typography variant="body2" color="text.secondary">{subtitle}</Typography>}
      </DialogTitle>
      <DialogContent dividers>
        <Alert severity="info" sx={{ mb: 2 }}>
          Products and quantities only. Today&apos;s prices and offers apply; the old bill&apos;s number, payment and
          credit are not copied. Decide every highlighted line.
        </Alert>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Item</TableCell>
              <TableCell align="right">Qty</TableCell>
              <TableCell align="right">Then</TableCell>
              <TableCell align="right">Now</TableCell>
              <TableCell>Decision</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.key} sx={row.decision === 'pending' ? { bgcolor: 'rgba(255, 167, 38, 0.08)' } : undefined}>
                <TableCell>
                  <Typography variant="body2" fontWeight={600}
                    sx={row.decision === 'leave_out' || row.decision === 'replace' ? { textDecoration: 'line-through', color: 'text.secondary' } : undefined}>
                    {row.name}
                  </Typography>
                  <Chip size="small" variant="outlined" color={STATE_CHIP[row.state].color} label={row.reason ?? STATE_CHIP[row.state].label} sx={{ mt: 0.5 }} />
                  {row.replacement && (
                    <Typography variant="body2" color="primary" sx={{ mt: 0.5 }}>
                      Replaced by {row.replacement.product.name} at {money(row.replacement.rate)}
                    </Typography>
                  )}
                  {row.stock != null && row.decision === 'include' && row.stock < row.quantity && (
                    <Typography variant="caption" color="warning.main" display="block">Only {row.stock} in stock</Typography>
                  )}
                </TableCell>
                <TableCell align="right">{row.quantity}{row.unit ? ` ${row.unit}` : ''}</TableCell>
                <TableCell align="right">{money(row.originalRate)}</TableCell>
                <TableCell align="right" sx={row.state === 'price_changed' ? { fontWeight: 700 } : undefined}>{money(row.currentRate)}</TableCell>
                <TableCell>
                  <ToggleButtonGroup size="small" exclusive value={row.decision === 'pending' ? null : row.decision}
                    onChange={(_, v) => {
                      if (v === 'replace') { setReplacing(row.key); setSearchError(null); return; }
                      if (v) setRows((r) => decide(r, row.key, v));
                    }}>
                    {row.state !== 'unavailable' && (
                      <ToggleButton value="include">{row.state === 'price_changed' ? 'Accept new price' : 'Add'}</ToggleButton>
                    )}
                    {row.state === 'unavailable' && (
                      <ToggleButton value="replace">{row.replacement ? 'Change replacement' : 'Pick replacement'}</ToggleButton>
                    )}
                    <ToggleButton value="leave_out">{row.replacement ? 'Reject replacement' : 'Leave out'}</ToggleButton>
                  </ToggleButtonGroup>
                  {replacing === row.key && (
                    <Box sx={{ mt: 1 }}>
                      <Stack direction="row" spacing={1}>
                        <TextField size="small" placeholder="Search a product" value={term}
                          onChange={(e) => setTerm(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && runSearch()} />
                        <Button size="small" onClick={runSearch}>Search</Button>
                        <Button size="small" onClick={() => { setReplacing(null); setResults([]); }}>Cancel</Button>
                      </Stack>
                      {searchError && <Typography variant="caption" color="error">{searchError}</Typography>}
                      <List dense sx={{ maxHeight: 180, overflowY: 'auto' }}>
                        {results.map((p) => (
                          <ListItemButton key={p.id} onClick={() => pick(row, p)}>
                            <ListItemText primary={p.name} secondary={`${money(Number(p.price ?? 0))}${unavailableReason(p) ? ` · ${unavailableReason(p)}` : ''}`} />
                          </ListItemButton>
                        ))}
                      </List>
                    </Box>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </DialogContent>
      <DialogActions>
        <Typography variant="body2" color="text.secondary" sx={{ mr: 'auto', pl: 2 }}>
          {pending > 0 ? `${pending} line${pending === 1 ? '' : 's'} still need a decision` : `${adding} line${adding === 1 ? '' : 's'} will be added`}
        </Typography>
        <Button onClick={onCancel}>Cancel</Button>
        <Button variant="contained" disabled={pending > 0 || adding === 0} onClick={() => onApply(rows)}>
          {applyLabel ?? 'Add to cart'}
        </Button>
      </DialogActions>
    </Dialog>
  );
}
