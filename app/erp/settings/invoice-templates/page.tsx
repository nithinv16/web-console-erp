'use client';
/**
 * Invoice designs: edit a design (logo, colour, language, paper, optional parts, payment
 * details, terms), preview it on a sample bill (HTML here, PDF on request), save a draft,
 * publish a version, set the default per paper, duplicate, restore an older version.
 * Bills keep the version they were issued under (20261231000000_invoice_designs.sql).
 * Previews never create a bill.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, Grid,
  LinearProgress, List, ListItemButton, ListItemText, MenuItem, Stack, Switch, TextField, Typography,
} from '@mui/material';
import { toast } from 'react-hot-toast';
import PageShell from '@/components/erp/PageShell';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase';
import { DEFAULT_DESIGN, PAPER_LABEL, resolveDesign, type DesignSettings, type DesignShow, type Paper } from '@/lib/services/invoice-render/design';
import { LANGUAGE_LABEL } from '@/lib/services/invoice-render/labels';
import { addressText, buildRenderModel, sampleDoc } from '@/lib/services/invoice-render/model';
import { renderInvoiceHtml } from '@/lib/services/invoice-render/html';
import {
  archiveDesign, duplicateDesign, listDesigns, publishDesign, restoreDesign, saveDesign, setDefaultDesign, type DocType, type InvoiceDesign,
} from '@/lib/repositories/invoice-designs';

const SHOW_LABEL: [keyof DesignShow, string][] = [
  ['logo', 'Logo'], ['hsn', 'HSN column'], ['discount', 'Discount column (when any)'], ['line_tax', 'GST per line'],
  ['amount_in_words', 'Amount in words'], ['bank_details', 'Bank details'], ['upi', 'UPI ID'], ['terms', 'Terms'], ['notes', 'Bill notes'],
  ['signature', 'Signature line'], ['customer_address', 'Buyer address'], ['customer_gstin', 'Buyer GSTIN'], ['balance', 'Paid and balance'],
  ['batch', 'Batch numbers'], ['footer', 'Footer text'],
];

/** Read an image file, scale it to fit 480x240 and return a PNG data URL (small enough to store). */
async function logoToDataUrl(file: File): Promise<string> {
  if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error('Choose a PNG, JPEG or WebP image');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('The image cannot be read')); i.src = url; });
    const k = Math.min(1, 480 / img.width, 240 / img.height);
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * k));
    canvas.height = Math.max(1, Math.round(img.height * k));
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    let out = canvas.toDataURL('image/png');
    if (out.length > 300000) out = canvas.toDataURL('image/jpeg', 0.85);
    if (out.length > 340000) throw new Error('The logo is too large even after resizing');
    return out;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function InvoiceDesignsPage() {
  const { user, sellerDetails } = useAuth();
  const sellerId = user?.id || '';
  const [designs, setDesigns] = useState<InvoiceDesign[]>([]);
  const [loading, setLoading] = useState(true);
  const [selId, setSelId] = useState<string | 'new' | null>(null);
  const [name, setName] = useState('');
  const [docType, setDocType] = useState<DocType>('invoice');
  const [paper, setPaper] = useState<Paper>('a4');
  const [s, setS] = useState<DesignSettings>(DEFAULT_DESIGN);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [longSample, setLongSample] = useState(false);
  const [company, setCompany] = useState<any>({});
  const [dup, setDup] = useState<{ name: string; paper: Paper } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = async (select?: string) => {
    if (!sellerId) return;
    setLoading(true);
    try {
      const d = await listDesigns(sellerId);
      setDesigns(d);
      const keep = select ?? (selId !== 'new' ? selId : null);
      const pick = d.find((x) => x.id === keep) || d[0];
      if (pick) openDesign(pick); else startNew();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    if (!sellerId) return;
    (createClient() as any).from('company_settings').select('contact_phone, bank_name, bank_account, bank_ifsc, upi_id, invoice_terms, invoice_footer')
      .eq('seller_id', sellerId).maybeSingle().then(({ data }: any) => setCompany(data || {}));
    load();
  }, [sellerId]); // eslint-disable-line react-hooks/exhaustive-deps

  const openDesign = (d: InvoiceDesign) => {
    setSelId(d.id); setName(d.name); setDocType(d.doc_type); setPaper(d.paper); setS(resolveDesign(d.draft_settings)); setDirty(false);
  };
  const startNew = () => {
    setSelId('new'); setName(designs.length ? `Design ${designs.length + 1}` : 'My bill'); setDocType('invoice'); setPaper('a4');
    setS({ ...DEFAULT_DESIGN, payment: { ...DEFAULT_DESIGN.payment } }); setDirty(true);
  };
  const sel = designs.find((d) => d.id === selId) || null;
  const change = (patch: Partial<DesignSettings>) => { setS((p) => ({ ...p, ...patch })); setDirty(true); };
  const setShow = (k: keyof DesignShow, v: boolean) => change({ show: { ...s.show, [k]: v } });
  const setPay = (k: keyof DesignSettings['payment'], v: string) => change({ payment: { ...s.payment, [k]: v } });

  const previewHtml = useMemo(() => {
    const m = buildRenderModel({
      doc: sampleDoc({ longNames: longSample ? 60 : 6, credit: docType === 'credit_note' }),
      seller: { name: sellerDetails?.business_name || 'Your business', gstin: (sellerDetails as any)?.gst_number || null, phone: company.contact_phone || null,
        address: addressText((sellerDetails as any)?.address) ?? addressText((sellerDetails as any)?.location_address) },
      buyer: { name: 'Sample Stores', phone: '9000000011', gstin: '32AAAAA0000A1Z5', address: 'Market Road, Kochi' },
      settings: s, paper,
      fallbackPayment: { bank_name: company.bank_name || '', account_number: company.bank_account || '', ifsc: company.bank_ifsc || '', upi_id: company.upi_id || '',
        terms: company.invoice_terms || '', footer: company.invoice_footer || '' },
    });
    return renderInvoiceHtml(m);
  }, [s, paper, docType, longSample, sellerDetails, company]);

  const save = async (): Promise<string | null> => {
    setBusy(true);
    try {
      const r = await saveDesign(sellerId, selId === 'new' ? null : selId, name, docType, paper, s);
      setDirty(false);
      toast.success('Draft saved');
      await load(r.design_id);
      return r.design_id;
    } catch (e: any) {
      toast.error(e.message);
      return null;
    } finally {
      setBusy(false);
    }
  };
  const publish = async () => {
    const id = dirty || selId === 'new' ? await save() : selId;
    if (!id) return;
    setBusy(true);
    try {
      const r = await publishDesign(sellerId, id);
      toast.success(r.unchanged ? 'Already published' : `Published version ${r.version}${r.is_default ? ' · now the default for new bills' : ''}`);
      await load(id);
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const act = async (fn: () => Promise<any>, msg: string, select?: string) => {
    setBusy(true);
    try { const r = await fn(); toast.success(msg); await load(select ?? r?.design_id ?? (selId as string)); } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const previewPdf = async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/invoice-designs/preview', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ settings: s, paper, sample: longSample ? 'long' : 'short', credit: docType === 'credit_note' }) });
      if (!res.ok) throw new Error('The PDF preview could not be made');
      window.open(URL.createObjectURL(await res.blob()), '_blank', 'noopener');
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  };
  const roll = paper === 'thermal80' || paper === 'thermal58';
  const status = selId === 'new' ? 'Not saved' : !sel?.current_version_id ? 'Draft, not published' : sel?.has_unpublished || dirty ? 'Published · changes not published yet' : 'Published';

  return (
    <PageShell
      title="Invoice designs"
      subtitle="Design your bill once. New bills use the default design for their paper; bills already issued keep the design they were issued with."
      actions={<Button variant="outlined" onClick={startNew}>New design</Button>}
    >
      {loading && <LinearProgress sx={{ mb: 2 }} />}
      <Grid container spacing={2}>
        <Grid item xs={12} md={3}>
          <Card>
            <List dense>
              {designs.map((d) => (
                <ListItemButton key={d.id} selected={d.id === selId} onClick={() => (!dirty || confirm('Discard the changes you have not saved?')) && openDesign(d)}>
                  <ListItemText primary={d.name}
                    secondary={<span>{PAPER_LABEL[d.paper]}{d.doc_type === 'credit_note' ? ' · credit notes' : ''}{d.current_version_id ? ` · v${d.versions[0]?.version ?? 1}` : ' · draft'}</span>} />
                  {d.is_default && <Chip size="small" color="primary" label="Default" />}
                </ListItemButton>
              ))}
              {selId === 'new' && <ListItemButton selected><ListItemText primary={name || 'New design'} secondary="Not saved" /></ListItemButton>}
              {designs.length === 0 && selId !== 'new' && <Box sx={{ p: 2 }}><Typography variant="body2" color="text.secondary">No designs yet: bills use the built-in design.</Typography></Box>}
            </List>
          </Card>
        </Grid>

        <Grid item xs={12} md={4}>
          <Card>
            <CardContent sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
              <Chip size="small" label={status} color={status === 'Published' ? 'success' : 'warning'} sx={{ alignSelf: 'flex-start' }} />
              <TextField size="small" label="Name" value={name} onChange={(e) => { setName(e.target.value); setDirty(true); }} />
              <Box sx={{ display: 'flex', gap: 1 }}>
                <TextField select size="small" label="For" value={docType} disabled={!!sel?.current_version_id} onChange={(e) => { setDocType(e.target.value as DocType); setDirty(true); }} fullWidth>
                  <MenuItem value="invoice">Invoices</MenuItem><MenuItem value="credit_note">Credit notes</MenuItem>
                </TextField>
                <TextField select size="small" label="Paper" value={paper} disabled={!!sel?.current_version_id} onChange={(e) => { setPaper(e.target.value as Paper); setDirty(true); }} fullWidth
                  helperText={sel?.current_version_id ? 'Duplicate for another paper' : undefined}>
                  {(Object.keys(PAPER_LABEL) as Paper[]).map((k) => <MenuItem key={k} value={k}>{PAPER_LABEL[k]}</MenuItem>)}
                </TextField>
              </Box>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                <TextField size="small" type="color" label="Colour" value={s.accent} onChange={(e) => change({ accent: e.target.value.toUpperCase() })} sx={{ width: 110 }} InputLabelProps={{ shrink: true }} />
                <TextField select size="small" label="Language" value={s.language} onChange={(e) => change({ language: e.target.value as any })} fullWidth>
                  {Object.entries(LANGUAGE_LABEL).map(([k, v]) => <MenuItem key={k} value={k}>{v}</MenuItem>)}
                </TextField>
              </Box>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <TextField select size="small" label="Text size" value={s.font_scale} onChange={(e) => change({ font_scale: e.target.value as any })} fullWidth>
                  <MenuItem value="small">Small</MenuItem><MenuItem value="normal">Normal</MenuItem><MenuItem value="large">Large</MenuItem>
                </TextField>
                {!roll && (
                  <TextField select size="small" label="Header" value={s.header_style} onChange={(e) => change({ header_style: e.target.value as any })} fullWidth>
                    <MenuItem value="band">Colour band</MenuItem><MenuItem value="plain">Plain</MenuItem>
                  </TextField>
                )}
              </Box>
              <Box sx={{ display: 'flex', gap: 1, alignItems: 'center' }}>
                <Button size="small" variant="outlined" onClick={() => fileRef.current?.click()}>{s.logo ? 'Change logo' : 'Add logo'}</Button>
                {s.logo && <Button size="small" color="error" onClick={() => change({ logo: null })}>Remove</Button>}
                {s.logo && !roll && (
                  <TextField select size="small" label="Logo at" value={s.logo_position} onChange={(e) => change({ logo_position: e.target.value as any })} sx={{ width: 110 }}>
                    <MenuItem value="left">Left</MenuItem><MenuItem value="right">Right</MenuItem>
                  </TextField>
                )}
                <input ref={fileRef} hidden type="file" accept="image/png,image/jpeg,image/webp" onChange={async (e) => {
                  const f = e.target.files?.[0]; e.target.value = '';
                  if (f) try { change({ logo: await logoToDataUrl(f) }); } catch (err: any) { toast.error(err.message); }
                }} />
              </Box>
              <Divider />
              <Typography variant="subtitle2">Show</Typography>
              <Grid container>
                {SHOW_LABEL.map(([k, label]) => (
                  <Grid item xs={6} key={k}>
                    <FormControlLabel control={<Switch size="small" checked={s.show[k]} onChange={(e) => setShow(k, e.target.checked)} />} label={<Typography variant="body2">{label}</Typography>} />
                  </Grid>
                ))}
              </Grid>
              <Typography variant="caption" color="text.secondary">Your name and GSTIN, the bill number and date, the buyer, quantities, rates, GST and totals are always printed.</Typography>
              <Divider />
              <Typography variant="subtitle2">Payment details</Typography>
              <Typography variant="caption" color="text.secondary">Empty fields use Company Settings ({company.bank_name || 'no bank'}{company.upi_id ? `, UPI ${company.upi_id}` : ''}).</Typography>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <TextField size="small" label="Account name" value={s.payment.account_name} onChange={(e) => setPay('account_name', e.target.value)} fullWidth />
                <TextField size="small" label="Bank" value={s.payment.bank_name} onChange={(e) => setPay('bank_name', e.target.value)} fullWidth />
              </Box>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <TextField size="small" label="Account no." value={s.payment.account_number} onChange={(e) => setPay('account_number', e.target.value)} fullWidth />
                <TextField size="small" label="IFSC" value={s.payment.ifsc} onChange={(e) => setPay('ifsc', e.target.value.toUpperCase())} fullWidth />
              </Box>
              <TextField size="small" label="UPI ID" value={s.payment.upi_id} onChange={(e) => setPay('upi_id', e.target.value)} />
              <TextField size="small" label="Terms" multiline minRows={2} value={s.terms_text} onChange={(e) => change({ terms_text: e.target.value })}
                placeholder={company.invoice_terms || 'e.g. Goods once sold will not be taken back.'} />
              <TextField size="small" label="Footer" value={s.footer_text} onChange={(e) => change({ footer_text: e.target.value })} placeholder={company.invoice_footer || 'e.g. Thank you for your business'} />
              <Divider />
              <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', rowGap: 1 }}>
                <Button variant="outlined" disabled={busy || !dirty} onClick={save}>Save draft</Button>
                <Button variant="contained" disabled={busy || (!dirty && !!sel && !sel.has_unpublished)} onClick={publish}>Publish</Button>
                {sel?.current_version_id && !sel.is_default && <Button disabled={busy} onClick={() => act(() => setDefaultDesign(sellerId, sel.id), `New ${roll ? 'thermal' : 'page'} bills will use ${sel.name}`)}>Set as default</Button>}
                {sel && <Button disabled={busy} onClick={() => setDup({ name: `${sel.name} copy`, paper: sel.paper })}>Duplicate</Button>}
                {sel && !sel.is_default && <Button color="error" disabled={busy} onClick={() => confirm(`Archive ${sel.name}? Bills issued with it keep it.`) && act(() => archiveDesign(sellerId, sel.id), 'Archived', '')}>Archive</Button>}
              </Stack>
              {sel && sel.versions.length > 0 && (
                <>
                  <Typography variant="subtitle2" sx={{ mt: 1 }}>Published versions</Typography>
                  {sel.versions.map((v) => (
                    <Box key={v.id} sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Typography variant="body2" sx={{ flex: 1 }}>v{v.version} · {new Date(v.published_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}{v.id === sel.current_version_id ? ' · in use' : ''}</Typography>
                      {v.id !== sel.current_version_id && <Button size="small" disabled={busy} onClick={() => act(() => restoreDesign(sellerId, sel.id, v.id), `v${v.version} is back in the draft; publish to use it`)}>Restore</Button>}
                    </Box>
                  ))}
                </>
              )}
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} md={5}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1, flexWrap: 'wrap' }}>
                <Typography variant="subtitle2" sx={{ flex: 1 }}>Preview on a sample bill</Typography>
                <FormControlLabel control={<Switch size="small" checked={longSample} onChange={(e) => setLongSample(e.target.checked)} />} label={<Typography variant="caption">60 items</Typography>} />
                <Button size="small" variant="outlined" disabled={busy} onClick={previewPdf}>Preview PDF</Button>
              </Box>
              <Box sx={{ border: 1, borderColor: 'divider', borderRadius: 1, overflow: 'hidden', height: 760, bgcolor: '#f3f3f3', display: 'flex', justifyContent: 'center' }}>
                <iframe title="Invoice preview" srcDoc={previewHtml} sandbox=""
                  style={{ border: 0, background: '#fff', width: roll ? (paper === 'thermal58' ? 240 : 320) : 794, height: roll ? 760 : 1123,
                    transform: roll ? undefined : 'scale(0.62)', transformOrigin: 'top center' }} />
              </Box>
              <Alert severity="info" sx={{ mt: 1 }}>The preview is a sample. It never creates a bill.</Alert>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Dialog open={!!dup} onClose={() => setDup(null)} maxWidth="xs" fullWidth>
        <DialogTitle>Duplicate design</DialogTitle>
        <DialogContent sx={{ display: 'flex', flexDirection: 'column', gap: 2, pt: '8px !important' }}>
          <TextField label="Name" value={dup?.name || ''} onChange={(e) => setDup(dup && { ...dup, name: e.target.value })} />
          <TextField select label="Paper" value={dup?.paper || 'a4'} onChange={(e) => setDup(dup && { ...dup, paper: e.target.value as Paper })}>
            {(Object.keys(PAPER_LABEL) as Paper[]).map((k) => <MenuItem key={k} value={k}>{PAPER_LABEL[k]}</MenuItem>)}
          </TextField>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDup(null)}>Cancel</Button>
          <Button variant="contained" onClick={() => { const d = dup!; setDup(null); act(() => duplicateDesign(sellerId, sel!.id, d.name, d.paper), 'Copy made (a draft)'); }}>Duplicate</Button>
        </DialogActions>
      </Dialog>
    </PageShell>
  );
}
