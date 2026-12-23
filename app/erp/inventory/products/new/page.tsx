'use client'
/**
 * Add a product (ERP).
 *
 * Writes the shared `products` table, seller-scoped, which is what POS, invoicing and
 * the DukaaOn retailer app read: an active product is listed on the marketplace.
 *
 * Only fields that exist on `products` are shown. The previous form also asked for SKU,
 * EAN/UPC/GTIN, cost price, max stock, reorder point, weight, dimensions, variants,
 * tags and notes, none of which were saved, and had no HSN or MRP although GST invoices
 * need HSN.
 *
 * With ?id=<product> the same form edits an existing product. Stock is not edited here
 * (it is a ledger balance): use Stock Adjustments or Stock Taking.
 *
 * Opening stock is posted to the stock ledger (erp_apply_stock_movement) at the cost
 * price, so the product can be billed straight away and stock value / cost of goods use
 * a real average cost. products.stock_available is a rollup of that ledger.
 */
import React, { Suspense, useEffect, useRef, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  Alert, Autocomplete, Button, Card, CardContent, FormControlLabel, Grid, InputAdornment, MenuItem,
  Switch, TextField, Typography,
} from '@mui/material'
import toast from 'react-hot-toast'
import PageShell from '@/components/erp/PageShell'
import BarcodeInput from '@/components/barcode/BarcodeInput'
import { useAuth } from '@/contexts/AuthContext'
import { createClient } from '@/lib/supabase'
import { getPricesIncludeGstDefault } from '@/lib/repositories/erp-modules'
import { searchHsnCodes, suggestForCategory } from '@/lib/services/hsn-catalog'

const UNITS = ['pcs', 'kg', 'g', 'l', 'ml', 'box', 'pack', 'dozen', 'bag', 'bottle', 'carton']
const GST_RATES = [0, 5, 12, 18, 28]

interface Form {
  name: string
  description: string
  barcode: string
  brand: string
  category_id: string
  unit: string
  active: boolean
  price: string
  mrp: string
  tax_rate: number
  tax_inclusive: boolean
  hsn_code: string
  min_order_quantity: string
  min_quantity: string
  opening_stock: string
  cost_price: string
}

const EMPTY: Form = {
  name: '', description: '', barcode: '', brand: '', category_id: '', unit: 'pcs', active: true,
  price: '', mrp: '', tax_rate: 18, tax_inclusive: true, hsn_code: '', min_order_quantity: '1',
  min_quantity: '0', opening_stock: '0', cost_price: '',
}

const num = (v: string) => (v.trim() === '' ? NaN : Number(v))

