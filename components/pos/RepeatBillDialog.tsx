'use client';

/** Pick an earlier bill to repeat as a draft (F12.2). The basket is reviewed next. */
import { useCallback, useEffect, useState } from 'react';
import {
  Alert, Button, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, List, ListItemButton,
  ListItemText, Stack, TextField, Typography,
} from '@mui/material';
import { RepeatableBill, repeatableBills } from '@/lib/repositories/counter';

const money = (v: number) => `₹${Number(v ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

interface Props {
  open: boolean;
  sellerId: string;
  customerId: string | null;
  customerName: string | null;
  onPick: (bill: RepeatableBill) => void;
  onClose: () => void;
}

export default function RepeatBillDialog({ open, sellerId, customerId, customerName, onPick, onClose }: Props) {
  const [search, setSearch] = useState('');
  const [bills, setBills] = useState<RepeatableBill[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (term: string) => {
    if (!sellerId) return;
    setLoading(true);
    setError(null);
    try {
      setBills(await repeatableBills(sellerId, { customerId, search: term }));
    } catch (e: any) {
      setError(e?.message || 'Could not load bills. Repeating a bill needs a connection.');
    } finally {
      setLoading(false);
    }
  }, [sellerId, customerId]);

  useEffect(() => {
    if (open) {
      setSearch('');
      void load('');
    }
  }, [open, load]);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>Repeat an earlier bill</DialogTitle>
      <DialogContent dividers>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>
          {customerId ? `Bills for ${customerName ?? 'this customer'}.` : 'Latest bills. Select a customer first to see only theirs.'}
        </Typography>
        <Stack direction="row" spacing={1} sx={{ mb: 1 }}>
          <TextField size="small" fullWidth label="Bill number" value={search} onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && load(search)} />
          <Button onClick={() => load(search)}>Find</Button>
        </Stack>
        {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
        {loading ? (
          <Stack alignItems="center" sx={{ py: 3 }}><CircularProgress size={24} /></Stack>
        ) : bills.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ py: 2 }}>No bills found.</Typography>
        ) : (
          <List dense>
            {bills.map((b) => (
              <ListItemButton key={b.id} onClick={() => onPick(b)}>
                <ListItemText
                  primary={`${b.invoice_number} · ${money(b.total_amount)}`}
                  secondary={`${new Date(b.invoice_date).toLocaleDateString('en-IN')}${b.customer_name ? ` · ${b.customer_name}` : ' · Walk-in'}`}
                />
              </ListItemButton>
            ))}
          </List>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Cancel</Button>
      </DialogActions>
    </Dialog>
  );
}
