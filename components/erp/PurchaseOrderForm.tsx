'use client';
/**
 * Purchase order: create / edit a draft, send it, cancel it, receive goods into stock
 * (erp_receive_purchase_order posts each line to the stock ledger at the PO rate) and
 * print.
 */
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  Grid, LinearProgress, MenuItem, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import { toast } from 'react-hot-toast';
import PageShell from '@/components/erp/PageShell';
import LineItemsEditor, { EditableLine, emptyLine, lineFromRow, toDocLines } from '@/components/erp/LineItemsEditor';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase';
import {
  getPurchaseOrder, newRequestId, receivePurchaseOrder, savePurchaseOrder, setPurchaseOrderStatus,
} from '@/lib/repositories/erp-modules';
import { printDocument, sellerBlock, localDate } from '@/lib/services/print-document';

const STATUS_COLOR: Record<string, any> = {
  draft: 'default', sent: 'info', partially_received: 'warning', received: 'success', cancelled: 'error',
};

export default function PurchaseOrderForm({ id }: { id?: string }) {
  const router = useRouter();
  const { user, sellerDetails } = useAuth();
  const sellerId = user?.id || '';
  const [loading, setLoading] = useState(!!id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [po, setPo] = useState<any>(null);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [supplierId, setSupplierId] = useState<string | null>(null);
  const [warehouseId, setWarehouseId] = useState<string>('');
  const [orderDate, setOrderDate] = useState(localDate());
  const [expected, setExpected] = useState('');
  const [notes, setNotes] = useState('');
  const [lines, setLines] = useState<EditableLine[]>([emptyLine()]);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [receiveQty, setReceiveQty] = useState<Record<string, string>>({});
  const saveKey = useRef(newRequestId('save_purchase_order'));
  const receiveKey = useRef(newRequestId('receive_purchase_order'));

  const load = async () => {
    if (!sellerId || !id) return;
    setLoading(true);
    try {
      const row = await getPurchaseOrder(sellerId, id);
      if (!row) throw new Error('Purchase order not found');
      setPo(row);
      setSupplierId(row.supplier_id);
      setWarehouseId(row.warehouse_id || '');
      setOrderDate(row.order_date);
      setExpected(row.expected_delivery_date || '');
      setNotes(row.notes || '');
      setLines((row.items || []).map(lineFromRow));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!sellerId) return;
    const supabase = createClient() as any;
    supabase.from('suppliers').select('id, name, phone, gst_number').eq('seller_id', sellerId).eq('status', 'active').order('name')
      .then(({ data }: any) => setSuppliers(data || []));
    supabase.from('warehouses').select('id, name, is_default').eq('seller_id', sellerId).eq('is_active', true).order('name')
      .then(({ data }: any) => setWarehouses(data || []));
    if (id) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sellerId, id]);

  const editable = !po || po.status === 'draft';

  const handleSave = async () => {
    if (!supplierId) return setError('Choose a supplier');
    const docLines = toDocLines(lines);
    if (docLines.length === 0) return setError('Add at least one line with a quantity');
    if (docLines.some((l) => l.unit_price == null)) return setError('Every line needs a rate');
    setSaving(true);
    setError(null);
    try {
      const res = await savePurchaseOrder({
        sellerId, poId: po?.id ?? null, supplierId, warehouseId: warehouseId || null, orderDate,
        expectedDate: expected || null, notes, lines: docLines, requestId: saveKey.current,
      });
      saveKey.current = newRequestId('save_purchase_order');
      toast.success(`Purchase order ${res.po_number} saved`);
      if (!po) router.replace(`/erp/purchase/orders/${res.purchase_order_id}`);
      else await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (status: 'sent' | 'cancelled' | 'draft') => {
    try {
      await setPurchaseOrderStatus(sellerId, po.id, status);
      toast.success(status === 'sent' ? 'Marked sent to supplier' : status === 'cancelled' ? 'Purchase order cancelled' : 'Back to draft');
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const openReceive = () => {
    receiveKey.current = newRequestId('receive_purchase_order');
    setReceiveQty(Object.fromEntries((po.items || []).map((i: any) => [i.id, String(Math.max(0, Number(i.quantity) - Number(i.received_quantity || 0)))])));
    setReceiveOpen(true);
  };

  const handleReceive = async () => {
    const payload = Object.entries(receiveQty)
      .map(([item_id, q]) => ({ item_id, quantity: Number(q) || 0 }))
      .filter((l) => l.quantity > 0);
    if (payload.length === 0) return toast.error('Enter a received quantity');
    setSaving(true);
    try {
      const res = await receivePurchaseOrder(sellerId, po.id, payload, receiveKey.current);
      toast.success(res.status === 'received' ? 'All goods received and added to stock' : 'Goods received and added to stock');
      setReceiveOpen(false);
      await load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    const ok = printDocument({
      title: 'Purchase Order',
      number: po.po_number,
      date: po.order_date,
      extraDates: [['Expected delivery', po.expected_delivery_date]],
      seller: sellerBlock(sellerDetails),
      partyLabel: 'Supplier',
      party: po.supplier ? { name: po.supplier.name, phone: po.supplier.phone, gstin: po.supplier.gst_number } : null,
      lines: (po.items || []).map((i: any) => ({ ...i, quantity: Number(i.quantity), unit_price: Number(i.unit_price), total_amount: Number(i.total_amount) })),
      totals: { subtotal: Number(po.subtotal), tax: Number(po.tax_amount), total: Number(po.total_amount) },
      notes: po.notes,
    });
    if (!ok) toast.error('Allow pop-ups to print');
  };

  return (
    <PageShell
      title={po ? `Purchase order ${po.po_number}` : 'New purchase order'}
      subtitle={po ? undefined : 'Rates are before GST. Stock is added when you receive the goods.'}
      backPath="/erp/purchase/orders"
      actions={
        po && (
          <>
            <Button variant="outlined" onClick={handlePrint}>Print</Button>
            {po.status === 'draft' && <Button variant="outlined" onClick={() => changeStatus('sent')}>Mark sent</Button>}
            {['draft', 'sent'].includes(po.status) && (
              <Button variant="outlined" color="error" onClick={() => confirm('Cancel this purchase order?') && changeStatus('cancelled')}>Cancel PO</Button>
            )}
            {['draft', 'sent', 'partially_received'].includes(po.status) && (
              <Button variant="contained" onClick={openReceive}>Receive goods</Button>
            )}
          </>
        )
      }
    >
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
      {po && (
        <Box sx={{ mb: 2, display: 'flex', gap: 1, alignItems: 'center' }}>
          <Chip label={String(po.status).replace('_', ' ')} color={STATUS_COLOR[po.status]} sx={{ textTransform: 'capitalize' }} />
          {!editable && <Typography variant="body2" color="text.secondary">Only draft purchase orders can be edited.</Typography>}
        </Box>
      )}
      {suppliers.length === 0 && !loading && (
        <Alert severity="info" sx={{ mb: 2 }}>
          Add a supplier first under ERP → Purchase → Suppliers.
        </Alert>
      )}
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} md={5}>
              <Autocomplete
                options={suppliers}
                disabled={!editable}
                getOptionLabel={(s: any) => s.name}
                value={suppliers.find((s) => s.id === supplierId) || null}
                onChange={(_, s: any) => setSupplierId(s?.id ?? null)}
                renderInput={(p) => <TextField {...p} label="Supplier" required />}
              />
            </Grid>
            <Grid item xs={12} md={3}>
              <TextField select fullWidth label="Receive into" disabled={!editable} value={warehouseId} onChange={(e) => setWarehouseId(e.target.value)} helperText="Default warehouse if empty">
                <MenuItem value="">Default warehouse</MenuItem>
                {warehouses.map((w) => <MenuItem key={w.id} value={w.id}>{w.name}</MenuItem>)}
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6} md={2}>
              <TextField label="Order date" type="date" fullWidth disabled={!editable} value={orderDate} onChange={(e) => setOrderDate(e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={12} sm={6} md={2}>
              <TextField label="Expected" type="date" fullWidth disabled={!editable} value={expected} onChange={(e) => setExpected(e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
          </Grid>
        </CardContent>
      </Card>
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <LineItemsEditor sellerId={sellerId} lines={lines} onChange={setLines} readOnly={!editable} />
          {po && !editable && (
            <Table size="small" sx={{ mt: 2 }}>
              <TableHead><TableRow><TableCell>Item</TableCell><TableCell align="right">Ordered</TableCell><TableCell align="right">Received</TableCell></TableRow></TableHead>
              <TableBody>
                {(po.items || []).map((i: any) => (
                  <TableRow key={i.id}><TableCell>{i.description}</TableCell><TableCell align="right">{Number(i.quantity)}</TableCell><TableCell align="right">{Number(i.received_quantity || 0)}</TableCell></TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <TextField label="Notes for the supplier" fullWidth multiline minRows={2} disabled={!editable} value={notes} onChange={(e) => setNotes(e.target.value)} />
        </CardContent>
      </Card>
      {editable && (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
          <Button onClick={() => router.push('/erp/purchase/orders')}>Cancel</Button>
          <Button variant="contained" disabled={saving || !sellerId} onClick={handleSave}>
            {saving ? 'Saving…' : po ? 'Save changes' : 'Save purchase order'}
          </Button>
        </Box>
      )}

      <Dialog open={receiveOpen} onClose={() => !saving && setReceiveOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Receive goods</DialogTitle>
        <DialogContent>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
            Received quantities are added to stock at the PO rate.
          </Typography>
          <Table size="small">
            <TableHead><TableRow><TableCell>Item</TableCell><TableCell align="right">Open</TableCell><TableCell align="right" sx={{ width: 130 }}>Received now</TableCell></TableRow></TableHead>
            <TableBody>
              {(po?.items || []).map((i: any) => {
                const open = Number(i.quantity) - Number(i.received_quantity || 0);
                return (
                  <TableRow key={i.id}>
                    <TableCell>{i.description}{!i.product_id && <Typography variant="caption" display="block" color="text.secondary">Not a stock item</Typography>}</TableCell>
                    <TableCell align="right">{open} {i.unit || ''}</TableCell>
                    <TableCell align="right">
                      <TextField size="small" type="number" disabled={open <= 0} value={receiveQty[i.id] ?? ''} inputProps={{ min: 0, max: open, step: 'any' }}
                        onChange={(e) => setReceiveQty({ ...receiveQty, [i.id]: e.target.value })} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setReceiveOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={handleReceive} disabled={saving}>{saving ? 'Saving…' : 'Add to stock'}</Button>
        </DialogActions>
      </Dialog>
    </PageShell>
  );
}
