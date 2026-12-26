'use client';
/**
 * Create or edit a draft supplier claim. Lines either point at a source (a scheme share,
 * a batch, a write-off, a purchase shortage: the database caps them) or are typed in.
 * "Save and send" saves the draft and submits it in one go.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Grid, IconButton, InputAdornment, MenuItem,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { Delete } from '@mui/icons-material';
import { toast } from 'react-hot-toast';
import {
  REASON_LABEL, newRequestId, round2, saveClaim, submitClaim, type ClaimDetail, type ClaimLineInput, type ClaimReason,
  type ClaimSourceType, type Entitlement,
} from '@/lib/repositories/claims';
import { localDate } from '@/lib/services/print-document';

export interface EditorLine {
  key: string;
  source_type: ClaimSourceType;
  source_id: string | null;
  product_id: string | null;
  description: string;
  quantity: string;
  amount: string;
  /** Units / rupees the source still allows (for the hint and the unit rate). */
  max_units: number | null;
  max_amount: number | null;
}

const SOURCE_LABEL: Record<ClaimSourceType, string> = {
  scheme: 'Scheme', lot: 'Batch', adjustment: 'Write-off', po_item: 'Shortage', manual: 'Typed',
};
let keySeq = 0;
const newKey = () => `l${++keySeq}`;

export function linesFromEntitlements(rows: Entitlement[]): EditorLine[] {
  return rows.map((e) => ({
    key: newKey(), source_type: e.source_type, source_id: e.source_id, product_id: e.product_id, description: e.description,
    quantity: e.remaining_units == null ? '' : String(e.remaining_units),
    amount: String(e.remaining_amount || ''),
    max_units: e.remaining_units, max_amount: e.remaining_units == null ? e.remaining_amount : null,
  }));
}

const emptyLine = (): EditorLine => ({
  key: newKey(), source_type: 'manual', source_id: null, product_id: null, description: '', quantity: '', amount: '', max_units: null, max_amount: null,
});