function NewProductInner() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user } = useAuth()
  const [form, setForm] = useState<Form>(EMPTY)
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([])
  const [hsnOptions, setHsnOptions] = useState<Array<{ code: string; description?: string }>>([])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const editId = searchParams?.get('id') || null
  const [currentStock, setCurrentStock] = useState<number | null>(null)
  const set = (patch: Partial<Form>) => { setForm((f) => ({ ...f, ...patch })); setError(null) }
  // A new product starts from the seller's "prices include GST" setting (ERP Settings),
  // unless the switch was already moved.
  const gstTouched = useRef(false)
  useEffect(() => {
    if (editId || !user?.id) return
    getPricesIncludeGstDefault(user.id).then((v) => {
      if (!gstTouched.current) setForm((f) => ({ ...f, tax_inclusive: v }))
    })
  }, [editId, user?.id])

  useEffect(() => {
    createClient().from('categories').select('id, name').eq('is_active', true).is('parent_id', null).order('display_order')
      .then(({ data }) => setCategories((data as any[]) || []))
  }, [])

  useEffect(() => {
    if (!editId || !user?.id) return
    createClient().from('products').select('*').eq('id', editId).eq('seller_id', user.id).maybeSingle()
      .then(({ data, error: loadError }) => {
        if (loadError || !data) return setError(loadError?.message || 'Product not found')
        const p: any = data
        setCurrentStock(Number(p.stock_available) || 0)
        setForm({
          name: p.name || '', description: p.description || '', barcode: p.barcode || '', brand: p.brand || '',
          category_id: p.category_id || '', unit: p.unit || 'pcs', active: p.is_active !== false && p.status !== 'inactive',
          price: p.price != null ? String(p.price) : '', mrp: p.mrp != null ? String(p.mrp) : '',
          tax_rate: Number(p.tax_rate ?? 18), tax_inclusive: !!p.tax_inclusive, hsn_code: p.hsn_code || '',
          min_order_quantity: String(p.min_order_quantity ?? 1), min_quantity: String(p.min_quantity ?? 0),
          opening_stock: '0', cost_price: '',
        })
      })
  }, [editId, user?.id])

  // Arriving from "scan not found -> add product" (?barcode=<code>).
  useEffect(() => {
    const scanned = searchParams?.get('barcode')
    if (scanned) set({ barcode: scanned })
  }, [searchParams])

  const category = categories.find((c) => c.id === form.category_id)
  const onCategory = async (id: string) => {
    set({ category_id: id })
    const name = categories.find((c) => c.id === id)?.name
    if (!name || form.hsn_code) return
    const hint = await suggestForCategory(name).catch(() => null)
    if (hint) set({ category_id: id, hsn_code: hint.hsn_code, tax_rate: GST_RATES.includes(hint.tax_rate) ? hint.tax_rate : form.tax_rate })
  }

  const price = num(form.price)
  const mrp = num(form.mrp)
  const opening = num(form.opening_stock)
  const cost = num(form.cost_price)
  const problems: Record<string, string | undefined> = {
    name: !form.name.trim() ? 'Required' : undefined,
    category: !form.category_id ? 'Required: retailers browse by category' : undefined,
    price: !(price > 0) ? 'Enter a price above 0' : undefined,
    mrp: form.mrp.trim() && !(mrp >= price) ? 'MRP cannot be below the selling price' : undefined,
    hsn: form.hsn_code.trim() && !/^\d{4}(\d{2})?(\d{2})?$/.test(form.hsn_code.trim()) ? 'HSN is 4, 6 or 8 digits' : undefined,
    moq: !(num(form.min_order_quantity) > 0) ? 'At least 1' : undefined,
    minq: !(num(form.min_quantity) >= 0) ? '0 or more' : undefined,
    opening: !editId && !(opening >= 0) ? '0 or more' : undefined,
    cost: !editId && opening > 0 && !(cost >= 0 && form.cost_price.trim() !== '') ? 'Needed to value the opening stock' : undefined,
  }
  const invalid = Object.values(problems).some(Boolean)

  const submit = async () => {
    if (!user?.id || invalid) return
    setSaving(true)
    setError(null)
    const supabase = createClient()
    try {
      const fields = {
          name: form.name.trim(),
          description: form.description.trim() || null,
          barcode: form.barcode.trim() || null,
          brand: form.brand.trim() || null,
          category: category?.name || null,
          category_id: category?.id || null,
          unit: form.unit,
          price,
          mrp: form.mrp.trim() ? mrp : null,
          tax_rate: form.tax_rate,
          tax_inclusive: form.tax_inclusive,
          hsn_code: form.hsn_code.trim() || null,
          min_order_quantity: num(form.min_order_quantity),
          min_quantity: num(form.min_quantity),
          status: form.active ? 'active' : 'inactive',
          is_active: form.active,
          price_review_required: false,
      }
      if (editId) {
        const { error: updateError } = await supabase.from('products')
          .update({ ...fields, updated_at: new Date().toISOString() } as any)
          .eq('id', editId).eq('seller_id', user.id)
        if (updateError) throw updateError
        toast.success('Product updated')
        router.push('/erp/inventory/products')
        return
      }
      const { data: product, error: insertError } = await supabase
        .from('products')
        .insert({ ...fields, seller_id: user.id, stock_available: 0 } as any)
        .select('id')
        .single()
      if (insertError) throw insertError
      if (opening > 0) {
        const { data: warehouseId, error: whError } = await supabase.rpc('erp_ensure_default_warehouse', { p_seller_id: user.id })
        if (whError) throw new Error(`Product saved, but opening stock was not posted: ${whError.message}`)
        const { error: moveError } = await supabase.rpc('erp_apply_stock_movement', {
          p_seller_id: user.id,
          p_product_id: (product as any).id,
          p_warehouse_id: warehouseId,
          p_transaction_type: 'in',
          p_quantity: opening,
          p_unit_cost: cost,
          p_reference_type: 'stock_adjustment',
          p_notes: 'Opening stock',
          p_created_by: user.id,
        })
        if (moveError) throw new Error(`Product saved, but opening stock was not posted: ${moveError.message}`)
      }
      toast.success(form.active ? 'Product added and listed on DukaaOn' : 'Product added (inactive)')
      router.push('/erp/inventory/products')
    } catch (e: any) {
      setError(e?.code === '23505' ? 'You already have a product with this name or barcode.' : e?.message || 'Could not save the product')
    } finally {
      setSaving(false)
    }
  }

  return (
    <PageShell
      title={editId ? 'Edit product' : 'Add product'}
      subtitle="Active products are sold on POS and invoices and listed for retailers on DukaaOn."
      backPath="/erp/inventory/products"
      actions={<>
        <Button variant="outlined" onClick={() => router.push('/erp/inventory/products')} disabled={saving}>Cancel</Button>
        <Button variant="contained" onClick={submit} disabled={saving || invalid}>{saving ? 'Saving…' : 'Save product'}</Button>
      </>}
    >
      {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
      <Grid container spacing={3}>
        <Grid item xs={12} md={7}>
          <Card className="erp-panel"><CardContent>
            <Typography variant="h6" sx={{ mb: 2 }}>Product</Typography>
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <TextField fullWidth required label="Product name" value={form.name} onChange={(e) => set({ name: e.target.value })}
                  error={!!form.name && !!problems.name} />
              </Grid>
              <Grid item xs={12}>
                <TextField fullWidth multiline minRows={2} label="Description" value={form.description} onChange={(e) => set({ description: e.target.value })} />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField select fullWidth required label="Category" value={categories.some((c) => c.id === form.category_id) ? form.category_id : ''} onChange={(e) => onCategory(e.target.value)}
                  helperText="Categories are managed by DukaaOn">
                  {categories.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField fullWidth label="Brand" value={form.brand} onChange={(e) => set({ brand: e.target.value })} />
              </Grid>
              <Grid item xs={12} md={6}>
                <BarcodeInput label="Barcode" value={form.barcode} onChange={(v) => set({ barcode: v })} placeholder="Scan or type (optional)" />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField select fullWidth label="Unit" value={form.unit} onChange={(e) => set({ unit: e.target.value })}>
                  {UNITS.map((u) => <MenuItem key={u} value={u}>{u}</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={12}>
                <FormControlLabel control={<Switch checked={form.active} onChange={(e) => set({ active: e.target.checked })} />}
                  label={form.active ? 'Active: sellable and listed on DukaaOn' : 'Inactive: hidden from POS, invoices and DukaaOn'} />
              </Grid>
            </Grid>
          </CardContent></Card>
        </Grid>

        <Grid item xs={12} md={5}>
          <Card className="erp-panel" sx={{ mb: 3 }}><CardContent>
            <Typography variant="h6" sx={{ mb: 2 }}>Price and GST</Typography>
            <Grid container spacing={2}>
              <Grid item xs={6}>
                <TextField fullWidth required type="number" label="Selling price" value={form.price} onChange={(e) => set({ price: e.target.value })}
                  error={!!form.price && !!problems.price} helperText={form.price ? problems.price : undefined}
                  InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} inputProps={{ min: 0, step: 'any' }} />
              </Grid>
              <Grid item xs={6}>
                <TextField fullWidth type="number" label="MRP" value={form.mrp} onChange={(e) => set({ mrp: e.target.value })}
                  error={!!problems.mrp} helperText={problems.mrp}
                  InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} inputProps={{ min: 0, step: 'any' }} />
              </Grid>
              <Grid item xs={6}>
                <TextField select fullWidth label="GST rate" value={form.tax_rate} onChange={(e) => set({ tax_rate: Number(e.target.value) })}>
                  {GST_RATES.map((r) => <MenuItem key={r} value={r}>{r}%</MenuItem>)}
                </TextField>
              </Grid>
              <Grid item xs={6}>
                <Autocomplete
                  freeSolo
                  options={hsnOptions}
                  getOptionLabel={(o: any) => (typeof o === 'string' ? o : o.code)}
                  renderOption={(props, o: any) => <li {...props} key={o.code}>{o.code} {o.description ? `· ${o.description.slice(0, 50)}` : ''}</li>}
                  inputValue={form.hsn_code}
                  onInputChange={(_, v) => {
                    set({ hsn_code: v.replace(/\s/g, '') })
                    if (v.trim().length >= 2) searchHsnCodes(v, 15).then((r: any[]) => setHsnOptions(r as any)).catch(() => {})
                  }}
                  renderInput={(params) => <TextField {...params} label="HSN code" error={!!problems.hsn} helperText={problems.hsn || 'Needed on GST invoices'} />}
                />
              </Grid>
              <Grid item xs={12}>
                <FormControlLabel control={<Switch checked={form.tax_inclusive} onChange={(e) => { gstTouched.current = true; set({ tax_inclusive: e.target.checked }) }} />}
                  label={form.tax_inclusive ? 'Price includes GST' : 'GST is added on top of the price'} />
              </Grid>
            </Grid>
          </CardContent></Card>

          <Card className="erp-panel"><CardContent>
            <Typography variant="h6" sx={{ mb: 2 }}>Stock</Typography>
            <Grid container spacing={2}>
              {editId ? (
                <Grid item xs={12}>
                  <Typography variant="body2">
                    In stock: <strong>{currentStock ?? '…'} {form.unit}</strong>. Change stock with{' '}
                    <Button size="small" onClick={() => router.push('/erp/inventory/adjustments/new')}>Stock adjustment</Button> or{' '}
                    <Button size="small" onClick={() => router.push('/erp/inventory/stock-taking')}>Stock taking</Button>.
                  </Typography>
                </Grid>
              ) : (<>
              <Grid item xs={6}>
                <TextField fullWidth type="number" label={`Opening stock (${form.unit})`} value={form.opening_stock} onChange={(e) => set({ opening_stock: e.target.value })}
                  error={!!problems.opening} helperText={problems.opening || 'Into your default warehouse'} inputProps={{ min: 0, step: 'any' }} />
              </Grid>
              <Grid item xs={6}>
                <TextField fullWidth type="number" label="Cost price" value={form.cost_price} onChange={(e) => set({ cost_price: e.target.value })}
                  error={!!problems.cost} helperText={problems.cost || 'Per unit, what you paid'}
                  InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }} inputProps={{ min: 0, step: 'any' }} />
              </Grid>
              </>)}
              <Grid item xs={6}>
                <TextField fullWidth type="number" label="Low-stock alert at" value={form.min_quantity} onChange={(e) => set({ min_quantity: e.target.value })}
                  error={!!problems.minq} helperText={problems.minq} inputProps={{ min: 0, step: 'any' }} />
              </Grid>
              <Grid item xs={6}>
                <TextField fullWidth type="number" label="Minimum order (retailers)" value={form.min_order_quantity} onChange={(e) => set({ min_order_quantity: e.target.value })}
                  error={!!problems.moq} helperText={problems.moq} inputProps={{ min: 1, step: 'any' }} />
              </Grid>
            </Grid>
          </CardContent></Card>
        </Grid>
      </Grid>
    </PageShell>
  )
}

// useSearchParams needs a Suspense boundary for static prerendering.
export default function NewProductPage() {
  return (
    <Suspense fallback={null}>
      <NewProductInner />
    </Suspense>
  )
}
