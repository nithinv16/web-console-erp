'use client'

import React, { useState, useEffect } from 'react'
import {
  Box,
  Typography,
  Button,
  Card,
  CardContent,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Chip,
  IconButton,
  TextField,
  InputAdornment,
  Grid,
  Alert,
  Avatar
} from '@mui/material'
import {
  Add,
  Search,
  Edit,
  Delete,
  Warehouse,
  LocationOn,
  Inventory,
  TrendingUp
} from '@mui/icons-material'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase'
import { useAuth } from '@/contexts/AuthContext'
import { toast } from 'react-hot-toast'
import { Dialog, DialogActions, DialogContent, DialogTitle, Stack, MenuItem } from '@mui/material'
import { SwapHoriz } from '@mui/icons-material'

/**
 * Mirrors the deployed `warehouses` table:
 *   address, code, contact_person, created_at, id, is_active, is_default, name,
 *   phone, seller_id, updated_at
 *
 * The previous shape declared city/state/pincode/manager/email/capacity/
 * current_stock/total_products/status, none of which exist. Every row therefore
 * yielded `undefined` and the page died on `warehouse.capacity.toLocaleString()`
 * (plus four more unguarded calls) with a client-side exception.
 *
 * Stock figures are derived from `inventory_stock`, which is the table that actually
 * records per-warehouse quantities. There is no capacity concept anywhere in the
 * schema, so capacity and utilisation are not shown rather than displayed as zero.
 */
interface WarehouseData {
  id: string
  seller_id: string | null
  name: string | null
  code: string | null
  address: string | null
  contact_person: string | null
  phone: string | null
  is_active: boolean | null
  is_default: boolean | null
  created_at: string | null
}

/** Per-warehouse totals rolled up from inventory_stock. */
interface WarehouseStock {
  productCount: number
  units: number
  value: number
}

const getStatusColor = (isActive: boolean | null) => (isActive === false ? 'error' : 'success')

const statusLabel = (warehouse: WarehouseData) => {
  if (warehouse.is_active === false) return 'INACTIVE'
  return warehouse.is_default ? 'ACTIVE · DEFAULT' : 'ACTIVE'
}

/** warehouses.address is JSONB; rendering an object directly crashes React. */
function addressText(address: any): string {
  if (!address) return ''
  if (typeof address === 'string') return address
  if (typeof address === 'object') {
    return [address.street, address.city, address.state, address.pincode].filter(Boolean).join(', ')
  }
  return ''
}