export default function ClaimEditor({ open, sellerId, suppliers, claim, initial, onClose, onSaved }: {
  open: boolean;
  sellerId: string;
  suppliers: { id: string; name: string }[];
  /** A draft being edited. */
  claim?: ClaimDetail | null;
  /** A new claim started from entitlements. */
  initial?: { supplier_id: string | null; reason: ClaimReason; lines: EditorLine[] } | null;
  onClose: () => void;
  onSaved: (claimId: string) => void;
}) {
  const [supplierId, setSupplierId] = useState('');
  const [reason, setReason] = useState<ClaimReason>('other');
  const [claimDate, setClaimDate] = useState(localDate());
  const [deadline, setDeadline] = useState('');
  const [preferred, setPreferred] = useState('');
  const [assignedTo, setAssignedTo] = useState('');
  const [notes, setNotes] = useState('');
  const [evidence, setEvidence] = useState('');
  const [reference, setReference] = useState('');
  const [lines, setLines] = useState<EditorLine[]>([emptyLine()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const saveKey = useRef(newRequestId('save_supplier_claim'));

  useEffect(() => {
    if (!open) return;
    saveKey.current = newRequestId('save_supplier_claim');
    setError(null);
    if (claim) {
      setSupplierId(claim.supplier_id);
      setReason(claim.reason);
      setClaimDate(claim.claim_date);
      setDeadline(claim.deadline || '');
      setPreferred(claim.preferred_settlement || '');
      setAssignedTo(claim.assigned_to || '');
      setNotes(claim.notes || '');
      setEvidence(claim.evidence || '');
      setReference(claim.supplier_reference || '');
      setLines(claim.lines.map((l) => ({
        key: newKey(), source_type: l.source_type, source_id: l.source_id, product_id: l.product_id, description: l.description,
        quantity: l.quantity == null ? '' : String(l.quantity), amount: String(l.requested_amount), max_units: null, max_amount: null,
      })));
    } else {
      setSupplierId(initial?.supplier_id || '');
      setReason(initial?.reason || 'other');
      setClaimDate(localDate());
      setDeadline('');
      setPreferred('');
      setAssignedTo('');
      setNotes('');
      setEvidence('');
      setReference('');
      setLines(initial?.lines?.length ? initial.lines : [emptyLine()]);
    }
  }, [open, claim, initial]);

  const total = useMemo(() => round2(lines.reduce((s, l) => s + (Number(l.amount) || 0), 0)), [lines]);
  const setLine = (key: string, patch: Partial<EditorLine>) => setLines((p) => p.map((l) => (l.key === key ? { ...l, ...patch } : l)));

  const changeUnits = (l: EditorLine, q: string) => {
    // Keep the amount at the source's rate when the units change.
    const patch: Partial<EditorLine> = { quantity: q };
    if (l.max_units && l.max_units > 0 && l.amount && Number(l.quantity) > 0) {
      const rate = Number(l.amount) / Number(l.quantity);
      if (Number(q) > 0) patch.amount = String(round2(rate * Number(q)));
    }
    setLine(l.key, patch);
  };

  const save = async (send: boolean) => {
    setError(null);
    if (!supplierId) return setError('Choose the supplier');
    const payload: ClaimLineInput[] = [];
    for (const l of lines) {
      if (l.source_type === 'manual' && !l.description.trim() && !l.amount) continue;
      if (!(Number(l.amount) > 0)) return setError(`Enter the amount for ${l.description || 'each line'}`);
      if (l.source_type === 'manual' && !l.description.trim()) return setError('Describe each typed line');
      payload.push({
        source_type: l.source_type, source_id: l.source_id, product_id: l.product_id, description: l.description.trim() || null,
        quantity: l.quantity ? Number(l.quantity) : null, amount: Number(l.amount),
      });
    }
    if (payload.length === 0) return setError('Add at least one line');
    setBusy(true);
    try {
      const res = await saveClaim(sellerId, claim?.id ?? null, {
        supplier_id: supplierId, reason, claim_date: claimDate, deadline: deadline || null,
        preferred_settlement: (preferred || null) as any, assigned_to: assignedTo.trim() || null, notes: notes.trim() || null,
        evidence: evidence.trim() || null,
      }, payload, saveKey.current);
      saveKey.current = newRequestId('save_supplier_claim');
      if (send) {
        await submitClaim(sellerId, res.claim_id, reference.trim() || null, null);
        toast.success(`Claim ${res.claim_number} sent: ₹${res.requested_amount}`);
      } else {
        toast.success(`Claim ${res.claim_number} saved as a draft`);
      }
      onSaved(res.claim_id);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onClose={() => !busy && onClose()} maxWidth="md" fullWidth>
      <DialogTitle>{claim ? `Edit draft ${claim.claim_number}` : 'New supplier claim'}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Grid container spacing={2} sx={{ mt: 0 }}>
          <Grid item xs={12} md={5}>
            <TextField select fullWidth label="Supplier" required value={supplierId} onChange={(e) => setSupplierId(e.target.value)}
              helperText={suppliers.length === 0 ? 'Add a supplier under Purchase → Suppliers first' : undefined}>
              {suppliers.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid item xs={12} md={4}>
            <TextField select fullWidth label="Claim for" value={reason} onChange={(e) => setReason(e.target.value as ClaimReason)}>
              {(Object.keys(REASON_LABEL) as ClaimReason[]).map((k) => <MenuItem key={k} value={k}>{REASON_LABEL[k]}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid item xs={12} md={3}>
            <TextField select fullWidth label="Settle by" value={preferred} onChange={(e) => setPreferred(e.target.value)}>
              <MenuItem value="">Any</MenuItem>
              <MenuItem value="credit">Credit note</MenuItem>
              <MenuItem value="cash">Money</MenuItem>
              <MenuItem value="replacement">Replacement goods</MenuItem>
            </TextField>
          </Grid>
          <Grid item xs={6} md={3}>
            <TextField type="date" fullWidth label="Claim date" InputLabelProps={{ shrink: true }} value={claimDate} onChange={(e) => setClaimDate(e.target.value)} />
          </Grid>
          <Grid item xs={6} md={3}>
            <TextField type="date" fullWidth label="Reply needed by" InputLabelProps={{ shrink: true }} value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </Grid>
          <Grid item xs={6} md={3}>
            <TextField fullWidth label="Handled by" value={assignedTo} onChange={(e) => setAssignedTo(e.target.value)} placeholder="Name" />
          </Grid>
          <Grid item xs={6} md={3}>
            <TextField fullWidth label="Supplier's reference" value={reference} onChange={(e) => setReference(e.target.value)} helperText="Saved when sent" />
          </Grid>
        </Grid>

        <Table size="small" sx={{ mt: 2 }}>
          <TableHead>
            <TableRow><TableCell>What is claimed</TableCell><TableCell align="right" sx={{ width: 110 }}>Units</TableCell><TableCell align="right" sx={{ width: 140 }}>Amount</TableCell><TableCell sx={{ width: 40 }} /></TableRow>
          </TableHead>
          <TableBody>
            {lines.map((l) => (
              <TableRow key={l.key}>
                <TableCell>
                  {l.source_type === 'manual'
                    ? <TextField size="small" fullWidth placeholder="e.g. Rate difference on bill 1234" value={l.description} onChange={(e) => setLine(l.key, { description: e.target.value })} />
                    : <Box><Chip size="small" label={SOURCE_LABEL[l.source_type]} sx={{ mr: 1 }} />{l.description}</Box>}
                  {(l.max_units != null || l.max_amount != null) && (
                    <Typography variant="caption" color="text.secondary">
                      Up to {l.max_units != null ? `${l.max_units} units` : `₹${l.max_amount}`} can be claimed
                    </Typography>
                  )}
                </TableCell>
                <TableCell align="right">
                  {(l.source_type === 'manual' || l.max_units != null || l.quantity) && l.source_type !== 'scheme' ? (
                    <TextField size="small" type="number" value={l.quantity} onChange={(e) => changeUnits(l, e.target.value)} inputProps={{ min: 0, step: 'any' }} />
                  ) : '—'}
                </TableCell>
                <TableCell align="right">
                  <TextField size="small" type="number" value={l.amount} onChange={(e) => setLine(l.key, { amount: e.target.value })}
                    InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} inputProps={{ min: 0, step: 'any' }} />
                </TableCell>
                <TableCell>
                  <IconButton size="small" aria-label="Remove line" disabled={lines.length === 1} onClick={() => setLines((p) => p.filter((x) => x.key !== l.key))}><Delete fontSize="small" /></IconButton>
                </TableCell>
              </TableRow>
            ))}
            <TableRow>
              <TableCell><Button size="small" onClick={() => setLines((p) => [...p, emptyLine()])}>Add a typed line</Button></TableCell>
              <TableCell align="right"><b>Total</b></TableCell>
              <TableCell align="right"><b>₹{total.toLocaleString('en-IN')}</b></TableCell>
              <TableCell />
            </TableRow>
          </TableBody>
        </Table>

        <Grid container spacing={2} sx={{ mt: 1 }}>
          <Grid item xs={12} md={6}>
            <TextField fullWidth multiline minRows={2} label="Evidence" value={evidence} onChange={(e) => setEvidence(e.target.value)}
              placeholder="Delivery note number, photo link, debit note number…" />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField fullWidth multiline minRows={2} label="Notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="outlined" onClick={() => save(false)} disabled={busy}>Save draft</Button>
        <Button variant="contained" onClick={() => save(true)} disabled={busy}>{busy ? 'Saving…' : 'Save and send'}</Button>
      </DialogActions>
    </Dialog>
  );
}
