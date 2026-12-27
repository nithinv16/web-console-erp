'use client';

/**
 * Extra barcodes for one product (F12.1): a case or outer pack that adds several units per
 * scan, a promo pack with active dates. The product's own barcode stays on the product and
 * adds one unit. A code can belong to only one active product.
 */
import { useCallback, useEffect, useState } from 'react';
import {
  Alert, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle, IconButton, Stack,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Tooltip, Typography,
} from '@mui/material';
import { Edit as EditIcon } from '@mui/icons-material';
import { PackBarcode, listPackBarcodes, savePackBarcode } from '@/lib/repositories/counter';
import { BARCODE_PATTERN } from '@/lib/services/pos-counter/scan';

interface Props {
  open: boolean;
  onClose: () => void;
  sellerId: string;
  productId: string;
  productName: string;
  productBarcode?: string | null;
  unit?: string | null;
}

const blank = { id: null as string | null, barcode: '', units: '', label: '', activeFrom: '', activeTo: '', isActive: true };

export default function PackBarcodesDialog({ open, onClose, sellerId, productId, productName, productBarcode, unit }: Props) {
  const [rows, setRows] = useState<PackBarcode[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState(blank);

  const load = useCallback(async () => {
    if (!sellerId || !productId) return;
    setLoading(true);
    setError(null);
    try {
      setRows(await listPackBarcodes(sellerId, productId));
    } catch (e: any) {
      setError(e?.message || 'Could not load the barcodes');
    } finally {
      setLoading(false);
    }
  }, [sellerId, productId]);

  useEffect(() => {
    if (open) {
      setForm(blank);
      void load();
    }
  }, [open, load]);

  const save = async (input: typeof blank) => {
    const code = input.barcode.trim();
    const units = Number(input.units);
    if (!BARCODE_PATTERN.test(code)) return setError('A barcode is 3 to 40 letters, digits or dashes');
    if (!(units > 0)) return setError('Enter how many units one scan adds');
    if (input.activeFrom && input.activeTo && input.activeFrom > input.activeTo) return setError('The end date is before the start date');
    setSaving(true);
    setError(null);
    try {
      await savePackBarcode(sellerId, {
        id: input.id, productId, barcode: code, units, label: input.label,
        activeFrom: input.activeFrom || null, activeTo: input.activeTo || null, isActive: input.isActive,
      });
      setForm(blank);
      await load();
    } catch (e: any) {
      setError(e?.message || 'Could not save the barcode');
    } finally {
      setSaving(false);
    }
  };

  const toggle = (row: PackBarcode) => save({
    id: row.id, barcode: row.barcode, units: String(row.units), label: row.label ?? '',
    activeFrom: row.active_from ?? '', activeTo: row.active_to ?? '', isActive: !row.is_active,
  });

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        Pack barcodes · {productName}
        <Typography variant="body2" color="text.secondary">
          Product barcode: {productBarcode || 'none'} (adds 1{unit ? ` ${unit}` : ''} per scan)
        </Typography>
      </DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}
        {loading ? (
          <Stack alignItems="center" sx={{ py: 3 }}><CircularProgress size={24} /></Stack>
        ) : rows.length === 0 ? (
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
            No pack barcodes yet. Add the code printed on a case or outer pack and how many units it holds.
          </Typography>
        ) : (
          <Table size="small" sx={{ mb: 2 }}>
            <TableHead>
              <TableRow>
                <TableCell>Barcode</TableCell><TableCell align="right">Units per scan</TableCell><TableCell>Label</TableCell>
                <TableCell>Active dates</TableCell><TableCell>Status</TableCell><TableCell />
              </TableRow>
            </TableHead>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.id}>
                  <TableCell sx={{ fontFamily: 'monospace' }}>{r.barcode}</TableCell>
                  <TableCell align="right">{r.units}</TableCell>
                  <TableCell>{r.label ?? ''}</TableCell>
                  <TableCell>{r.active_from || r.active_to ? `${r.active_from ?? '…'} to ${r.active_to ?? '…'}` : 'Always'}</TableCell>
                  <TableCell>
                    <Chip size="small" color={r.is_active ? 'success' : 'default'} label={r.is_active ? 'Active' : 'Off'} />
                  </TableCell>
                  <TableCell align="right">
                    <Tooltip title="Edit">
                      <IconButton size="small" onClick={() => setForm({
                        id: r.id, barcode: r.barcode, units: String(r.units), label: r.label ?? '',
                        activeFrom: r.active_from ?? '', activeTo: r.active_to ?? '', isActive: r.is_active,
                      })}><EditIcon fontSize="small" /></IconButton>
                    </Tooltip>
                    <Button size="small" onClick={() => toggle(r)} disabled={saving}>{r.is_active ? 'Turn off' : 'Turn on'}</Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}

        <Typography variant="subtitle2" gutterBottom>{form.id ? 'Edit pack barcode' : 'Add a pack barcode'}</Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1} flexWrap="wrap" useFlexGap>
          <TextField size="small" label="Barcode" value={form.barcode} onChange={(e) => setForm({ ...form, barcode: e.target.value })}
            inputProps={{ maxLength: 40 }} sx={{ minWidth: 200 }} />
          <TextField size="small" type="number" label={`Units per scan${unit ? ` (${unit})` : ''}`} value={form.units}
            onChange={(e) => setForm({ ...form, units: e.target.value })} inputProps={{ min: 0.001, step: 1 }} sx={{ width: 160 }} />
          <TextField size="small" label="Label (optional)" placeholder="Case of 12" value={form.label}
            onChange={(e) => setForm({ ...form, label: e.target.value })} inputProps={{ maxLength: 40 }} />
          <TextField size="small" type="date" label="From (optional)" InputLabelProps={{ shrink: true }} value={form.activeFrom}
            onChange={(e) => setForm({ ...form, activeFrom: e.target.value })} />
          <TextField size="small" type="date" label="To (optional)" InputLabelProps={{ shrink: true }} value={form.activeTo}
            onChange={(e) => setForm({ ...form, activeTo: e.target.value })} />
        </Stack>
        <Stack direction="row" spacing={1} sx={{ mt: 1.5 }}>
          <Button variant="contained" onClick={() => save(form)} disabled={saving}>{form.id ? 'Save changes' : 'Add barcode'}</Button>
          {form.id && <Button onClick={() => setForm(blank)} disabled={saving}>Cancel edit</Button>}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Done</Button>
      </DialogActions>
    </Dialog>
  );
}