export default function WarehousesPage() {
  const { user } = useAuth()
  const [warehouses, setWarehouses] = useState<WarehouseData[]>([])
  const [stockByWarehouse, setStockByWarehouse] = useState<Record<string, WarehouseStock>>({})
  const [searchTerm, setSearchTerm] = useState('')
  const [loading, setLoading] = useState(true)
  const router = useRouter()
  const supabase = createClient()

  useEffect(() => {
    if (user) fetchWarehouses()
  }, [user])

  const fetchWarehouses = async () => {
    if (!user?.id) return
    const sellerId = user.id

    try {
      setLoading(true)

      // Scope to the signed-in seller. The previous query selected every warehouse
      // row regardless of owner and relied entirely on RLS to filter it.
      const { data, error } = await supabase
        .from('warehouses')
        .select('id, seller_id, name, code, address, contact_person, phone, is_active, is_default, created_at')
        .eq('seller_id', sellerId)
        .order('name', { ascending: true })
      if (error) throw error

      const rows: WarehouseData[] = data || []
      setWarehouses(rows)

      if (rows.length === 0) {
        setStockByWarehouse({})
        return
      }

      // Roll up real quantities per warehouse instead of showing placeholder zeros.
      // `inventory_stock` is absent from the generated Database types, so the row shape
      // is asserted locally rather than disabling checking for the whole file.
      const { data: stock, error: stockError } = await supabase
        .from('inventory_stock')
        .select('warehouse_id, product_id, quantity, available_quantity, average_cost, product:products(name, unit)')
        .eq('seller_id', sellerId)
        .in('warehouse_id', rows.map(w => w.id))
      if (stockError) throw stockError

      const stockRows = (stock || []) as unknown as Array<{
        warehouse_id: string | null
        product_id: string | null
        quantity: number | null
        average_cost: number | null
      }>

      const rollup: Record<string, WarehouseStock> = {}
      for (const entry of stockRows) {
        const key = entry.warehouse_id
        if (!key) continue
        const bucket = rollup[key] || (rollup[key] = { productCount: 0, units: 0, value: 0 })
        bucket.productCount += 1
        bucket.units += Number(entry.quantity ?? 0)
        bucket.value += Number(entry.quantity ?? 0) * Number(entry.average_cost ?? 0)
      }
      setStockByWarehouse(rollup)
      setStockRows(stockRows as any)
    } catch (error: any) {
      console.error('Error fetching warehouses:', error)
      toast.error('Failed to load warehouses')
    } finally {
      setLoading(false)
    }
  }

  const stockFor = (warehouseId: string): WarehouseStock =>
    stockByWarehouse[warehouseId] || { productCount: 0, units: 0, value: 0 }

  // Every one of these columns is nullable in the deployed schema, so match against
  // a joined string rather than calling toLowerCase() on possibly-undefined fields.
  const filteredWarehouses = warehouses.filter(warehouse => {
    const haystack = [warehouse.name, warehouse.code, addressText(warehouse.address), warehouse.contact_person]
      .filter(Boolean)
      .join(' ')
      .toLowerCase()
    return haystack.includes(searchTerm.toLowerCase())
  })

  // /erp/inventory/warehouses/new did not exist (404); add and edit in a dialog.
  const emptyDraft = { name: '', code: '', address: '', contact_person: '', phone: '' }
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [draft, setDraft] = useState(emptyDraft)
  const [saving, setSaving] = useState(false)
  const handleCreateWarehouse = () => {
    setEditingId(null)
    setDraft(emptyDraft)
    setDialogOpen(true)
  }
  const handleEditWarehouse = (w: any) => {
    setEditingId(w.id)
    setDraft({
      name: w.name || '',
      code: w.code || '',
      address: addressText(w.address),
      contact_person: w.contact_person || '',
      phone: w.phone || '',
    })
    setDialogOpen(true)
  }
  const saveWarehouse = async () => {
    if (!user || !draft.name.trim()) return
    const code = (draft.code.trim() || draft.name.trim()).toUpperCase().replace(/[^A-Z0-9]+/g, '-').slice(0, 20)
    setSaving(true)
    try {
      const values = {
        name: draft.name.trim(),
        code,
        address: draft.address.trim() ? { street: draft.address.trim() } : null,
        contact_person: draft.contact_person.trim() || null,
        phone: draft.phone.trim() || null,
      }
      const { error } = editingId
        ? await supabase.from('warehouses').update({ ...values, updated_at: new Date().toISOString() }).eq('id', editingId).eq('seller_id', user.id)
        : await supabase.from('warehouses').insert({ ...values, seller_id: user.id })
      if (error) throw error
      toast.success(editingId ? 'Warehouse updated' : 'Warehouse added')
      setDialogOpen(false)
      fetchWarehouses()
    } catch (e: any) {
      toast.error(/duplicate|unique/i.test(e?.message || '') ? 'Another warehouse already uses that code' : e?.message || 'Could not save the warehouse')
    } finally {
      setSaving(false)
    }
  }
  const handleDeleteWarehouse = async (w: any, units: number) => {
    if (!user) return
    if (w.is_default) return toast.error('The default warehouse cannot be deleted')
    if (units > 0) return toast.error('Move or adjust its stock to zero before deleting this warehouse')
    // Deleting a warehouse cascades to its inventory_transactions (FK ON DELETE CASCADE),
    // which would erase stock history and leave half of every transfer behind. A
    // warehouse that has ever held stock is deactivated instead.
    const { count, error: historyError } = await supabase
      .from('inventory_transactions')
      .select('id', { count: 'exact', head: true })
      .eq('seller_id', user.id)
      .eq('warehouse_id', w.id)
    if (historyError) return toast.error(historyError.message || 'Could not check the warehouse history')
    if ((count || 0) > 0) {
      if (w.is_active === false) return toast.error('This warehouse is already inactive. It keeps its stock history.')
      if (!confirm(`"${w.name}" has stock history, so it cannot be deleted. Mark it inactive instead?`)) return
      const { error } = await supabase.from('warehouses').update({ is_active: false, updated_at: new Date().toISOString() }).eq('id', w.id).eq('seller_id', user.id)
      if (error) return toast.error(error.message || 'Could not deactivate the warehouse')
      toast.success('Warehouse marked inactive')
      return fetchWarehouses()
    }
    if (!confirm(`Delete warehouse "${w.name}"?`)) return
    const { error } = await supabase.from('warehouses').delete().eq('id', w.id).eq('seller_id', user.id)
    if (error) return toast.error(error.message || 'Could not delete the warehouse')
    toast.success('Warehouse deleted')
    fetchWarehouses()
  }

  // Stock transfer between two of the seller's warehouses (erp_transfer_stock posts the
  // out and in movements in one transaction, at the source warehouse's average cost).
  const [stockRows, setStockRows] = useState<Array<{ warehouse_id: string; product_id: string; available_quantity: number; product?: { name?: string; unit?: string } }>>([])
  const emptyTransfer = { from: '', to: '', product: '', qty: '', notes: '' }
  const [transferOpen, setTransferOpen] = useState(false)
  const [transfer, setTransfer] = useState(emptyTransfer)
  const [transferring, setTransferring] = useState(false)
  const sourceLines = stockRows.filter(r => r.warehouse_id === transfer.from && Number(r.available_quantity) > 0)
  const sourceLine = sourceLines.find(r => r.product_id === transfer.product)
  const transferQty = Number(transfer.qty)
  const transferError =
    !transfer.qty ? null
      : !(transferQty > 0) ? 'Enter a quantity above 0'
        : sourceLine && transferQty > Number(sourceLine.available_quantity) ? `Only ${Number(sourceLine.available_quantity)} available`
          : null
  const canTransfer = !!(transfer.from && transfer.to && transfer.from !== transfer.to && sourceLine && transfer.qty && !transferError)
  const submitTransfer = async () => {
    if (!user || !canTransfer) return
    setTransferring(true)
    try {
      const { error } = await supabase.rpc('erp_transfer_stock', {
        p_seller_id: user.id,
        p_product_id: transfer.product,
        p_from_warehouse_id: transfer.from,
        p_to_warehouse_id: transfer.to,
        p_quantity: transferQty,
        p_created_by: user.id,
        p_notes: transfer.notes.trim() || null,
      })
      if (error) throw error
      toast.success('Stock transferred')
      setTransferOpen(false)
      fetchWarehouses()
    } catch (e: any) {
      toast.error(e?.message || 'Could not transfer the stock')
    } finally {
      setTransferring(false)
    }
  }
  const totals = warehouses.reduce(
    (acc, wh) => {
      const s = stockFor(wh.id)
      acc.productCount += s.productCount
      acc.units += s.units
      acc.value += s.value
      return acc
    },
    { productCount: 0, units: 0, value: 0 }
  )

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" component="h1">
          Warehouses
        </Typography>
        <Stack direction="row" spacing={1.5}>
          <Button
            variant="outlined"
            startIcon={<SwapHoriz />}
            disabled={warehouses.filter(w => w.is_active !== false).length < 2}
            title={warehouses.length < 2 ? 'Add a second warehouse to move stock between them' : undefined}
            onClick={() => { setTransfer(emptyTransfer); setTransferOpen(true) }}
          >
            Transfer stock
          </Button>
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={handleCreateWarehouse}
          >
            Add Warehouse
          </Button>
        </Stack>
      </Box>

      {/* Summary Cards */}
      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent sx={{ textAlign: 'center' }}>
              <Avatar sx={{ bgcolor: 'primary.main', mx: 'auto', mb: 1 }}>
                <Warehouse />
              </Avatar>
              <Typography variant="h4">{warehouses.length}</Typography>
              <Typography variant="body2" color="textSecondary">
                Total Warehouses
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent sx={{ textAlign: 'center' }}>
              <Avatar sx={{ bgcolor: 'info.main', mx: 'auto', mb: 1 }}>
                <Inventory />
              </Avatar>
              <Typography variant="h4">{totals.productCount}</Typography>
              <Typography variant="body2" color="textSecondary">
                Products Stocked
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent sx={{ textAlign: 'center' }}>
              <Avatar sx={{ bgcolor: 'success.main', mx: 'auto', mb: 1 }}>
                <TrendingUp />
              </Avatar>
              <Typography variant="h4">{totals.units.toLocaleString('en-IN')}</Typography>
              <Typography variant="body2" color="textSecondary">
                Units On Hand
              </Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent sx={{ textAlign: 'center' }}>
              <Avatar sx={{ bgcolor: 'warning.main', mx: 'auto', mb: 1 }}>
                <LocationOn />
              </Avatar>
              <Typography variant="h4">
                ₹{totals.value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
              </Typography>
              <Typography variant="body2" color="textSecondary">
                Stock Value
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Grid container spacing={3} sx={{ mb: 3 }}>
        <Grid item xs={12} md={6}>
          <TextField
            fullWidth
            placeholder="Search warehouses..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <Search />
                </InputAdornment>
              ),
            }}
          />
        </Grid>
      </Grid>

      <Card>
        <CardContent>
          <TableContainer component={Paper}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Warehouse</TableCell>
                  <TableCell>Address</TableCell>
                  <TableCell>Contact</TableCell>
                  <TableCell align="right">Products</TableCell>
                  <TableCell align="right">Units On Hand</TableCell>
                  <TableCell align="right">Stock Value</TableCell>
                  <TableCell>Status</TableCell>
                  <TableCell>Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {filteredWarehouses.map((warehouse) => {
                  const stock = stockFor(warehouse.id)
                  return (
                    <TableRow key={warehouse.id}>
                      <TableCell>
                        <Box>
                          <Typography variant="subtitle2">{warehouse.name || 'Unnamed warehouse'}</Typography>
                          <Typography variant="caption" color="textSecondary">
                            {warehouse.code || '—'}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2" color={addressText(warehouse.address) ? undefined : 'textSecondary'}>
                          {addressText(warehouse.address) || 'Not set'}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <Box>
                          <Typography variant="body2" color={warehouse.contact_person ? undefined : 'textSecondary'}>
                            {warehouse.contact_person || 'Not set'}
                          </Typography>
                          <Typography variant="caption" color="textSecondary">
                            {warehouse.phone || '—'}
                          </Typography>
                        </Box>
                      </TableCell>
                      <TableCell align="right">{stock.productCount}</TableCell>
                      <TableCell align="right">{stock.units.toLocaleString('en-IN')}</TableCell>
                      <TableCell align="right">
                        ₹{stock.value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                      </TableCell>
                      <TableCell>
                        <Chip
                          label={statusLabel(warehouse)}
                          color={getStatusColor(warehouse.is_active) as any}
                          size="small"
                        />
                      </TableCell>
                      <TableCell>
                        {/* These had no onClick. */}
                        <IconButton size="small" title="Edit" onClick={() => handleEditWarehouse(warehouse)}>
                          <Edit />
                        </IconButton>
                        <IconButton size="small" title="Delete" onClick={() => handleDeleteWarehouse(warehouse, stock.units)}>
                          <Delete />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </TableContainer>

          {filteredWarehouses.length === 0 && (
            <Alert severity="info" sx={{ mt: 2 }}>
              No warehouses found. Add your first warehouse to get started.
            </Alert>
          )}
        </CardContent>
      </Card>
      <Dialog open={dialogOpen} onClose={() => !saving && setDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>{editingId ? 'Edit warehouse' : 'Add warehouse'}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField label="Warehouse name" required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} fullWidth />
            <TextField label="Code" placeholder="e.g. GODOWN-2" value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value })} helperText="Short unique code; defaults to the name" fullWidth />
            <TextField label="Address" value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} fullWidth multiline minRows={2} />
            <Stack direction="row" spacing={2}>
              <TextField label="Contact person" value={draft.contact_person} onChange={(e) => setDraft({ ...draft, contact_person: e.target.value })} fullWidth />
              <TextField label="Phone" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} fullWidth />
            </Stack>
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)} disabled={saving}>Cancel</Button>
          <Button variant="contained" onClick={saveWarehouse} disabled={saving || !draft.name.trim()}>
            {saving ? 'Saving…' : editingId ? 'Save changes' : 'Add warehouse'}
          </Button>
        </DialogActions>
      </Dialog>
      <Dialog open={transferOpen} onClose={() => !transferring && setTransferOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Transfer stock</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Stack direction="row" spacing={2}>
              <TextField select fullWidth label="From warehouse" value={transfer.from}
                onChange={(e) => setTransfer({ ...transfer, from: e.target.value, product: '', to: transfer.to === e.target.value ? '' : transfer.to })}>
                {warehouses.filter(w => w.is_active !== false).map(w => <MenuItem key={w.id} value={w.id}>{w.name}</MenuItem>)}
              </TextField>
              <TextField select fullWidth label="To warehouse" value={transfer.to} disabled={!transfer.from}
                onChange={(e) => setTransfer({ ...transfer, to: e.target.value })}>
                {warehouses.filter(w => w.is_active !== false && w.id !== transfer.from).map(w => <MenuItem key={w.id} value={w.id}>{w.name}</MenuItem>)}
              </TextField>
            </Stack>
            <TextField select fullWidth label="Product" value={transfer.product} disabled={!transfer.from}
              helperText={transfer.from && !sourceLines.length ? 'This warehouse has no stock' : undefined}
              onChange={(e) => setTransfer({ ...transfer, product: e.target.value })}>
              {sourceLines.map(r => (
                <MenuItem key={r.product_id} value={r.product_id}>
                  {r.product?.name || 'Product'} ({Number(r.available_quantity)} {r.product?.unit || ''} available)
                </MenuItem>
              ))}
            </TextField>
            <TextField fullWidth type="number" label="Quantity" value={transfer.qty} disabled={!transfer.product}
              inputProps={{ min: 0, step: 'any' }} error={!!transferError} helperText={transferError || (sourceLine?.product?.unit ? `In ${sourceLine.product.unit}` : undefined)}
              onChange={(e) => setTransfer({ ...transfer, qty: e.target.value })} />
            <TextField fullWidth label="Note" value={transfer.notes} onChange={(e) => setTransfer({ ...transfer, notes: e.target.value })} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTransferOpen(false)} disabled={transferring}>Cancel</Button>
          <Button variant="contained" onClick={submitTransfer} disabled={transferring || !canTransfer}>
            {transferring ? 'Transferring…' : 'Transfer'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  )
}