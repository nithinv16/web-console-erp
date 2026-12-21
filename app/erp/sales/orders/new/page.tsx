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
  Autocomplete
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
import toast from 'react-hot-toast'
import { newRequestId } from '@/lib/services/erp-rpc'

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
}

function lineTotal(item: OrderItem): number {
  const qty = parseFloat(item.quantity) || 0
  const price = parseFloat(item.unitPrice) || 0
  return Math.round(qty * price * 100) / 100
}

function lineTax(item: OrderItem): number {
  if (item.taxRate == null) return 0
  return Math.round(lineTotal(item) * item.taxRate) / 100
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
  const [orderData, setOrderData] = useState({
    customerName: '',
    customerEmail: '',
    orderNumber: '',
    orderDate: new Date().toISOString().split('T')[0],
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
  }, [items, orderData])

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

  // Choosing a product fills the name and, when the line has no price yet, the product's
  // price. A price the user already typed is left alone. Clearing the field or typing a
  // name that is not in the catalogue makes it a free-text line (productId null).
  const selectProduct = (id: string, product: ProductRow | null, typedName: string) => {
    if (!product) {
      updateItem(id, { productId: null, productName: typedName })
      return
    }
    const item = items.find((i) => i.id === id)
    const price = product.price != null ? String(product.price) : ''
    updateItem(id, {
      productId: product.id,
      productName: product.name,
      unitPrice: item && item.unitPrice.trim() !== '' ? item.unitPrice : price,
      taxRate: (product as any).tax_rate != null ? Number((product as any).tax_rate) : null,
    })
  }

  // Indicative only: the tax invoice is the GST document. Uses each line's own rate (the
  // product's, or the one chosen on the line) instead of a flat 18%.
  const subtotal = items.reduce((sum, item) => sum + lineTotal(item), 0)
  const tax = items.reduce((sum, item) => sum + lineTax(item), 0)
  const total = subtotal + tax
  const missingRate = items.some(
    (item) => item.productName.trim() && item.taxRate == null
  )

  // Persist through erp_create_sales_order (via the repository), which writes the header
  // and lines in one transaction and is offline-replayable. A line carries product_id
  // when a catalogue product was chosen from the suggestions, or goes across as a
  // description-only free-text line otherwise; the command supports both. There is no
  // customer picker yet, so the typed customer name/email is preserved in the notes
  // rather than fabricating a customers row and a broken foreign key.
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

    const customerLine = [orderData.customerName.trim(), orderData.customerEmail.trim()]
      .filter(Boolean)
      .join(' · ')
    const notes = [customerLine ? `Customer: ${customerLine}` : '', orderData.notes.trim()]
      .filter(Boolean)
      .join('\n')

    savingRef.current = true
    setSaving(true)
    try {
      const { order, queued } = await createSalesOrder({
        request_id: requestIdRef.current,
        seller_id: user.id,
        created_by: user.id,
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
      toast.error(error?.message || 'Failed to save the sales order')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  return (
    <Box sx={{ p: 3 }}>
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
                  <TextField
                    fullWidth
                    label="Customer Name"
                    value={orderData.customerName}
                    onChange={(e) => setOrderData({ ...orderData, customerName: e.target.value })}
                  />
                </Grid>
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    label="Customer Email"
                    type="email"
                    value={orderData.customerEmail}
                    onChange={(e) => setOrderData({ ...orderData, customerEmail: e.target.value })}
                  />
                </Grid>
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
                      <TableCell align="right">Unit Price</TableCell>
                      <TableCell align="right">GST %</TableCell>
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
                            onChange={(e) => updateItem(item.id, { quantity: e.target.value })}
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
                            onChange={(e) => updateItem(item.id, { unitPrice: e.target.value })}
                            placeholder="0.00"
                            sx={{ width: 110 }}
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
                          ₹{(lineTotal(item) + lineTax(item)).toFixed(2)}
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
                <Typography>Subtotal:</Typography>
                <Typography>₹{subtotal.toFixed(2)}</Typography>
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 1 }}>
                <Typography>GST (per line rate, indicative):</Typography>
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
              disabled={saving || !orderData.customerName}
            >
              {saving ? 'Saving…' : 'Save Order'}
            </Button>
          </Box>
        </Grid>
      </Grid>
    </Box>
  )
}