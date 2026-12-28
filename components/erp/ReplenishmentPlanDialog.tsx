'use client';

/**
 * Configure replenishment for one product in one warehouse (F06): demand based (sales
 * history or a typed daily usage) or a fixed minimum and target; lead and review days,
 * safety units, pack size, minimum order; and where it comes from (a supplier or another
 * warehouse). Saving works the suggestion out again at once.
 */
import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Autocomplete, Button, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Grid, MenuItem, Switch,
  TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import { createClient } from '@/lib/supabase';
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention';
import { Plan, PlanInput, PlanMethod, savePlan } from '@/lib/repositories/replenishment';

interface Option { id: string; name: string }

interface Props {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  sellerId: string;
  plan: Plan | null;
  warehouses: Option[];
  suppliers: Option[];
  /** Product to start a new plan with (e.g. from Stock Intelligence). */
  initialProduct?: Option | null;
}

type Form = {
  method: PlanMethod; daily_demand: string; demand_days: string; lead_days: string; review_days: string; safety_units: string;
  min_level: string; target_level: string; pack_size: string; min_order_qty: string; source_type: 'supplier' | 'warehouse';
  supplier_id: string; source_warehouse_id: string; is_active: boolean; notes: string;
};

const blank: Form = {
  method: 'demand', daily_demand: '', demand_days: '30', lead_days: '3', review_days: '7', safety_units: '0',
  min_level: '', target_level: '', pack_size: '1', min_order_qty: '0', source_type: 'supplier',
  supplier_id: '', source_warehouse_id: '', is_active: true, notes: '',
};

const str = (v: number | null | undefined) => (v === null || v === undefined ? '' : String(v));

