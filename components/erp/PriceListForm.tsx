'use client';
/**
 * Create and edit a price list: who it is for (everyone, named customers, groups),
 * its dates, and its rates (a price per product from a minimum quantity, so one
 * product can have a normal rate and case / bulk slabs).
 *
 * Saving goes through erp_save_price_list, which validates every line before writing
 * anything. Publishing makes the rates fill in on invoices, POS bills, sales orders and
 * quotations for those customers. The DukaaOn retailer app keeps the catalogue price.
 * Margins are shown before GST against the product's current average cost; a rate
 * below cost needs an explicit confirmation.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, Chip, Dialog, DialogActions, DialogContent, DialogTitle,
  Grid, IconButton, LinearProgress, MenuItem, Table, TableBody, TableCell, TableContainer, TableHead, TableRow,
  TextField, Tooltip, Typography,
} from '@mui/material';
import { Add, ContentCopy, Delete, FileDownload, FileUpload, Percent, Visibility } from '@mui/icons-material';
import { toast } from 'react-hot-toast';
import PageShell from '@/components/erp/PageShell';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase';
import { fetchAllRows } from '@/lib/utils/fetch-all';
import { fetchProductsOnline } from '@/lib/repositories/products-repository';
import { fetchCustomersOnline } from '@/lib/repositories/customers-repository';
import {
  deletePriceList, fetchCustomerPrices, getPriceList, listCustomerGroups, savePriceList, setPriceListStatus,
  type PriceListAudience, type PriceListStatus,
} from '@/lib/repositories/price-lists';
import { newRequestId } from '@/lib/services/erp-rpc';
import { invalidateCustomerPrices } from '@/hooks/useCustomerPrices';
import { weightedAverageCosts } from '@/lib/services/inventory-cost';
import { pickPrice, SOURCE_LABEL, type PriceCandidate } from '@/lib/services/price-lists/resolve';
import { effectiveListStatus, LIST_STATUS_COLOR, LIST_STATUS_LABEL } from '@/lib/services/price-lists/status';
import { downloadCsv, parseCsv } from '@/lib/utils/csv';

interface Line { key: string; product_id: string; min_quantity: string; price: string }
interface Product { id: string; name: string; price: number; unit: string; tax_rate: number; tax_inclusive: boolean; barcode?: string | null; is_active?: boolean | null }

let keySeq = 0;
const newKey = () => `l${++keySeq}`;
const money = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const round2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;
/** Price before GST, on the product's own basis (selling prices normally include GST). */
const netOf = (price: number, p?: Product) =>
  p && p.tax_inclusive && p.tax_rate > 0 ? price / (1 + p.tax_rate / 100) : price;

