'use client'

import React, { useState, useEffect, useRef } from 'react'
import {
  Box,
  Typography,
  Paper,
  Button,
  TextField,
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Card,
  CardContent,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Autocomplete,
  FormControlLabel,
  Checkbox,
  Switch
} from '@mui/material'
import {
  ArrowBack,
  Add,
  Delete
} from '@mui/icons-material'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'
import { createSalesOrder, SalesOrderStatus } from '@/lib/repositories/sales-orders-repository'
import {
  fetchProductsOnline,
  getCachedProducts,
  ProductRow,
} from '@/lib/repositories/products-repository'
import {
  cacheCustomers,
  fetchCustomersOnline,
  getCachedCustomers,
  CustomerRow,
} from '@/lib/repositories/customers-repository'
import toast from 'react-hot-toast'
import { newRequestId } from '@/lib/services/erp-rpc'
import { localDate } from '@/lib/services/print-document'
import { usePricesIncludeGst } from '@/hooks/usePricesIncludeGst'
import { useCustomerPrices } from '@/hooks/useCustomerPrices'
import { SOURCE_LABEL } from '@/lib/services/price-lists/resolve'
import CreditBlockDialog from '@/components/erp/CreditBlockDialog'
import { parseCreditError } from '@/lib/repositories/credit'

/** GST slabs offered for a line. Empty string = not set. */
const GST_RATES = [0, 0.25, 3, 5, 12, 18, 28, 40]

interface OrderItem {
  id: string
  /** Set when a catalogue product was chosen; null for a free-text line. */
  productId: string | null
  productName: string
  /**
   * Quantity and unit price are kept as strings, not numbers, so the fields can be
   * empty while typing. Bound to a numeric 0 they always showed a leading 0 that had
   * to be deleted before entering a value. Coerced to numbers only at save time.
   */
  quantity: string
  unitPrice: string
  /** GST % for the line: the product's rate when one was picked, or chosen by hand. */
  taxRate: number | null
  /** Price contains GST: the product's own setting; typed lines follow the order switch. */
  taxInclusive?: boolean
  /** The price was filled in (catalogue / price list), so it follows customer and quantity until edited. */
  autoPrice?: boolean
}