export default function ReplenishmentPlanDialog({ open, onClose, onSaved, sellerId, plan, warehouses, suppliers, initialProduct }: Props) {
  const [form, setForm] = useState<Form>(blank);
  const [product, setProduct] = useState<Option | null>(null);
  const [warehouseId, setWarehouseId] = useState('');
  const [options, setOptions] = useState<Option[]>([]);
  const [term, setTerm] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (plan) {
      setProduct({ id: plan.product_id, name: plan.product_name });
      setWarehouseId(plan.warehouse_id);
      setForm({
        method: plan.method, daily_demand: str(plan.daily_demand), demand_days: str(plan.demand_days), lead_days: str(plan.lead_days),
        review_days: str(plan.review_days), safety_units: str(plan.safety_units), min_level: str(plan.min_level), target_level: str(plan.target_level),
        pack_size: str(plan.pack_size), min_order_qty: str(plan.min_order_qty), source_type: plan.source_type,
        supplier_id: plan.supplier_id ?? '', source_warehouse_id: plan.source_warehouse_id ?? '', is_active: plan.is_active, notes: plan.notes ?? '',
      });
    } else {
      setProduct(initialProduct ?? null);
      setWarehouseId(warehouses[0]?.id ?? '');
      setForm(blank);
    }
  }, [open, plan, initialProduct, warehouses]);

  // Product search (seller-scoped).
  useEffect(() => {
    if (!open || plan || !sellerId) return;
    const t = term.trim();
    let cancelled = false;
    const handle = setTimeout(async () => {
      let q = (createClient() as any).from('products').select('id, name').eq('seller_id', sellerId).order('name').limit(25);
      if (t) q = q.ilike('name', `%${sanitizePostgRestFilterValue(t)}%`);
      const { data } = await q;
      if (!cancelled) setOptions(data || []);
    }, 250);
    return () => { cancelled = true; clearTimeout(handle); };
  }, [open, plan, sellerId, term]);

  const set = (k: keyof Form, v: any) => setForm((f) => ({ ...f, [k]: v }));
  const preview = useMemo(() => {
    const daily = Number(form.daily_demand), lead = Number(form.lead_days) || 0, review = Number(form.review_days) || 0, safety = Number(form.safety_units) || 0;
    if (form.method === 'min_max') {
      return form.min_level && form.target_level ? `Order up to ${form.target_level} when usable stock plus inbound falls to ${form.min_level}.` : '';
    }
    if (form.daily_demand !== '' && Number.isFinite(daily)) {
      return `Target = ${daily} a day x ${lead + review} days + ${safety} safety = ${Math.round((daily * (lead + review) + safety) * 1000) / 1000}.`;
    }
    return `Target = average daily sales of the last ${form.demand_days || 30} days x ${lead + review} days + ${safety} safety. With no sales history yet, the target level is used, or you are asked.`;
  }, [form]);

  const numOr = (v: string, d: number | null) => (v.trim() === '' ? d : Number(v));
  const handleSave = async () => {
    if (!product) return setError('Choose a product');
    if (!warehouseId) return setError('Choose the warehouse to keep stocked');
    const input: PlanInput = {
      method: form.method,
      daily_demand: form.method === 'demand' ? numOr(form.daily_demand, null) : null,
      demand_days: numOr(form.demand_days, 30) ?? 30,
      lead_days: numOr(form.lead_days, 0) ?? 0,
      review_days: numOr(form.review_days, 0) ?? 0,
      safety_units: numOr(form.safety_units, 0) ?? 0,
      min_level: numOr(form.min_level, null),
      target_level: numOr(form.target_level, null),
      pack_size: numOr(form.pack_size, 1) ?? 1,
      min_order_qty: numOr(form.min_order_qty, 0) ?? 0,
      source_type: form.source_type,
      supplier_id: form.source_type === 'supplier' ? form.supplier_id || null : null,
      source_warehouse_id: form.source_type === 'warehouse' ? form.source_warehouse_id || null : null,
      is_active: form.is_active,
      notes: form.notes || null,
    };
    const bad = Object.entries(input).find(([, v]) => typeof v === 'number' && (!Number.isFinite(v) || v < 0));
    if (bad) return setError('Numbers must be zero or more');
    if (!(Number(input.pack_size) > 0)) return setError('The pack size must be above zero');
    if (form.method === 'min_max' && (input.min_level == null || input.target_level == null)) return setError('Enter the minimum and the target level');
    if (input.min_level != null && input.target_level != null && input.min_level > input.target_level) return setError('The target cannot be below the minimum');
    if (form.source_type === 'warehouse' && (!input.source_warehouse_id || input.source_warehouse_id === warehouseId)) return setError('Choose another warehouse to transfer from');
    setSaving(true);
    setError(null);
    try {
      await savePlan(sellerId, product.id, warehouseId, input);
      onSaved();
    } catch (e: any) {
      setError(e?.message || 'Could not save the plan');
    } finally {
      setSaving(false);
    }
  };

  const otherWarehouses = warehouses.filter((w) => w.id !== warehouseId);

  return (
    <Dialog open={open} onClose={saving ? undefined : onClose} maxWidth="md" fullWidth>
      <DialogTitle>{plan ? `Replenishment plan · ${plan.product_name}` : 'Plan replenishment for a product'}</DialogTitle>
      <DialogContent dividers>
        {error && <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>{error}</Alert>}
        <Grid container spacing={2}>
          <Grid item xs={12} md={8}>
            <Autocomplete
              options={options}
              value={product}
              disabled={!!plan}
              getOptionLabel={(o) => o.name}
              isOptionEqualToValue={(a, b) => a.id === b.id}
              onChange={(_, v) => setProduct(v)}
              onInputChange={(_, v) => setTerm(v)}
              renderInput={(params) => <TextField {...params} label="Product" size="small" />}
            />
          </Grid>
          <Grid item xs={12} md={4}>
            <TextField select fullWidth size="small" label="Keep stocked at" value={warehouseId} disabled={!!plan}
              onChange={(e) => setWarehouseId(e.target.value)}>
              {warehouses.map((w) => <MenuItem key={w.id} value={w.id}>{w.name}</MenuItem>)}
            </TextField>
          </Grid>
          <Grid item xs={12}>
            <ToggleButtonGroup exclusive size="small" value={form.method} onChange={(_, v) => v && set('method', v)}>
              <ToggleButton value="demand">Based on demand</ToggleButton>
              <ToggleButton value="min_max">Fixed minimum and target</ToggleButton>
            </ToggleButtonGroup>
          </Grid>
          {form.method === 'demand' && (
            <>
              <Grid item xs={6} md={3}>
                <TextField fullWidth size="small" type="number" label="Daily usage (optional)" value={form.daily_demand}
                  onChange={(e) => set('daily_demand', e.target.value)} helperText="Empty: from sales" inputProps={{ min: 0 }} />
              </Grid>
              <Grid item xs={6} md={3}>
                <TextField fullWidth size="small" type="number" label="Sales history, days" value={form.demand_days}
                  onChange={(e) => set('demand_days', e.target.value)} inputProps={{ min: 7, max: 365 }} />
              </Grid>
            </>
          )}
          <Grid item xs={6} md={3}>
            <TextField fullWidth size="small" type="number" label="Lead days" value={form.lead_days}
              onChange={(e) => set('lead_days', e.target.value)} helperText="Order to arrival" inputProps={{ min: 0 }} />
          </Grid>
          <Grid item xs={6} md={3}>
            <TextField fullWidth size="small" type="number" label="Review days" value={form.review_days}
              onChange={(e) => set('review_days', e.target.value)} helperText="Until the next order" inputProps={{ min: 0 }} />
          </Grid>
          {form.method === 'demand' && (
            <Grid item xs={6} md={3}>
              <TextField fullWidth size="small" type="number" label="Safety units" value={form.safety_units}
                onChange={(e) => set('safety_units', e.target.value)} inputProps={{ min: 0 }} />
            </Grid>
          )}
          <Grid item xs={6} md={3}>
            <TextField fullWidth size="small" type="number" label={form.method === 'min_max' ? 'Minimum level' : 'Minimum level (no history)'}
              value={form.min_level} onChange={(e) => set('min_level', e.target.value)} inputProps={{ min: 0 }} />
          </Grid>
          <Grid item xs={6} md={3}>
            <TextField fullWidth size="small" type="number" label={form.method === 'min_max' ? 'Target level' : 'Target level (no history)'}
              value={form.target_level} onChange={(e) => set('target_level', e.target.value)} inputProps={{ min: 0 }} />
          </Grid>
          <Grid item xs={6} md={3}>
            <TextField fullWidth size="small" type="number" label="Pack size" value={form.pack_size}
              onChange={(e) => set('pack_size', e.target.value)} helperText="Orders round up to whole packs" inputProps={{ min: 0.001 }} />
          </Grid>
          <Grid item xs={6} md={3}>
            <TextField fullWidth size="small" type="number" label="Minimum order" value={form.min_order_qty}
              onChange={(e) => set('min_order_qty', e.target.value)} inputProps={{ min: 0 }} />
          </Grid>
          <Grid item xs={12}>
            <ToggleButtonGroup exclusive size="small" value={form.source_type} onChange={(_, v) => v && set('source_type', v)}>
              <ToggleButton value="supplier">Buy from a supplier</ToggleButton>
              <ToggleButton value="warehouse" disabled={warehouses.length < 2}>Transfer from another warehouse</ToggleButton>
            </ToggleButtonGroup>
          </Grid>
          <Grid item xs={12} md={6}>
            {form.source_type === 'supplier' ? (
              <TextField select fullWidth size="small" label="Preferred supplier" value={form.supplier_id}
                onChange={(e) => set('supplier_id', e.target.value)} helperText="Can be chosen later, before ordering">
                <MenuItem value="">Not set</MenuItem>
                {suppliers.map((s) => <MenuItem key={s.id} value={s.id}>{s.name}</MenuItem>)}
              </TextField>
            ) : (
              <TextField select fullWidth size="small" label="Transfer from" value={form.source_warehouse_id}
                onChange={(e) => set('source_warehouse_id', e.target.value)} helperText="Only usable stock there is offered">
                {otherWarehouses.map((w) => <MenuItem key={w.id} value={w.id}>{w.name}</MenuItem>)}
              </TextField>
            )}
          </Grid>
          <Grid item xs={12} md={6}>
            <FormControlLabel control={<Switch checked={form.is_active} onChange={(e) => set('is_active', e.target.checked)} />}
              label={form.is_active ? 'Suggestions on' : 'Suggestions off'} />
          </Grid>
          <Grid item xs={12}>
            <TextField fullWidth size="small" label="Notes (optional)" value={form.notes} onChange={(e) => set('notes', e.target.value)}
              inputProps={{ maxLength: 500 }} />
          </Grid>
        </Grid>
        {preview && <Typography variant="body2" color="text.secondary" sx={{ mt: 2 }}>{preview}</Typography>}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={saving}>Cancel</Button>
        <Button variant="contained" onClick={handleSave} disabled={saving}>{saving ? 'Saving…' : 'Save and work out'}</Button>
      </DialogActions>
    </Dialog>
  );
}