export default function PriceListForm({ id, copyOf }: { id?: string; copyOf?: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const sellerId = user?.id || '';
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<PriceListStatus | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [audience, setAudience] = useState<PriceListAudience>('customers');
  const [validFrom, setValidFrom] = useState('');
  const [validTo, setValidTo] = useState('');
  const [memberCustomers, setMemberCustomers] = useState<string[]>([]);
  const [memberGroups, setMemberGroups] = useState<string[]>([]);
  const [lines, setLines] = useState<Line[]>([]);
  const [dirty, setDirty] = useState(false);
  const [products, setProducts] = useState<Map<string, Product>>(new Map());
  const [costs, setCosts] = useState<Map<string, number>>(new Map());
  const [customers, setCustomers] = useState<any[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [belowCost, setBelowCost] = useState<{ name: string; price: number; cost: number }[] | null>(null);
  const [pendingPublish, setPendingPublish] = useState(false);
  const [pctOpen, setPctOpen] = useState(false);
  const [pct, setPct] = useState('');
  const [importOpen, setImportOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const requestIdRef = useRef<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const touch = () => { setDirty(true); requestIdRef.current = null; };

  // ------------------------------------------------------------------ load
  useEffect(() => {
    if (!sellerId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const supabase = createClient() as any;
        const [prods, stock, custs, grps] = await Promise.all([
          fetchProductsOnline(sellerId),
          fetchAllRows<any>(() => supabase.from('inventory_stock').select('id, product_id, average_cost, quantity')
            .eq('seller_id', sellerId).order('id')),
          fetchCustomersOnline(sellerId),
          listCustomerGroups(sellerId),
        ]);
        if (cancelled) return;
        setProducts(new Map(prods.map((p: any) => [p.id, {
          id: p.id, name: p.name, price: Number(p.price) || 0, unit: p.unit || '', tax_rate: Number(p.tax_rate) || 0,
          tax_inclusive: p.tax_inclusive !== false, barcode: p.barcode, is_active: p.is_active,
        }])));
        setCosts(weightedAverageCosts(stock));
        setCustomers(custs.filter((c: any) => c.status !== 'blocked'));
        setGroups(grps);
        const sourceId = id || copyOf;
        if (sourceId) {
          const l = await getPriceList(sellerId, sourceId);
          if (cancelled) return;
          if (!l) throw new Error('Price list not found');
          setName(copyOf ? `Copy of ${l.name}`.slice(0, 120) : l.name);
          setDescription(l.description || '');
          setAudience(l.audience);
          setValidFrom(l.valid_from || '');
          setValidTo(l.valid_to || '');
          setMemberCustomers(l.members.filter((m) => m.customer_id).map((m) => m.customer_id as string));
          setMemberGroups(l.members.filter((m) => m.customer_tag).map((m) => m.customer_tag as string));
          setLines(l.items.map((i) => ({ key: newKey(), product_id: i.product_id, min_quantity: String(i.min_quantity), price: String(i.price) })));
          setStatus(copyOf ? null : l.status);
          setDirty(!!copyOf);
        }
        setError(null);
      } catch (e: any) {
        setError(e.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [sellerId, id, copyOf]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  // ------------------------------------------------------------------ lines
  const productOptions = useMemo(() => Array.from(products.values()).sort((a, b) => a.name.localeCompare(b.name)), [products]);
  const sortedLines = useMemo(() => {
    const t = search.trim().toLowerCase();
    return lines
      .filter((l) => !t || (products.get(l.product_id)?.name || '').toLowerCase().includes(t))
      .sort((a, b) => (products.get(a.product_id)?.name || '').localeCompare(products.get(b.product_id)?.name || '')
        || Number(a.min_quantity) - Number(b.min_quantity));
  }, [lines, products, search]);

  const lineErrors = useMemo(() => {
    const errs = new Map<string, string>();
    const seen = new Map<string, string>();
    for (const l of lines) {
      const qty = Number(l.min_quantity);
      const price = Number(l.price);
      if (!products.has(l.product_id)) errs.set(l.key, 'Not one of your products');
      else if (l.price.trim() === '' || !Number.isFinite(price) || price < 0) errs.set(l.key, 'Enter a price');
      else if (Math.abs(price * 100 - Math.round(price * 100)) > 1e-6) errs.set(l.key, 'Use rupees and paise');
      else if (!Number.isFinite(qty) || qty <= 0) errs.set(l.key, 'From quantity must be more than 0');
      else {
        const k = `${l.product_id}@${qty}`;
        if (seen.has(k)) errs.set(l.key, 'Same product and quantity twice');
        seen.set(k, l.key);
      }
    }
    return errs;
  }, [lines, products]);

  const update = (key: string, patch: Partial<Line>) => { setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l))); touch(); };
  const remove = (key: string) => { setLines((ls) => ls.filter((l) => l.key !== key)); touch(); };
  const addProducts = (ids: string[]) => {
    setLines((ls) => {
      const have = new Set(ls.filter((l) => Number(l.min_quantity) === 1).map((l) => l.product_id));
      const add = ids.filter((pid) => !have.has(pid)).map((pid) => ({
        key: newKey(), product_id: pid, min_quantity: '1', price: String(products.get(pid)?.price ?? ''),
      }));
      return [...ls, ...add];
    });
    touch();
  };
  const addSlab = (productId: string) => {
    setLines((ls) => {
      const max = Math.max(0, ...ls.filter((l) => l.product_id === productId).map((l) => Number(l.min_quantity) || 0));
      return [...ls, { key: newKey(), product_id: productId, min_quantity: String(max >= 1 ? max * 2 : 12), price: '' }];
    });
    touch();
  };
  const applyPercent = () => {
    const v = Number(pct);
    if (!Number.isFinite(v) || v <= -100 || v >= 100) return toast.error('Enter a percentage between -99 and 99');
    setLines((ls) => ls.map((l) => {
      const base = products.get(l.product_id)?.price;
      return base == null ? l : { ...l, price: String(round2(base * (1 - v / 100))) };
    }));
    touch();
    setPctOpen(false);
    toast.success(v >= 0 ? `Every rate set to ${v}% below the catalogue price` : `Every rate set to ${-v}% above the catalogue price`);
  };

  // ------------------------------------------------------------------ CSV
  const exportCsv = () => {
    const rows = sortedLines.map((l) => {
      const p = products.get(l.product_id);
      return [p?.name || '', p?.barcode || '', l.product_id, l.min_quantity, l.price, p?.price ?? ''];
    });
    const file = `${(name || 'price-list').replace(/[^\w\- ]+/g, '').trim() || 'price-list'}.csv`;
    downloadCsv(file, [['product', 'barcode', 'product_id', 'from_quantity', 'price', 'catalogue_price'], ...rows]);
  };
  const importPreview = useMemo(() => {
    if (!importText.trim()) return null;
    const rows = parseCsv(importText);
    if (rows.length === 0) return null;
    const header = rows[0].map((h) => h.trim().toLowerCase());
    const col = (...names: string[]) => header.findIndex((h) => names.includes(h));
    const hasHeader = col('product', 'name', 'product_id', 'barcode', 'price') >= 0;
    const iId = col('product_id', 'id');
    const iBarcode = col('barcode', 'ean');
    const iName = col('product', 'name', 'product_name');
    const iQty = col('from_quantity', 'min_quantity', 'quantity', 'qty');
    const iPrice = col('price', 'rate');
    const byName = new Map<string, Product[]>();
    const byBarcode = new Map<string, Product>();
    for (const p of Array.from(products.values())) {
      const k = p.name.trim().toLowerCase();
      byName.set(k, [...(byName.get(k) || []), p]);
      if (p.barcode) byBarcode.set(String(p.barcode).trim(), p);
    }
    const body = hasHeader ? rows.slice(1) : rows;
    const out = body.filter((r) => r.some((c) => c.trim() !== '')).map((r, i) => {
      const rowNo = i + (hasHeader ? 2 : 1);
      const get = (idx: number, fallback: number) => {
        const v = (r[idx >= 0 ? idx : fallback] ?? '').trim();
        // Exports prefix a cell that starts like a formula with ' (lib/utils/csv): undo it.
        return /^'[=+\-@]/.test(v) ? v.slice(1) : v;
      };
      let product: Product | undefined;
      let err = '';
      const pid = iId >= 0 ? get(iId, -1) : '';
      const bc = iBarcode >= 0 ? get(iBarcode, -1) : '';
      const nm = get(iName, 0);
      if (pid && products.has(pid)) product = products.get(pid);
      else if (bc && byBarcode.has(bc)) product = byBarcode.get(bc);
      else if (nm) {
        const m = byName.get(nm.toLowerCase()) || [];
        if (m.length === 1) product = m[0];
        else if (m.length > 1) err = `Two products are called "${nm}": use product_id or barcode`;
      }
      if (!product && !err) err = `Unknown product "${pid || bc || nm}"`;
      const qtyRaw = iQty >= 0 ? get(iQty, -1) : '1';
      const priceRaw = get(iPrice, hasHeader ? -1 : 1).replace(/[₹,\s]/g, '');
      const qty = Number(qtyRaw || '1');
      const price = Number(priceRaw);
      if (!err && (priceRaw === '' || !Number.isFinite(price) || price < 0)) err = 'Price is missing or not a number';
      if (!err && (!Number.isFinite(qty) || qty <= 0)) err = 'From quantity must be more than 0';
      return { rowNo, product, qty, price: round2(price), err };
    });
    return out;
  }, [importText, products]);
  const applyImport = (mode: 'merge' | 'replace') => {
    if (!importPreview) return;
    const bad = importPreview.filter((r) => r.err);
    if (bad.length) return toast.error(`Fix ${bad.length} row${bad.length === 1 ? '' : 's'} first. Nothing was imported.`);
    setLines((ls) => {
      const map = new Map<string, Line>();
      if (mode === 'merge') for (const l of ls) map.set(`${l.product_id}@${Number(l.min_quantity)}`, l);
      for (const r of importPreview) {
        const k = `${r.product!.id}@${r.qty}`;
        map.set(k, { key: map.get(k)?.key || newKey(), product_id: r.product!.id, min_quantity: String(r.qty), price: String(r.price) });
      }
      return Array.from(map.values());
    });
    touch();
    setImportOpen(false);
    setImportText('');
    toast.success(`${importPreview.length} rate${importPreview.length === 1 ? '' : 's'} imported. Save to keep them.`);
  };

  // ------------------------------------------------------------------ save / status
  const validate = (): string | null => {
    if (!name.trim()) return 'Give the price list a name';
    if (validFrom && validTo && validTo < validFrom) return 'The end date is before the start date';
    if (lineErrors.size) return `Fix ${lineErrors.size} rate${lineErrors.size === 1 ? '' : 's'} marked in red`;
    return null;
  };
  const belowCostLines = () => lines.flatMap((l) => {
    const p = products.get(l.product_id);
    const cost = costs.get(l.product_id);
    const price = Number(l.price);
    if (!p || cost == null || !Number.isFinite(price)) return [];
    return netOf(price, p) < cost - 0.004 ? [{ name: `${p.name}${Number(l.min_quantity) > 1 ? ` (from ${l.min_quantity})` : ''}`, price, cost }] : [];
  });

  const doSave = async (): Promise<string | null> => {
    if (!requestIdRef.current) requestIdRef.current = newRequestId('save_price_list');
    const res = await savePriceList({
      sellerId,
      priceListId: id ?? null,
      name: name.trim(),
      description: description.trim() || null,
      audience,
      validFrom: validFrom || null,
      validTo: validTo || null,
      items: lines.map((l) => ({ product_id: l.product_id, min_quantity: Number(l.min_quantity), price: round2(Number(l.price)) })),
      members: [
        ...memberCustomers.map((c) => ({ customer_id: c })),
        ...memberGroups.map((g) => ({ tag: g })),
      ],
      requestId: requestIdRef.current,
    });
    requestIdRef.current = null;
    setDirty(false);
    invalidateCustomerPrices();
    return res.price_list_id;
  };

  const run = async (publish: boolean, confirmedBelowCost = false) => {
    const v = validate();
    if (v) return setError(v);
    if (publish || status === 'active') {
      if (lines.length === 0) return setError('Add at least one product');
      if (audience === 'customers' && memberCustomers.length + memberGroups.length === 0) return setError('Choose at least one customer or group');
    }
    const below = belowCostLines();
    if (below.length && !confirmedBelowCost) { setPendingPublish(publish); setBelowCost(below); return; }
    setBusy(true);
    setError(null);
    try {
      const savedId = await doSave();
      if (publish && savedId) await setPriceListStatus(sellerId, savedId, 'active');
      toast.success(publish ? 'Published. The rates apply now.' : status === 'active' ? 'Saved. The new rates apply now.' : 'Saved');
      if (!id && savedId) router.replace(`/erp/sales/price-lists/${savedId}`);
      else if (publish) setStatus('active');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (next: PriceListStatus, message: string) => {
    if (!id) return;
    if (dirty && !confirm('You have unsaved changes. Continue without saving them?')) return;
    setBusy(true);
    try {
      await setPriceListStatus(sellerId, id, next);
      invalidateCustomerPrices();
      setStatus(next);
      toast.success(message);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  const handleDelete = async () => {
    if (!id || !confirm(`Delete "${name}"? This cannot be undone. Bills already issued keep their prices.`)) return;
    setBusy(true);
    try {
      await deletePriceList(sellerId, id);
      setDirty(false);
      toast.success('Price list deleted');
      router.push('/erp/sales/price-lists');
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  };

  const effective = status ? effectiveListStatus({ status, valid_from: validFrom || null, valid_to: validTo || null }) : null;
  const editable = status !== 'archived';
  const customerById = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);

  if (loading) return <PageShell title="Price list" backPath="/erp/sales/price-lists"><LinearProgress /></PageShell>;

  return (
    <PageShell
      title={id ? name || 'Price list' : 'New price list'}
      subtitle={effective ? undefined : 'Rates for a shop, a group of shops or everyone. Nothing applies until you publish.'}
      backPath="/erp/sales/price-lists"
      actions={
        <>
          {effective && <Chip label={LIST_STATUS_LABEL[effective]} color={LIST_STATUS_COLOR[effective]} />}
          {lines.length > 0 && <Button startIcon={<Visibility />} onClick={() => setPreviewOpen(true)}>Preview as customer</Button>}
          {id && <Button startIcon={<ContentCopy />} onClick={() => router.push(`/erp/sales/price-lists/new?copy=${id}`)}>Make a copy</Button>}
          {editable && (
            <Button variant={status === 'active' ? 'contained' : 'outlined'} disabled={busy || (!dirty && !!id)} onClick={() => run(false)}>
              {status === 'active' ? 'Save changes' : 'Save draft'}
            </Button>
          )}
          {(status === null || status === 'draft') && (
            <Button variant="contained" disabled={busy} onClick={() => run(true)}>Publish</Button>
          )}
          {status === 'active' && <Button disabled={busy} onClick={() => changeStatus('draft', 'Unpublished. The rates no longer apply.')}>Unpublish</Button>}
          {status === 'active' && <Button color="warning" disabled={busy} onClick={() => changeStatus('archived', 'Archived. The rates no longer apply.')}>Archive</Button>}
          {status === 'archived' && <Button disabled={busy} onClick={() => changeStatus('draft', 'Restored as a draft')}>Restore</Button>}
          {(status === 'draft' || status === 'archived') && <Button color="error" disabled={busy} onClick={handleDelete}>Delete</Button>}
        </>
      }
    >
      {busy && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
      {status === 'active' && <Alert severity="info" sx={{ mb: 2 }}>This list is published: saved changes apply to new bills, sales orders and quotations straight away. Bills already issued keep their prices.</Alert>}
      {status === 'archived' && <Alert severity="warning" sx={{ mb: 2 }}>Archived lists do not apply. Restore it to edit, or make a copy.</Alert>}

      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} md={5}>
              <TextField fullWidth required label="Name" value={name} disabled={!editable} inputProps={{ maxLength: 120 }}
                onChange={(e) => { setName(e.target.value); touch(); }} helperText="Only you see the name, e.g. “Ranni area rates”" />
            </Grid>
            <Grid item xs={12} md={7}>
              <TextField fullWidth label="Note (optional)" value={description} disabled={!editable}
                onChange={(e) => { setDescription(e.target.value); touch(); }} />
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField select fullWidth label="For" value={audience} disabled={!editable}
                onChange={(e) => { setAudience(e.target.value as PriceListAudience); touch(); }}
                helperText={audience === 'everyone' ? 'Every bill, including walk-in sales' : 'Only the customers and groups you choose'}>
                <MenuItem value="customers">Selected customers and groups</MenuItem>
                <MenuItem value="everyone">Everyone</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={6} md={4}>
              <TextField fullWidth type="date" label="From (optional)" InputLabelProps={{ shrink: true }} value={validFrom} disabled={!editable}
                onChange={(e) => { setValidFrom(e.target.value); touch(); }} />
            </Grid>
            <Grid item xs={6} md={4}>
              <TextField fullWidth type="date" label="Until (optional)" InputLabelProps={{ shrink: true }} value={validTo} disabled={!editable}
                onChange={(e) => { setValidTo(e.target.value); touch(); }} error={!!validFrom && !!validTo && validTo < validFrom}
                helperText="Last day the rates apply" />
            </Grid>
            {audience === 'customers' && (
              <>
                <Grid item xs={12} md={7}>
                  <Autocomplete multiple options={customers.map((c) => c.id)} value={memberCustomers} disabled={!editable}
                    getOptionLabel={(cid) => {
                      const c = customerById.get(cid);
                      return c ? `${c.business_name}${c.phone_number ? ` · ${c.phone_number}` : ''}` : 'Unknown customer';
                    }}
                    filterOptions={(opts, s) => {
                      const t = s.inputValue.trim().toLowerCase();
                      return opts.filter((cid) => {
                        const c = customerById.get(cid);
                        return !t || `${c?.business_name || ''} ${c?.phone_number || ''}`.toLowerCase().includes(t);
                      }).slice(0, 50);
                    }}
                    onChange={(_, v) => { setMemberCustomers(v); touch(); }}
                    renderInput={(p) => <TextField {...p} label="Customers" placeholder="Search name or phone"
                      helperText="Their bills, sales orders and quotations use these rates." />} />
                </Grid>
                <Grid item xs={12} md={5}>
                  <Autocomplete multiple freeSolo options={groups} value={memberGroups} disabled={!editable}
                    onChange={(_, v) => { setMemberGroups(Array.from(new Set(v.map((g) => String(g).trim()).filter(Boolean)))); touch(); }}
                    renderInput={(p) => <TextField {...p} label="Groups" placeholder="e.g. East area"
                      helperText="Every customer in the group gets these rates. Set groups on the Customers page." />} />
                </Grid>
              </>
            )}
          </Grid>
        </CardContent>
      </Card>

      <Card>
        <CardContent>
          <Box sx={{ display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6" sx={{ mr: 'auto' }}>Rates ({lines.length})</Typography>
            <TextField size="small" placeholder="Find a product" value={search} onChange={(e) => setSearch(e.target.value)} sx={{ minWidth: 200 }} />
            {editable && (
              <>
                <Autocomplete size="small" options={productOptions} value={null} sx={{ minWidth: 260 }}
                  getOptionLabel={(p) => p.name}
                  filterOptions={(opts, s) => {
                    const t = s.inputValue.trim().toLowerCase();
                    return opts.filter((p) => !t || p.name.toLowerCase().includes(t) || String(p.barcode || '').includes(t)).slice(0, 50);
                  }}
                  renderOption={(props, p) => <li {...props} key={p.id}>{p.name} <Typography component="span" variant="caption" color="text.secondary" sx={{ ml: 1 }}>{money(p.price)}</Typography></li>}
                  onChange={(_, p) => p && addProducts([p.id])}
                  renderInput={(p) => <TextField {...p} placeholder="Add a product" />} />
                <Button size="small" startIcon={<Add />} onClick={() => addProducts(productOptions.filter((p) => p.is_active !== false).map((p) => p.id))}>All products</Button>
                <Button size="small" startIcon={<Percent />} disabled={!lines.length} onClick={() => setPctOpen(true)}>% of catalogue</Button>
                <Button size="small" startIcon={<FileUpload />} onClick={() => setImportOpen(true)}>Import CSV</Button>
              </>
            )}
            <Button size="small" startIcon={<FileDownload />} disabled={!lines.length} onClick={exportCsv}>Export CSV</Button>
          </Box>
          {lines.length === 0 ? (
            <Alert severity="info">Add products and set the rate for this list. Add a slab to give a lower rate from a quantity (for example a case of 12).</Alert>
          ) : (
            <TableContainer sx={{ maxHeight: 640 }}>
              <Table size="small" stickyHeader>
                <TableHead>
                  <TableRow>
                    <TableCell>Product</TableCell>
                    <TableCell align="right">Catalogue</TableCell>
                    <TableCell align="right" sx={{ width: 130 }}>From qty</TableCell>
                    <TableCell align="right" sx={{ width: 150 }}>Price</TableCell>
                    <TableCell align="right">vs catalogue</TableCell>
                    <TableCell align="right">Margin</TableCell>
                    <TableCell />
                  </TableRow>
                </TableHead>
                <TableBody>
                  {sortedLines.map((l) => {
                    const p = products.get(l.product_id);
                    const price = Number(l.price);
                    const cost = costs.get(l.product_id);
                    const net = Number.isFinite(price) ? netOf(price, p) : NaN;
                    const margin = cost != null && net > 0 ? ((net - cost) / net) * 100 : null;
                    const diff = p && Number.isFinite(price) && l.price !== '' ? price - p.price : null;
                    const err = lineErrors.get(l.key);
                    return (
                      <TableRow key={l.key} sx={err ? { bgcolor: 'rgba(211,47,47,0.06)' } : undefined}>
                        <TableCell>
                          <Typography variant="body2" fontWeight={500}>{p?.name || 'Unknown product'}</Typography>
                          <Typography variant="caption" color={err ? 'error' : 'text.secondary'}>
                            {err || `${p?.unit || 'unit'} · GST ${p?.tax_rate ?? 0}% ${p?.tax_inclusive ? 'included' : 'extra'}`}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">{p ? money(p.price) : '—'}</TableCell>
                        <TableCell align="right">
                          <TextField size="small" type="number" value={l.min_quantity} disabled={!editable}
                            inputProps={{ min: 0.001, step: 'any', style: { textAlign: 'right' } }}
                            onChange={(e) => update(l.key, { min_quantity: e.target.value })} />
                        </TableCell>
                        <TableCell align="right">
                          <TextField size="small" type="number" value={l.price} disabled={!editable}
                            inputProps={{ min: 0, step: '0.01', style: { textAlign: 'right' } }}
                            onChange={(e) => update(l.key, { price: e.target.value })} />
                        </TableCell>
                        <TableCell align="right">
                          {diff == null ? '—' : (
                            <Typography variant="body2" color={diff < 0 ? 'success.main' : diff > 0 ? 'warning.main' : 'text.secondary'}>
                              {diff === 0 ? 'same' : `${diff < 0 ? '−' : '+'}${money(Math.abs(diff))}`}
                            </Typography>
                          )}
                        </TableCell>
                        <TableCell align="right">
                          {margin == null ? (
                            <Tooltip title="No cost recorded for this product yet"><Typography variant="caption" color="text.secondary">no cost</Typography></Tooltip>
                          ) : margin < 0 ? (
                            <Tooltip title={`Cost ${money(cost!)} before GST`}><Chip size="small" color="error" label={`Below cost ${margin.toFixed(1)}%`} /></Tooltip>
                          ) : (
                            <Tooltip title={`Cost ${money(cost!)} before GST`}><Typography variant="body2">{margin.toFixed(1)}%</Typography></Tooltip>
                          )}
                        </TableCell>
                        <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                          {editable && (
                            <>
                              <Tooltip title="Add a quantity slab"><IconButton size="small" onClick={() => addSlab(l.product_id)}><Add fontSize="small" /></IconButton></Tooltip>
                              <Tooltip title="Remove"><IconButton size="small" onClick={() => remove(l.key)}><Delete fontSize="small" /></IconButton></Tooltip>
                            </>
                          )}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </TableContainer>
          )}
          <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
            Prices are on the same basis as the product (GST included unless the product says otherwise). Margin is before GST against the current average cost.
            A shop&apos;s own list beats its group&apos;s list, which beats a list for everyone, which beats the catalogue price.
          </Typography>
        </CardContent>
      </Card>

      {/* Below-cost confirmation */}
      <Dialog open={!!belowCost} onClose={() => setBelowCost(null)} maxWidth="sm" fullWidth>
        <DialogTitle>Some rates are below cost</DialogTitle>
        <DialogContent>
          <Typography sx={{ mb: 1 }}>You would lose money on every unit sold at these rates:</Typography>
          {(belowCost || []).slice(0, 20).map((b, i) => (
            <Typography key={i} variant="body2">• {b.name}: {money(b.price)} (cost {money(b.cost)} before GST)</Typography>
          ))}
          {(belowCost || []).length > 20 && <Typography variant="body2">…and {(belowCost || []).length - 20} more</Typography>}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setBelowCost(null)}>Go back</Button>
          <Button color="error" variant="contained" onClick={() => { setBelowCost(null); run(pendingPublish, true); }}>
            {pendingPublish ? 'Publish anyway' : 'Save anyway'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* % of catalogue */}
      <Dialog open={pctOpen} onClose={() => setPctOpen(false)}>
        <DialogTitle>Set every rate from the catalogue price</DialogTitle>
        <DialogContent>
          <TextField fullWidth type="number" label="Percent below catalogue" value={pct} onChange={(e) => setPct(e.target.value)}
            helperText="5 means 5% off. Use a negative number for a rate above the catalogue price." sx={{ mt: 1 }} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPctOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={applyPercent}>Apply to all {lines.length} rates</Button>
        </DialogActions>
      </Dialog>

      {/* CSV import */}
      <Dialog open={importOpen} onClose={() => setImportOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>Import rates from a CSV file</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 1 }}>
            Columns: <b>product</b> (name), or <b>barcode</b>, or <b>product_id</b>; <b>price</b>; optional <b>from_quantity</b> (default 1).
            Export this list to get a file in the right shape. Nothing changes until every row is valid.
          </Typography>
          <Box sx={{ display: 'flex', gap: 1, mb: 1 }}>
            <Button size="small" variant="outlined" onClick={() => fileRef.current?.click()}>Choose file</Button>
            <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setImportText(await f.text());
              e.target.value = '';
            }} />
          </Box>
          <TextField fullWidth multiline minRows={4} maxRows={10} placeholder={'product,from_quantity,price\nTea 250g,1,110\nTea 250g,12,105'}
            value={importText} onChange={(e) => setImportText(e.target.value)} />
          {importPreview && (
            <Box sx={{ mt: 2 }}>
              {importPreview.some((r) => r.err) ? (
                <Alert severity="error" sx={{ mb: 1 }}>{importPreview.filter((r) => r.err).length} row(s) need fixing. Nothing will be imported until they do.</Alert>
              ) : (
                <Alert severity="success" sx={{ mb: 1 }}>{importPreview.length} rate(s) ready.</Alert>
              )}
              <TableContainer sx={{ maxHeight: 260 }}>
                <Table size="small" stickyHeader>
                  <TableHead><TableRow><TableCell>Row</TableCell><TableCell>Product</TableCell><TableCell align="right">From qty</TableCell><TableCell align="right">Price</TableCell><TableCell>Problem</TableCell></TableRow></TableHead>
                  <TableBody>
                    {importPreview.slice(0, 300).map((r) => (
                      <TableRow key={r.rowNo}>
                        <TableCell>{r.rowNo}</TableCell>
                        <TableCell>{r.product?.name || '—'}</TableCell>
                        <TableCell align="right">{Number.isFinite(r.qty) ? r.qty : '—'}</TableCell>
                        <TableCell align="right">{Number.isFinite(r.price) ? money(r.price) : '—'}</TableCell>
                        <TableCell><Typography variant="caption" color="error">{r.err}</Typography></TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setImportOpen(false)}>Cancel</Button>
          <Button disabled={!importPreview || importPreview.some((r) => r.err)} onClick={() => applyImport('merge')}>Add / update rates</Button>
          <Button variant="contained" disabled={!importPreview || importPreview.some((r) => r.err)} onClick={() => applyImport('replace')}>Replace all rates</Button>
        </DialogActions>
      </Dialog>

      {previewOpen && (
        <PreviewDialog
          sellerId={sellerId} listId={id ?? null} customers={customers} products={products} lines={lines}
          audience={audience} memberCustomers={memberCustomers} memberGroups={memberGroups}
          onClose={() => setPreviewOpen(false)} />
      )}
    </PageShell>
  );
}

/** What one customer would pay, with this list as edited (as if published) plus the seller's other published lists. */
function PreviewDialog(props: {
  sellerId: string; listId: string | null; customers: any[]; products: Map<string, Product>; lines: Line[];
  audience: PriceListAudience; memberCustomers: string[]; memberGroups: string[]; onClose: () => void;
}) {
  const { sellerId, listId, customers, products, lines, audience, memberCustomers, memberGroups, onClose } = props;
  const [customerId, setCustomerId] = useState<string | null>(memberCustomers[0] ?? null);
  const [qty, setQty] = useState('1');
  const [others, setOthers] = useState<PriceCandidate[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const productIds = useMemo(() => Array.from(new Set(lines.map((l) => l.product_id))), [lines]);

  useEffect(() => {
    let cancelled = false;
    setOthers(null);
    fetchCustomerPrices(sellerId, customerId, productIds)
      .then((rows) => { if (!cancelled) setOthers(rows.filter((r) => r.price_list_id !== listId)); })
      .catch((e) => { if (!cancelled) setErr(e.message); });
    return () => { cancelled = true; };
  }, [sellerId, customerId, listId, productIds]);

  const customer = customers.find((c) => c.id === customerId);
  const tags = new Set<string>((customer?.tags || []).map((t: string) => t.trim().toLowerCase()));
  const rank = audience === 'everyone' ? 3
    : customerId && memberCustomers.includes(customerId) ? 1
    : memberGroups.some((g) => tags.has(g.trim().toLowerCase())) ? 2 : null;
  const mine: PriceCandidate[] = rank == null ? [] : lines.map((l) => ({
    product_id: l.product_id, rank, min_quantity: Number(l.min_quantity), price: Number(l.price),
    price_list_id: listId ?? 'this', list_name: 'This list',
  }));
  const q = Number(qty) > 0 ? Number(qty) : 1;

  return (
    <Dialog open onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Preview as customer</DialogTitle>
      <DialogContent>
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', mt: 1, mb: 2 }}>
          <Autocomplete sx={{ minWidth: 320 }} options={[null, ...customers.map((c) => c.id)]} value={customerId}
            getOptionLabel={(cid) => (cid ? customers.find((c) => c.id === cid)?.business_name || 'Customer' : 'A shop that is not my customer')}
            onChange={(_, v) => setCustomerId(v ?? null)}
            renderInput={(p) => <TextField {...p} label="Customer" />} />
          <TextField label="Quantity" type="number" value={qty} onChange={(e) => setQty(e.target.value)} sx={{ width: 140 }} />
        </Box>
        {rank == null && <Alert severity="info" sx={{ mb: 1 }}>This list is not for this customer; they see their other rates.</Alert>}
        {err && <Alert severity="error">{err}</Alert>}
        {!others && !err && <LinearProgress />}
        {others && (
          <TableContainer sx={{ maxHeight: 420 }}>
            <Table size="small" stickyHeader>
              <TableHead><TableRow><TableCell>Product</TableCell><TableCell align="right">Catalogue</TableCell><TableCell align="right">They pay</TableCell><TableCell>Why</TableCell></TableRow></TableHead>
              <TableBody>
                {productIds.map((pid) => {
                  const p = products.get(pid);
                  const r = pickPrice([...others, ...mine], pid, q, p?.price ?? 0);
                  return (
                    <TableRow key={pid}>
                      <TableCell>{p?.name}</TableCell>
                      <TableCell align="right">{money(p?.price ?? 0)}</TableCell>
                      <TableCell align="right"><b>{money(r.price)}</b></TableCell>
                      <TableCell>
                        <Typography variant="caption">
                          {r.source === 'catalogue' ? SOURCE_LABEL.catalogue : `${r.listName === 'This list' ? 'This list' : `“${r.listName}”`} · ${SOURCE_LABEL[r.source].toLowerCase()}${r.minQuantity && r.minQuantity > 1 ? ` from ${r.minQuantity}` : ''}`}
                          {r.nextSlab ? ` · ${money(r.nextSlab.price)} from ${r.nextSlab.minQuantity}` : ''}
                        </Typography>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
        )}
        <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 1 }}>
          Shows this list as if it were published, together with your other published lists that are in force today.
        </Typography>
      </DialogContent>
      <DialogActions><Button onClick={onClose}>Close</Button></DialogActions>
    </Dialog>
  );
}
