'use client';
/**
 * Create, edit (draft) and act on a quotation: send, accept / reject, convert to a
 * sales order, print. Totals and the number are assigned by erp_save_quotation.
 */
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, Chip, FormControlLabel, Grid, LinearProgress, Switch, TextField, Typography,
} from '@mui/material';
import { toast } from 'react-hot-toast';
import PageShell from '@/components/erp/PageShell';
import LineItemsEditor, { EditableLine, emptyLine, lineFromRow, toDocLines } from '@/components/erp/LineItemsEditor';
import { useAuth } from '@/contexts/AuthContext';
import { fetchCustomersOnline } from '@/lib/repositories/customers-repository';
import {
  convertQuotationToSalesOrder, getQuotation, newRequestId, saveQuotation, setQuotationStatus, getCompanySettings,
} from '@/lib/repositories/erp-modules';
import { printDocument, sellerBlock, localDate } from '@/lib/services/print-document';
import { usePricesIncludeGst } from '@/hooks/usePricesIncludeGst';

const STATUS_COLOR: Record<string, any> = {
  draft: 'default', sent: 'info', accepted: 'success', rejected: 'error', expired: 'warning', converted: 'primary',
};

export default function QuotationForm({ id }: { id?: string }) {
  const router = useRouter();
  const { user, sellerDetails } = useAuth();
  const sellerId = user?.id || '';
  const [loading, setLoading] = useState(!!id);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [quotation, setQuotation] = useState<any>(null);
  const [customers, setCustomers] = useState<any[]>([]);
  const [customerId, setCustomerId] = useState<string | null>(null);
  const [date, setDate] = useState(localDate());
  const [validUntil, setValidUntil] = useState('');
  const [notes, setNotes] = useState('');
  const [terms, setTerms] = useState('');
  const [lines, setLines] = useState<EditableLine[]>([emptyLine()]);
  // Prices include GST by default; GST is taken out of the price and shown separately.
  // A new quotation starts from the seller's default; an existing one uses its own lines.
  const [pricesIncludeGst, setPricesIncludeGst] = usePricesIncludeGst(sellerId, !id);
  const requestIdRef = useRef(newRequestId('save_quotation'));

  const load = async () => {
    if (!sellerId || !id) return;
    setLoading(true);
    try {
      const q = await getQuotation(sellerId, id);
      if (!q) throw new Error('Quotation not found');
      setQuotation(q);
      setCustomerId(q.customer_id);
      setDate(q.quotation_date);
      setValidUntil(q.valid_until || '');
      setNotes(q.notes || '');
      setTerms(q.terms_conditions || '');
      setLines((q.items || []).map(lineFromRow));
      // Quotations saved before inclusive pricing have price_includes_tax FALSE.
      setPricesIncludeGst((q.items || []).length === 0 || (q.items || []).every((i: any) => i.price_includes_tax === true));
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!sellerId) return;
    fetchCustomersOnline(sellerId).then(setCustomers).catch(() => setCustomers([]));
    if (id) load();
    else getCompanySettings(sellerId).then((s) => s?.invoice_terms && setTerms(s.invoice_terms)).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sellerId, id]);

  const editable = !quotation || quotation.status === 'draft';

  const handleSave = async () => {
    const docLines = toDocLines(lines, true, pricesIncludeGst);
    if (docLines.length === 0) return setError('Add at least one line with a quantity');
    setSaving(true);
    setError(null);
    try {
      const res = await saveQuotation({
        sellerId, quotationId: quotation?.id ?? null, customerId, quotationDate: date,
        validUntil: validUntil || null, notes, terms, lines: docLines, requestId: requestIdRef.current,
      });
      requestIdRef.current = newRequestId('save_quotation');
      toast.success(`Quotation ${res.quotation_number} saved`);
      if (!quotation) router.replace(`/erp/sales/quotations/${res.quotation_id}`);
      else await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (status: any) => {
    try {
      await setQuotationStatus(sellerId, quotation.id, status);
      toast.success(`Marked ${status}`);
      await load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  const handleConvert = async () => {
    setSaving(true);
    try {
      await convertQuotationToSalesOrder(sellerId, quotation.id);
      toast.success('Sales order created');
      await load();
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSaving(false);
    }
  };

  const handlePrint = () => {
    const ok = printDocument({
      title: 'Quotation',
      number: quotation.quotation_number,
      date: quotation.quotation_date,
      extraDates: [['Valid until', quotation.valid_until]],
      seller: sellerBlock(sellerDetails),
      partyLabel: 'Quotation for',
      party: quotation.customer ? { name: quotation.customer.business_name, phone: quotation.customer.phone_number, gstin: quotation.customer.gst_number } : null,
      lines: (quotation.items || []).map((i: any) => ({ ...i, quantity: Number(i.quantity), unit_price: Number(i.unit_price), total_amount: Number(i.total_amount) })),
      totals: { subtotal: Number(quotation.subtotal), discount: Number(quotation.discount_amount), tax: Number(quotation.tax_amount), total: Number(quotation.total_amount) },
      notes: quotation.notes,
      terms: quotation.terms_conditions,
    });
    if (!ok) toast.error('Allow pop-ups to print');
  };

  return (
    <PageShell
      title={quotation ? `Quotation ${quotation.quotation_number}` : 'New quotation'}
      subtitle={quotation ? undefined : pricesIncludeGst ? 'Prices include GST; the GST in each line is shown separately.' : 'Prices are before GST; GST is added per line.'}
      backPath="/erp/sales/quotations"
      actions={
        quotation && (
          <>
            <Button variant="outlined" onClick={handlePrint}>Print</Button>
            {quotation.status === 'draft' && <Button variant="outlined" onClick={() => changeStatus('sent')}>Mark sent</Button>}
            {['draft', 'sent'].includes(quotation.status) && (
              <>
                <Button variant="outlined" color="error" onClick={() => changeStatus('rejected')}>Rejected</Button>
                <Button variant="outlined" color="success" onClick={() => changeStatus('accepted')}>Accepted</Button>
              </>
            )}
            {['draft', 'sent', 'accepted'].includes(quotation.status) && !quotation.sales_order_id && (
              <Button variant="contained" disabled={saving} onClick={handleConvert}>Convert to sales order</Button>
            )}
          </>
        )
      }
    >
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
      {quotation && (
        <Box sx={{ mb: 2, display: 'flex', gap: 1, alignItems: 'center' }}>
          <Chip label={quotation.status} color={STATUS_COLOR[quotation.status]} sx={{ textTransform: 'capitalize' }} />
          {quotation.sales_order_id && (
            <Button size="small" onClick={() => router.push('/erp/sales/orders')}>View sales order</Button>
          )}
          {!editable && <Typography variant="body2" color="text.secondary">Only draft quotations can be edited.</Typography>}
        </Box>
      )}
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} md={6}>
              <Autocomplete
                options={customers}
                disabled={!editable}
                getOptionLabel={(c: any) => `${c.business_name}${c.phone_number ? ` · ${c.phone_number}` : ''}`}
                value={customers.find((c) => c.id === customerId) || null}
                onChange={(_, c: any) => setCustomerId(c?.id ?? null)}
                renderInput={(p) => <TextField {...p} label="Customer" helperText="Add new customers under ERP → Customers" />}
              />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <TextField label="Date" type="date" fullWidth disabled={!editable} value={date} onChange={(e) => setDate(e.target.value)} InputLabelProps={{ shrink: true }} />
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <TextField label="Valid until" type="date" fullWidth disabled={!editable} value={validUntil} onChange={(e) => setValidUntil(e.target.value)} InputLabelProps={{ shrink: true }} helperText={validUntil ? ' ' : 'Default from settings'} />
            </Grid>
          </Grid>
        </CardContent>
      </Card>
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <FormControlLabel
            sx={{ mb: 1 }}
            control={<Switch checked={pricesIncludeGst} disabled={!editable} onChange={(e) => setPricesIncludeGst(e.target.checked)} />}
            label={pricesIncludeGst ? 'Prices include GST' : 'GST added on top of the price'}
          />
          <LineItemsEditor sellerId={sellerId} lines={lines} onChange={setLines} readOnly={!editable} pricesIncludeTax={pricesIncludeGst} />
        </CardContent>
      </Card>
      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} md={6}>
              <TextField label="Notes" fullWidth multiline minRows={2} disabled={!editable} value={notes} onChange={(e) => setNotes(e.target.value)} />
            </Grid>
            <Grid item xs={12} md={6}>
              <TextField label="Terms & conditions" fullWidth multiline minRows={2} disabled={!editable} value={terms} onChange={(e) => setTerms(e.target.value)} />
            </Grid>
          </Grid>
        </CardContent>
      </Card>
      {editable && (
        <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 1 }}>
          <Button onClick={() => router.push('/erp/sales/quotations')}>Cancel</Button>
          <Button variant="contained" disabled={saving || !sellerId} onClick={handleSave}>
            {saving ? 'Saving…' : quotation ? 'Save changes' : 'Save quotation'}
          </Button>
        </Box>
      )}
    </PageShell>
  );
}
