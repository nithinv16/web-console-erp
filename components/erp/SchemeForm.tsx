'use client';
/**
 * Create and edit a trade offer: free goods ("buy 10 get 1") or a discount, who it is
 * for, its dates, a limit on bills, and the supplier's share. Saved through
 * erp_save_scheme (validated before anything is written); a running offer is paused to
 * be changed so bills never see a half-edited offer.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  Alert, Autocomplete, Box, Button, Card, CardContent, Chip, Grid, InputAdornment, LinearProgress, MenuItem,
  TextField, Typography,
} from '@mui/material';
import { ContentCopy } from '@mui/icons-material';
import { toast } from 'react-hot-toast';
import PageShell from '@/components/erp/PageShell';
import { useAuth } from '@/contexts/AuthContext';
import { createClient } from '@/lib/supabase';
import { fetchAllRows } from '@/lib/utils/fetch-all';
import { fetchProductsOnline } from '@/lib/repositories/products-repository';
import { fetchCustomersOnline } from '@/lib/repositories/customers-repository';
import { listCustomerGroups } from '@/lib/repositories/price-lists';
import {
  deleteScheme, fetchSchemeUsage, getScheme, saveScheme, setSchemeStatus,
  type SchemeKind, type SchemeStatus, type SchemeUsage,
} from '@/lib/repositories/schemes';
import { newRequestId } from '@/lib/services/erp-rpc';
import { invalidateCustomerSchemes } from '@/hooks/useCustomerSchemes';
import { schemeStatusOf, schemeSummary, SCHEME_STATUS_COLOR, SCHEME_STATUS_LABEL } from '@/lib/services/schemes/describe';

const money = (n: number) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const numOrNull = (v: string) => (v.trim() === '' ? null : Number(v));

export default function SchemeForm({ id, copyOf }: { id?: string; copyOf?: string }) {
  const router = useRouter();
  const { user } = useAuth();
  const sellerId = user?.id || '';
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<SchemeStatus | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [kind, setKind] = useState<SchemeKind>('free_goods');
  const [audience, setAudience] = useState<'everyone' | 'customers'>('everyone');
  const [validFrom, setValidFrom] = useState('');
  const [validTo, setValidTo] = useState('');
  const [buy, setBuy] = useState('10');
  const [free, setFree] = useState('1');
  const [rewardProduct, setRewardProduct] = useState<string | null>(null);
  const [minAmount, setMinAmount] = useState('');
  const [percent, setPercent] = useState('');
  const [cap, setCap] = useState('');
  const [sponsor, setSponsor] = useState<string | null>(null);
  const [sponsorValue, setSponsorValue] = useState('');
  const [productIds, setProductIds] = useState<string[]>([]);
  const [memberCustomers, setMemberCustomers] = useState<string[]>([]);
  const [memberGroups, setMemberGroups] = useState<string[]>([]);
  const [products, setProducts] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [groups, setGroups] = useState<string[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [usage, setUsage] = useState<SchemeUsage | null>(null);
  const [dirty, setDirty] = useState(false);
  const requestIdRef = useRef<string | null>(null);
  const touch = () => { setDirty(true); requestIdRef.current = null; };

  useEffect(() => {
    if (!sellerId) return;
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const supabase = createClient() as any;
        const [prods, custs, grps, sups] = await Promise.all([
          fetchProductsOnline(sellerId),
          fetchCustomersOnline(sellerId),
          listCustomerGroups(sellerId),
          fetchAllRows<any>(() => supabase.from('suppliers').select('id, name').eq('seller_id', sellerId).order('name').order('id')),
        ]);
        if (cancelled) return;
        setProducts(prods.sort((a: any, b: any) => String(a.name).localeCompare(String(b.name))));
        setCustomers(custs.filter((c: any) => c.status !== 'blocked'));
        setGroups(grps);
        setSuppliers(sups);
        const sourceId = id || copyOf;
        if (sourceId) {
          const s = await getScheme(sellerId, sourceId);
          if (cancelled) return;
          if (!s) throw new Error('Offer not found');
          setName(copyOf ? `Copy of ${s.name}`.slice(0, 120) : s.name);
          setDescription(s.description || '');
          setKind(s.kind);
          setAudience(s.audience);
          setValidFrom(s.valid_from || '');
          setValidTo(s.valid_to || '');
          setBuy(s.buy_quantity != null ? String(Number(s.buy_quantity)) : '');
          setFree(s.free_quantity != null ? String(Number(s.free_quantity)) : '');
          setRewardProduct(s.reward_product_id);
          setMinAmount(s.min_amount != null ? String(Number(s.min_amount)) : '');
          setPercent(s.discount_percent != null ? String(Number(s.discount_percent)) : '');
          setCap(s.max_redemptions != null ? String(s.max_redemptions) : '');
          setSponsor(s.sponsor_supplier_id);
          setSponsorValue(s.sponsor_value != null ? String(Number(s.sponsor_value)) : '');
          setProductIds((s.products || []).map((p) => p.product_id));
          setMemberCustomers((s.members || []).filter((m) => m.customer_id).map((m) => m.customer_id as string));
          setMemberGroups((s.members || []).filter((m) => m.customer_tag).map((m) => m.customer_tag as string));
          setStatus(copyOf ? null : s.status);
          setDirty(!!copyOf);
          if (id) setUsage((await fetchSchemeUsage(sellerId)).get(id) ?? null);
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

  const productById = useMemo(() => new Map(products.map((p) => [p.id, p])), [products]);
  const customerById = useMemo(() => new Map(customers.map((c) => [c.id, c])), [customers]);
  const editable = status === null || status === 'draft' || status === 'paused';
  const effective = status ? schemeStatusOf({ status, valid_from: validFrom || null, valid_to: validTo || null }) : null;

  const summary = schemeSummary(
    { kind, buy_quantity: numOrNull(buy), free_quantity: numOrNull(free), reward_product_id: rewardProduct, min_amount: numOrNull(minAmount), discount_percent: numOrNull(percent) },
    rewardProduct ? productById.get(rewardProduct)?.name : null);

  const validate = (): string | null => {
    if (!name.trim()) return 'Give the offer a name';
    if (validFrom && validTo && validTo < validFrom) return 'The end date is before the start date';
    if (kind === 'free_goods') {
      if (!(Number(buy) > 0) || !(Number(free) > 0)) return 'Enter how many to buy and how many are free';
      if (productIds.length === 0) return 'Choose the products the customer buys';
    } else {
      const p = Number(percent);
      if (!(p > 0 && p < 100)) return 'The discount must be more than 0% and less than 100%';
      if (minAmount && !(Number(minAmount) > 0)) return 'The minimum bill value must be more than 0';
      if (buy && kind === 'discount' && !(Number(buy) > 0)) return 'The minimum quantity must be more than 0';
    }
    if (cap && !(Number(cap) >= 1 && Number.isInteger(Number(cap)))) return 'The limit must be a whole number of bills';
    if (sponsorValue && Number(sponsorValue) > 0 && !sponsor) return 'Choose the supplier who pays the share';
    if (kind === 'discount' && Number(sponsorValue) > 100) return 'The supplier share of a discount is a percent (0 to 100)';
    return null;
  };

  const doSave = async (): Promise<string> => {
    if (!requestIdRef.current) requestIdRef.current = newRequestId('save_scheme');
    const res = await saveScheme({
      sellerId,
      schemeId: id ?? null,
      fields: {
        name: name.trim(), description: description.trim() || null, kind, audience,
        valid_from: validFrom || null, valid_to: validTo || null,
        buy_quantity: buy.trim() ? Number(buy) : null,
        free_quantity: kind === 'free_goods' ? Number(free) : null,
        reward_product_id: kind === 'free_goods' ? rewardProduct : null,
        min_amount: kind === 'discount' && minAmount.trim() ? Number(minAmount) : null,
        discount_percent: kind === 'discount' ? Number(percent) : null,
        max_redemptions: cap.trim() ? Number(cap) : null,
        sponsor_supplier_id: sponsor,
        sponsor_value: sponsorValue.trim() ? Number(sponsorValue) : null,
      },
      productIds,
      members: [...memberCustomers.map((c) => ({ customer_id: c })), ...memberGroups.map((g) => ({ tag: g }))],
      requestId: requestIdRef.current,
    });
    requestIdRef.current = null;
    setDirty(false);
    invalidateCustomerSchemes();
    return res.scheme_id;
  };

  const run = async (publish: boolean) => {
    const v = validate();
    if (v) return setError(v);
    if (publish && audience === 'customers' && memberCustomers.length + memberGroups.length === 0) {
      return setError('Choose at least one customer or group');
    }
    setBusy(true);
    setError(null);
    try {
      const savedId = await doSave();
      if (publish) await setSchemeStatus(sellerId, savedId, 'active');
      invalidateCustomerSchemes();
      toast.success(publish ? (status === 'paused' ? 'Saved and resumed' : 'Published. The offer applies on new bills now.') : 'Saved');
      if (!id) router.replace(`/erp/sales/schemes/${savedId}`);
      else if (publish) setStatus('active');
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const changeStatus = async (next: SchemeStatus, message: string) => {
    if (!id) return;
    if (dirty && !confirm('You have unsaved changes. Continue without saving them?')) return;
    setBusy(true);
    try {
      await setSchemeStatus(sellerId, id, next);
      invalidateCustomerSchemes();
      setStatus(next);
      setDirty(false);
      toast.success(message);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (!id || !confirm(`Delete "${name}"? This cannot be undone.`)) return;
    setBusy(true);
    try {
      await deleteScheme(sellerId, id);
      invalidateCustomerSchemes();
      setDirty(false);
      toast.success('Offer deleted');
      router.push('/erp/sales/schemes');
    } catch (e: any) {
      setError(e.message);
      setBusy(false);
    }
  };

  if (loading) return <PageShell title="Offer" backPath="/erp/sales/schemes"><LinearProgress /></PageShell>;

  return (
    <PageShell
      title={id ? name || 'Offer' : 'New offer'}
      subtitle={summary}
      backPath="/erp/sales/schemes"
      actions={
        <>
          {effective && <Chip label={SCHEME_STATUS_LABEL[effective]} color={SCHEME_STATUS_COLOR[effective]} />}
          {id && <Button startIcon={<ContentCopy />} onClick={() => router.push(`/erp/sales/schemes/new?copy=${id}`)}>Make a copy</Button>}
          {editable && <Button variant="outlined" disabled={busy || (!dirty && !!id)} onClick={() => run(false)}>Save</Button>}
          {(status === null || status === 'draft') && <Button variant="contained" disabled={busy} onClick={() => run(true)}>Publish</Button>}
          {status === 'paused' && <Button variant="contained" disabled={busy} onClick={() => run(true)}>{dirty ? 'Save and resume' : 'Resume'}</Button>}
          {status === 'active' && <Button disabled={busy} onClick={() => changeStatus('paused', 'Paused. New bills will not get this offer.')}>Pause to edit</Button>}
          {(status === 'active' || status === 'paused' || status === 'draft') && (
            <Button color="warning" disabled={busy} onClick={() => changeStatus('archived', 'Archived')}>Archive</Button>
          )}
          {status === 'archived' && <Button disabled={busy} onClick={() => changeStatus('draft', 'Restored as a draft')}>Restore</Button>}
          {(status === 'draft' || status === 'archived' || status === 'paused') && (
            <Button color="error" disabled={busy || (usage?.bills ?? 0) > 0} onClick={handleDelete}>Delete</Button>
          )}
        </>
      }
    >
      {busy && <LinearProgress sx={{ mb: 2 }} />}
      {error && <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>{error}</Alert>}
      {status === 'active' && <Alert severity="info" sx={{ mb: 2 }}>This offer is running. Pause it to make changes; bills already made keep their offer.</Alert>}
      {status === 'archived' && <Alert severity="warning" sx={{ mb: 2 }}>Archived offers do not apply. Restore it to edit, or make a copy.</Alert>}

      {usage && usage.bills > 0 && (
        <Grid container spacing={2} sx={{ mb: 2 }}>
          {[
            ['Bills', `${usage.bills}${cap ? ` of ${cap}` : ''}`],
            ['Paid units / value', `${usage.paid_units.toLocaleString('en-IN')} · ${money(usage.paid_value)}`],
            [kind === 'free_goods' ? 'Free units (cost)' : 'Discount given', kind === 'free_goods' ? `${usage.free_units.toLocaleString('en-IN')} (${money(usage.free_goods_cost)})` : money(usage.discount_given)],
            ['Supplier owes', usage.supplier_share ? money(usage.supplier_share) : '—'],
          ].map(([k, v]) => (
            <Grid item xs={6} md={3} key={k}>
              <Card><CardContent><Typography color="text.secondary">{k}</Typography><Typography variant="h6">{v}</Typography></CardContent></Card>
            </Grid>
          ))}
          <Grid item xs={12}>
            <Typography variant="caption" color="text.secondary">Net of credit notes. Free goods are valued at the cost recorded when they left stock.</Typography>
          </Grid>
        </Grid>
      )}

      <Card sx={{ mb: 2 }}>
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} md={5}>
              <TextField fullWidth required label="Name" value={name} disabled={!editable} inputProps={{ maxLength: 120 }}
                onChange={(e) => { setName(e.target.value); touch(); }} helperText="Shown on the bill next to free items, e.g. “Tea 10+1”" />
            </Grid>
            <Grid item xs={12} md={7}>
              <TextField fullWidth label="Note (optional)" value={description} disabled={!editable}
                onChange={(e) => { setDescription(e.target.value); touch(); }} />
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField select fullWidth label="Kind of offer" value={kind} disabled={!editable}
                onChange={(e) => {
                  const next = e.target.value as SchemeKind;
                  // "Buy" means paid units for free goods but an optional minimum for discounts.
                  if (next === 'discount' && kind === 'free_goods') setBuy('');
                  if (next === 'free_goods' && kind === 'discount' && !buy) setBuy('10');
                  setKind(next); touch();
                }}>
                <MenuItem value="free_goods">Free goods (buy X, get Y free)</MenuItem>
                <MenuItem value="discount">Discount (% off)</MenuItem>
              </TextField>
            </Grid>
            {kind === 'free_goods' ? (
              <>
                <Grid item xs={6} md={2}>
                  <TextField fullWidth type="number" label="Buy" value={buy} disabled={!editable} inputProps={{ min: 0.001, step: 'any' }}
                    onChange={(e) => { setBuy(e.target.value); touch(); }} />
                </Grid>
                <Grid item xs={6} md={2}>
                  <TextField fullWidth type="number" label="Get free" value={free} disabled={!editable} inputProps={{ min: 0.001, step: 'any' }}
                    onChange={(e) => { setFree(e.target.value); touch(); }} />
                </Grid>
                <Grid item xs={12} md={4}>
                  <Autocomplete options={products.map((p) => p.id)} value={rewardProduct} disabled={!editable}
                    getOptionLabel={(pid) => productById.get(pid)?.name || ''}
                    onChange={(_, v) => { setRewardProduct(v); touch(); }}
                    renderInput={(p) => <TextField {...p} label="Free item" placeholder="Same product" helperText="Leave empty to give the same product free" />} />
                </Grid>
              </>
            ) : (
              <>
                <Grid item xs={4} md={2}>
                  <TextField fullWidth type="number" label="Discount" value={percent} disabled={!editable}
                    InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                    onChange={(e) => { setPercent(e.target.value); touch(); }} />
                </Grid>
                <Grid item xs={8} md={3}>
                  <TextField fullWidth type="number" label="From bill value (optional)" value={minAmount} disabled={!editable}
                    InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
                    helperText="Value of the offer's items, GST included" onChange={(e) => { setMinAmount(e.target.value); touch(); }} />
                </Grid>
                <Grid item xs={12} md={3}>
                  <TextField fullWidth type="number" label="From quantity (optional)" value={buy} disabled={!editable}
                    onChange={(e) => { setBuy(e.target.value); touch(); }} />
                </Grid>
              </>
            )}
            <Grid item xs={12}>
              <Autocomplete multiple options={products.map((p) => p.id)} value={productIds} disabled={!editable}
                getOptionLabel={(pid) => productById.get(pid)?.name || 'Unknown product'}
                filterOptions={(opts, s) => {
                  const t = s.inputValue.trim().toLowerCase();
                  return opts.filter((pid) => !t || String(productById.get(pid)?.name || '').toLowerCase().includes(t)).slice(0, 50);
                }}
                onChange={(_, v) => { setProductIds(v); touch(); }}
                renderInput={(p) => <TextField {...p} label={kind === 'free_goods' ? 'Products the customer buys' : 'Products (empty = every product on the bill)'}
                  helperText={kind === 'free_goods' && rewardProduct ? 'Quantities of these products are added up.' : kind === 'free_goods' ? 'Each product earns its own free units.' : undefined} />} />
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField select fullWidth label="For" value={audience} disabled={!editable}
                onChange={(e) => { setAudience(e.target.value as any); touch(); }}>
                <MenuItem value="everyone">Everyone (walk-in sales too)</MenuItem>
                <MenuItem value="customers">Selected customers and groups</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={6} md={4}>
              <TextField fullWidth type="date" label="From (optional)" InputLabelProps={{ shrink: true }} value={validFrom} disabled={!editable}
                onChange={(e) => { setValidFrom(e.target.value); touch(); }} />
            </Grid>
            <Grid item xs={6} md={4}>
              <TextField fullWidth type="date" label="Until (optional)" InputLabelProps={{ shrink: true }} value={validTo} disabled={!editable}
                onChange={(e) => { setValidTo(e.target.value); touch(); }} helperText="Last day of the offer" />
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
                    renderInput={(p) => <TextField {...p} label="Customers" />} />
                </Grid>
                <Grid item xs={12} md={5}>
                  <Autocomplete multiple freeSolo options={groups} value={memberGroups} disabled={!editable}
                    onChange={(_, v) => { setMemberGroups(Array.from(new Set(v.map((g) => String(g).trim()).filter(Boolean)))); touch(); }}
                    renderInput={(p) => <TextField {...p} label="Groups" placeholder="e.g. East area" helperText="Set groups on the Customers page" />} />
                </Grid>
              </>
            )}
            <Grid item xs={12} md={4}>
              <TextField fullWidth type="number" label="Limit (bills, optional)" value={cap} disabled={!editable}
                helperText="Stops after this many bills" onChange={(e) => { setCap(e.target.value); touch(); }} />
            </Grid>
            <Grid item xs={12} md={4}>
              <Autocomplete options={suppliers.map((s) => s.id)} value={sponsor} disabled={!editable}
                getOptionLabel={(sid) => suppliers.find((s) => s.id === sid)?.name || ''}
                onChange={(_, v) => { setSponsor(v); touch(); }}
                renderInput={(p) => <TextField {...p} label="Funded by supplier (optional)" />} />
            </Grid>
            <Grid item xs={12} md={4}>
              <TextField fullWidth type="number" label={kind === 'free_goods' ? 'Supplier pays per free unit' : 'Supplier pays of the discount'}
                value={sponsorValue} disabled={!editable || !sponsor}
                InputProps={kind === 'free_goods'
                  ? { startAdornment: <InputAdornment position="start">₹</InputAdornment> }
                  : { endAdornment: <InputAdornment position="end">%</InputAdornment> }}
                helperText="Tracked so you can claim it back" onChange={(e) => { setSponsorValue(e.target.value); touch(); }} />
            </Grid>
          </Grid>
          <Box sx={{ mt: 2 }}>
            <Typography variant="caption" color="text.secondary">
              One offer per bill line: when several offers fit, the bill gets the one worth most to the customer. Free items go on the bill at ₹0,
              leave stock and are costed like any sale. A line with a typed discount takes no offer. The seller can turn an offer off on a single bill.
            </Typography>
          </Box>
        </CardContent>
      </Card>
    </PageShell>
  );
}