function lineGross(item: OrderItem): number {
  const qty = parseFloat(item.quantity) || 0
  const price = parseFloat(item.unitPrice) || 0
  return Math.round(qty * price * 100) / 100
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

/**
 * Taxable value, GST and total of a line, the same way erp_create_sales_order works
 * them out. With `inclusive` the price already contains the GST, so it is taken out of
 * the price (₹118 at 18% = ₹100 + ₹18); otherwise it is added on top.
 */
function lineAmounts(item: OrderItem, inclusive: boolean): { taxable: number; tax: number; total: number } {
  const net = lineGross(item)
  const rate = item.taxRate ?? 0
  if (inclusive && rate > 0) {
    const taxable = r2((net * 100) / (100 + rate))
    return { taxable, tax: r2(net - taxable), total: net }
  }
  const tax = r2((net * rate) / 100)
  return { taxable: net, tax, total: r2(net + tax) }
}

export default function NewSalesOrderPage() {
  const router = useRouter()
  const { user } = useAuth()
  const [saving, setSaving] = useState(false)
  // Re-entry guard: `saving` state lags a render behind a double click.
  const savingRef = useRef(false)
  // One idempotency key per form session; renewed when the form changes or after a save.
  const requestIdRef = useRef<string>(newRequestId('create_sales_order'))
  const formTouchedRef = useRef(false)
  const [products, setProducts] = useState<ProductRow[]>([])
  const [customers, setCustomers] = useState<CustomerRow[]>([])
  // The order is linked to a real customers row; a walk-in sale has to be chosen
  // explicitly so an order never silently loses its customer.
  const [customerId, setCustomerId] = useState<string | null>(null)
  // Prices include GST by default (the catalogue convention); GST is shown separately.
  const [pricesIncludeGst, setPricesIncludeGst] = usePricesIncludeGst(user?.id)
  const [walkIn, setWalkIn] = useState(false)
  const [orderData, setOrderData] = useState({
    walkInName: '',
    orderNumber: '',
    // Local date: toISOString() is UTC, which is still "yesterday" in India before 05:30.
    orderDate: localDate(),
    deliveryDate: '',
    status: 'draft',
    notes: ''
  })
  const [items, setItems] = useState<OrderItem[]>([
    { id: '1', productId: null, productName: '', quantity: '1', unitPrice: '', taxRate: null }
  ])

  useEffect(() => {
    if (!formTouchedRef.current) {
      formTouchedRef.current = true
      return
    }
    requestIdRef.current = newRequestId('create_sales_order')
  }, [items, orderData, customerId, walkIn, pricesIncludeGst])

  // This seller's customers for the picker. Cache-first so it works offline.
  useEffect(() => {
    if (!user?.id) return
    let cancelled = false
    ;(async () => {
      try {
        const cached = await getCachedCustomers(user.id)
        if (!cancelled && cached.length > 0) setCustomers(cached)
        if (typeof navigator !== 'undefined' && navigator.onLine === false) return
        const rows = await fetchCustomersOnline(user.id)
        if (!cancelled) setCustomers(rows)
        cacheCustomers(rows).catch(() => {})
      } catch (error) {
        console.error('Error loading customers:', error)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [user?.id])

  // Load this seller's own inventory for the product suggestions. Cache-first so the
  // list is available offline; refreshed from the server when a network is present.
  useEffect(() => {
    if (!user?.id) return
    let cancelled = false

    ;(async () => {
      try {
        const cached = await getCachedProducts(user.id)
        if (!cancelled && cached.length > 0) setProducts(cached)

        if (typeof navigator !== 'undefined' && navigator.onLine === false) return
        const rows = await fetchProductsOnline(user.id)
        if (!cancelled) setProducts(rows)
      } catch (error) {
        console.error('Error loading products for suggestions:', error)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [user?.id])

  const addItem = () => {
    setItems([
      ...items,
      { id: Date.now().toString(), productId: null, productName: '', quantity: '1', unitPrice: '', taxRate: null },
    ])
  }

  const removeItem = (id: string) => {
    setItems(items.filter(item => item.id !== id))
  }

  const updateItem = (id: string, patch: Partial<OrderItem>) => {
    setItems(items.map(item => (item.id === id ? { ...item, ...patch } : item)))
  }
  // Price lists: the customer's rates (walk-in = lists for everyone) fill product lines.
  const rates = useCustomerPrices(user?.id || '', walkIn ? null : customerId)
  const [creditError, setCreditError] = useState<string | null>(null)
  const productPrice = (productId: string) => Number(products.find((p) => p.id === productId)?.price) || 0
  const rateOf = (item: OrderItem, qty = item.quantity) =>
    rates.priceFor(item.productId as string, parseFloat(qty) || 1, productPrice(item.productId as string))
  useEffect(() => {
    if (!rates.enabled) return
    setItems((current) => {
      let changed = false
      const next = current.map((item) => {
        if (!item.autoPrice || !item.productId) return item
        const price = String(rateOf(item).price)
        if (price === item.unitPrice) return item
        changed = true
        return { ...item, unitPrice: price }
      })
      return changed ? next : current
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rates.version, products.length])

  // Choosing a product fills the name and, when the line has no price yet, the product's
  // price. A price the user already typed is left alone. Clearing the field or typing a
  // name that is not in the catalogue makes it a free-text line (productId null).
  const selectProduct = (id: string, product: ProductRow | null, typedName: string) => {
    if (!product) {
      updateItem(id, { productId: null, productName: typedName, taxInclusive: undefined })
      return
    }
    const item = items.find((i) => i.id === id)
    const keepTyped = !!item && item.unitPrice.trim() !== '' && !item.autoPrice
    const rate = rates.priceFor(product.id, parseFloat(item?.quantity || '1') || 1, Number(product.price) || 0)
    const price = product.price != null || rate.source !== 'catalogue' ? String(rate.price) : ''
    updateItem(id, {
      productId: product.id,
      productName: product.name,
      unitPrice: keepTyped ? item!.unitPrice : price,
      autoPrice: !keepTyped,
      taxRate: (product as any).tax_rate != null ? Number((product as any).tax_rate) : null,
      taxInclusive: (product as any).tax_inclusive !== false,
    })
  }

  // Indicative only: the tax invoice is the GST document. Uses each line's own rate (the
  // product's, or the one chosen on the line) instead of a flat 18%.
  const amounts = items.map((item) => lineAmounts(item, item.taxInclusive ?? pricesIncludeGst))
  const subtotal = amounts.reduce((sum, a) => sum + a.taxable, 0)
  const tax = amounts.reduce((sum, a) => sum + a.tax, 0)
  const total = amounts.reduce((sum, a) => sum + a.total, 0)
  const missingRate = items.some(
    (item) => item.productName.trim() && item.taxRate == null
  )

  // Persist through erp_create_sales_order (via the repository), which writes the header
  // and lines in one transaction and is offline-replayable. A line carries product_id
  // when a catalogue product was chosen from the suggestions, or goes across as a
  // description-only free-text line otherwise; the command supports both. There is no
  // The customer is a real customers row (customer_id), so the order, the converted
  // invoice, the customer ledger and receivables all agree. A walk-in sale is explicit
  // and carries no customer_id; its optional name is kept in the notes.
  const handleSave = async () => {
    if (savingRef.current) return
    if (!user?.id) {
      toast.error('You must be signed in to save an order')
      return
    }

    const validItems = items.filter(
      (item) => item.productName.trim() && (parseFloat(item.quantity) || 0) > 0
    )
    if (validItems.length === 0) {
      toast.error('Add at least one item with a name and quantity')
      return
    }

    if (!walkIn && !customerId) {
      toast.error('Choose the customer, or mark this as a walk-in sale')
      return
    }
    const walkInLine = walkIn && orderData.walkInName.trim() ? `Walk-in: ${orderData.walkInName.trim()}` : ''
    const notes = [walkInLine, orderData.notes.trim()]
      .filter(Boolean)
      .join('\n')

    savingRef.current = true
    setSaving(true)
    try {
      const { order, queued } = await createSalesOrder({
        request_id: requestIdRef.current,
        seller_id: user.id,
        created_by: user.id,
        customer_id: walkIn ? null : customerId,
        status: orderData.status as SalesOrderStatus,
        order_date: orderData.orderDate || undefined,
        delivery_date: orderData.deliveryDate || undefined,
        // The user-entered "Order Number" is a human reference, not the system number.
        // The server allocates the authoritative so_number atomically.
        reference_number: orderData.orderNumber.trim() || undefined,
        notes: notes || undefined,
        lines: validItems.map((item) => ({
          // Link to the catalogue product when one was chosen; the server then inherits
          // its price/hsn/unit for any field left blank. Free-text lines send null.
          product_id: item.productId,
          description: item.productName.trim(),
          quantity: parseFloat(item.quantity) || 0,
          unit_price: item.unitPrice.trim() === '' ? null : parseFloat(item.unitPrice) || 0,
          tax_rate: item.taxRate,
          // Explicit, so the order, its preview and the invoice made from it agree.
          tax_inclusive: item.taxInclusive ?? pricesIncludeGst,
        })),
      })

      requestIdRef.current = newRequestId('create_sales_order')

      toast.success(
        queued
          ? `Order ${order.so_number} saved offline — it will sync when you reconnect`
          : `Order ${order.so_number} created`
      )
      router.push('/erp/sales/orders')
    } catch (error: any) {
      console.error('Error saving sales order:', error)
      if (parseCreditError(String(error?.message || ''))) setCreditError(String(error.message))
      else toast.error(error?.message || 'Failed to save the sales order')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <Box sx={{ p: 3 }}>
      <CreditBlockDialog message={creditError} sellerId={user?.id || ''} customerId={walkIn ? null : customerId} onClose={() => setCreditError(null)} />
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', mb: 3 }}>
        <IconButton onClick={() => router.back()} sx={{ mr: 2 }}>
          <ArrowBack />
        </IconButton>
        <Typography variant="h4">Create New Sales Order</Typography>
      </Box>

      <Grid container spacing={3}>
        {/* Order Details */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Order Details
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    label="Reference Number (optional)"
                    helperText="Your own reference. The system assigns the SO number automatically."
                    value={orderData.orderNumber}
                    onChange={(e) => setOrderData({ ...orderData, orderNumber: e.target.value })}
                  />
                </Grid>
                <Grid item xs={6}>
                  <TextField
                    fullWidth
                    label="Order Date"
                    type="date"
                    value={orderData.orderDate}
                    onChange={(e) => setOrderData({ ...orderData, orderDate: e.target.value })}
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>
                <Grid item xs={6}>
                  <TextField
                    fullWidth
                    label="Delivery Date"
                    type="date"
                    value={orderData.deliveryDate}
                    onChange={(e) => setOrderData({ ...orderData, deliveryDate: e.target.value })}
                    InputLabelProps={{ shrink: true }}
                  />
                </Grid>
                <Grid item xs={12}>
                  <FormControl fullWidth>
                    <InputLabel>Status</InputLabel>
                    <Select
                      value={orderData.status}
                      label="Status"
                      onChange={(e) => setOrderData({ ...orderData, status: e.target.value })}
                    >
                      <MenuItem value="draft">Draft</MenuItem>
                      <MenuItem value="confirmed">Confirmed</MenuItem>
                      <MenuItem value="processing">Processing</MenuItem>
                      <MenuItem value="shipped">Shipped</MenuItem>
                      <MenuItem value="delivered">Delivered</MenuItem>
                    </Select>
                  </FormControl>
                </Grid>
              </Grid>
            </CardContent>
          </Card>
        </Grid>

        {/* Customer Details */}
        <Grid item xs={12} md={6}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Customer Details
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={12}>
                  <Autocomplete
                    options={customers}
                    disabled={walkIn}
                    getOptionLabel={(c) => `${c.business_name}${c.phone_number ? ` · ${c.phone_number}` : ''}`}
                    isOptionEqualToValue={(a, b) => a.id === b.id}
                    value={customers.find((c) => c.id === customerId) || null}
                    onChange={(_, c) => setCustomerId(c?.id ?? null)}
                    renderInput={(p) => (
                      <TextField
                        {...p}
                        label="Customer"
                        helperText="Search by name or phone. Add new customers under ERP → Customers."
                      />
                    )}
                  />
                </Grid>
                <Grid item xs={12}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        checked={walkIn}
                        onChange={(e) => {
                          setWalkIn(e.target.checked)
                          if (e.target.checked) setCustomerId(null)
                        }}
                      />
                    }
                    label="Walk-in sale (no customer account)"
                  />
                </Grid>
                {walkIn && (
                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="Walk-in name (optional)"
                      helperText="Kept in the order notes only"
                      value={orderData.walkInName}
                      onChange={(e) => setOrderData({ ...orderData, walkInName: e.target.value })}
                    />
                  </Grid>
                )}
              </Grid>
            </CardContent>
          </Card>
        </Grid>

        {/* Order Items */}
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                <Typography variant="h6">
                  Order Items
                </Typography>
                <FormControlLabel
                  sx={{ ml: 'auto', mr: 2 }}
                  control={<Switch checked={pricesIncludeGst} onChange={(e) => setPricesIncludeGst(e.target.checked)} />}
                  label={pricesIncludeGst ? 'Typed lines: prices include GST' : 'Typed lines: GST added on top'}
                />
                <Button
                  variant="outlined"
                  startIcon={<Add />}
                  onClick={addItem}
                >
                  Add Item
                </Button>
              </Box>
              
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Product Name</TableCell>
                      <TableCell align="right">Quantity</TableCell>
                      <TableCell align="right">Price</TableCell>
                      <TableCell align="right">GST bracket</TableCell>
                      <TableCell align="right">Taxable</TableCell>
                      <TableCell align="right">GST</TableCell>
                      <TableCell align="right">Total</TableCell>
                      <TableCell align="center">Action</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {items.map((item) => (
                      <TableRow key={item.id}>
                        <TableCell>
                          {/* freeSolo: the seller can pick from their own inventory or
                              type a name that is not in the catalogue (a free-text line). */}
                          <Autocomplete
                            freeSolo
                            fullWidth
                            size="small"
                            options={products}
                            value={item.productName}
                            filterOptions={(opts, state) => {
                              const q = state.inputValue.trim().toLowerCase()
                              if (!q) return opts.slice(0, 50)
                              return opts
                                .filter((p) => p.name?.toLowerCase().includes(q))
                                .slice(0, 50)
                            }}
                            getOptionLabel={(option) =>
                              typeof option === 'string' ? option : option.name ?? ''
                            }
                            isOptionEqualToValue={(option, value) =>
                              typeof option !== 'string' &&
                              option.id === (typeof value === 'string' ? '' : value?.id)
                            }
                            onChange={(_e, newValue) => {
                              if (typeof newValue === 'string') {
                                updateItem(item.id, { productId: null, productName: newValue })
                              } else {
                                selectProduct(item.id, newValue, item.productName)
                              }
                            }}
                            onInputChange={(_e, newInput, reason) => {
                              // Typing (not a programmatic reset) turns the line free-text
                              // until a product is picked.
                              if (reason === 'input') {
                                updateItem(item.id, { productId: null, productName: newInput })
                              }
                            }}
                            renderOption={(props, option) => (
                              <li {...props} key={option.id}>
                                <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                                  <Typography variant="body2">{option.name}</Typography>
                                  <Typography variant="caption" color="text.secondary">
                                    {option.price != null ? `₹${Number(option.price).toFixed(2)}` : 'No price set'}
                                    {option.unit ? ` · ${option.unit}` : ''}
                                    {option.stock_available != null ? ` · ${option.stock_available} in stock` : ''}
                                  </Typography>
                                </Box>
                              </li>
                            )}
                            renderInput={(params) => (
                              <TextField {...params} placeholder="Search or type a product" />
                            )}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <TextField
                            size="small"
                            type="number"
                            inputProps={{ min: 0, step: 'any' }}
                            value={item.quantity}
                            onChange={(e) => updateItem(item.id, {
                              quantity: e.target.value,
                              ...(item.autoPrice && item.productId ? { unitPrice: String(rateOf(item, e.target.value).price) } : {}),
                            })}
                            placeholder="0"
                            sx={{ width: 90 }}
                          />
                        </TableCell>
                        <TableCell align="right">
                          <TextField
                            size="small"
                            type="number"
                            inputProps={{ min: 0, step: 'any' }}
                            value={item.unitPrice}
                            onChange={(e) => updateItem(item.id, { unitPrice: e.target.value, autoPrice: false })}
                            placeholder="0.00"
                            sx={{ width: 110 }}
                          />
                          {item.autoPrice && item.productId && (() => {
                            const r = rateOf(item)
                            if (r.source === 'catalogue' && !r.nextSlab) return null
                            return (
                              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', textAlign: 'right', lineHeight: 1.3 }}>
                                {r.source !== 'catalogue' ? SOURCE_LABEL[r.source] : ''}
                                {r.nextSlab ? `${r.source !== 'catalogue' ? ' · ' : ''}₹${r.nextSlab.price} from ${r.nextSlab.minQuantity}` : ''}
                              </Typography>
                            )
                          })()}
                          <FormControlLabel
                            sx={{ display: 'flex', justifyContent: 'flex-end', mr: 0, '& .MuiFormControlLabel-label': { fontSize: 12 } }}
                            control={
                              <Checkbox
                                size="small"
                                checked={item.taxInclusive ?? pricesIncludeGst}
                                onChange={(e) => updateItem(item.id, { taxInclusive: e.target.checked })}
                              />
                            }
                            label="incl. GST"
                          />
                        </TableCell>
                        <TableCell align="right">
                          <Select
                            size="small"
                            value={item.taxRate == null ? '' : String(item.taxRate)}
                            displayEmpty
                            onChange={(e) =>
                              updateItem(item.id, {
                                taxRate: e.target.value === '' ? null : Number(e.target.value),
                              })
                            }
                            sx={{ width: 90 }}
                          >
                            <MenuItem value="">
                              <em>Not set</em>
                            </MenuItem>
                            {GST_RATES.map((rate) => (
                              <MenuItem key={rate} value={String(rate)}>
                                {rate}%
                              </MenuItem>
                            ))}
                          </Select>
                        </TableCell>
                        <TableCell align="right">
                          ₹{lineAmounts(item, item.taxInclusive ?? pricesIncludeGst).taxable.toFixed(2)}
                        </TableCell>
                        <TableCell align="right">
                          ₹{lineAmounts(item, item.taxInclusive ?? pricesIncludeGst).tax.toFixed(2)}
                        </TableCell>
                        <TableCell align="right">
                          ₹{lineAmounts(item, item.taxInclusive ?? pricesIncludeGst).total.toFixed(2)}
                        </TableCell>
                        <TableCell align="center">
                          <IconButton
                            size="small"
                            onClick={() => removeItem(item.id)}
                            disabled={items.length === 1}
                          >
                            <Delete />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </CardContent>
          </Card>
        </Grid>

        {/* Order Summary */}
        <Grid item xs={12} md={6} sx={{ ml: 'auto' }}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Order Summary
              </Typography>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <Typography>Taxable value:</Typography>
                <Typography>₹{subtotal.toFixed(2)}</Typography>
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <Typography>GST (per line bracket):</Typography>
                <Typography>₹{tax.toFixed(2)}</Typography>
              </Box>
              {missingRate && (
                <Typography variant="caption" color="warning.main" sx={{ display: 'block', mb: 1 }}>
                  Some lines have no GST rate set and are counted without tax.
                </Typography>
              )}
              <Box sx={{ display: 'flex', justifyContent: 'space-between', fontWeight: 'bold', borderTop: 1, pt: 1 }}>
                <Typography variant="h6">Total:</Typography>
                <Typography variant="h6">₹{total.toFixed(2)}</Typography>
              </Box>
            </CardContent>
          </Card>
        </Grid>

        {/* Notes */}
        <Grid item xs={12}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Notes
              </Typography>
              <TextField
                fullWidth
                multiline
                rows={3}
                value={orderData.notes}
                onChange={(e) => setOrderData({ ...orderData, notes: e.target.value })}
                placeholder="Additional notes or instructions..."
              />
            </CardContent>
          </Card>
        </Grid>

        {/* Actions */}
        <Grid item xs={12}>
          <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
            <Button
              variant="outlined"
              onClick={() => router.back()}
            >
              Cancel
            </Button>
            <Button
              variant="contained"
              onClick={handleSave}
              disabled={saving || (!walkIn && !customerId)}
            >
              {saving ? 'Saving…' : 'Save Order'}
            </Button>
          </Box>
        </Grid>
      </Grid>
    </Box>
  )
}