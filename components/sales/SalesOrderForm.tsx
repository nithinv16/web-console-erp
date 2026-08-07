'use client'

import React, { useState, useEffect } from 'react'
import {
  Box,
  Button,
  TextField,
  Grid,
  Typography,
  Paper,
  Autocomplete,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Alert,
  CircularProgress,
  Divider,
} from '@mui/material'
import { Add as AddIcon, Delete as DeleteIcon } from '@mui/icons-material'
import { useForm, Controller, useFieldArray } from 'react-hook-form'
import { Customer, Product, Warehouse } from '@/types/erp'
import { CreateSalesOrderData } from '@/lib/services/sales-order'
import { formatCurrency } from '@/lib/utils/formatting'

interface SalesOrderFormProps {
  onSubmit: (data: CreateSalesOrderData) => Promise<void>
  onCancel: () => void
  customers: Customer[]
  products: Product[]
  warehouses: Warehouse[]
  loading?: boolean
}

interface OrderItem {
  product_id: string
  product?: Product
  description?: string
  quantity: number
  unit_price: number
  discount_percentage: number
  tax_rate: number
}

interface FormData {
  customer_id: string
  warehouse_id: string
  order_date: string
  delivery_date: string
  shipping_street: string
  shipping_city: string
  shipping_state: string
  shipping_postal_code: string
  shipping_country: string
  items: OrderItem[]
  notes: string
}

export default function SalesOrderForm({
  onSubmit,
  onCancel,
  customers,
  products,
  warehouses,
  loading = false,
}: SalesOrderFormProps) {
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FormData>({
    defaultValues: {
      customer_id: '',
      warehouse_id: '',
      order_date: new Date().toISOString().split('T')[0],
      delivery_date: '',
      shipping_street: '',
      shipping_city: '',
      shipping_state: '',
      shipping_postal_code: '',
      shipping_country: 'India',
      items: [
        {
          product_id: '',
          description: '',
          quantity: 1,
          unit_price: 0,
          discount_percentage: 0,
          tax_rate: 18,
        },
      ],
      notes: '',
    },
  })

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'items',
  })

  const items = watch('items')

  // Calculate totals
  const calculateItemTotal = (item: OrderItem) => {
    const subtotal = item.quantity * item.unit_price
    const discount = subtotal * (item.discount_percentage / 100)
    const taxableAmount = subtotal - discount
    const tax = taxableAmount * (item.tax_rate / 100)
    return taxableAmount + tax
  }

  const calculateOrderTotals = () => {
    let subtotal = 0
    let discountAmount = 0
    let taxAmount = 0

    items.forEach((item) => {
      const itemSubtotal = item.quantity * item.unit_price
      const itemDiscount = itemSubtotal * (item.discount_percentage / 100)
      const itemTaxableAmount = itemSubtotal - itemDiscount
      const itemTax = itemTaxableAmount * (item.tax_rate / 100)

      subtotal += itemSubtotal
      discountAmount += itemDiscount
      taxAmount += itemTax
    })

    const total = subtotal - discountAmount + taxAmount

    return { subtotal, discountAmount, taxAmount, total }
  }

  const totals = calculateOrderTotals()

  // Auto-fill customer address
  useEffect(() => {
    if (selectedCustomer?.address) {
      setValue('shipping_street', selectedCustomer.address.street || '')
      setValue('shipping_city', selectedCustomer.address.city || '')
      setValue('shipping_state', selectedCustomer.address.state || '')
      setValue('shipping_postal_code', selectedCustomer.address.postal_code || '')
      setValue('shipping_country', selectedCustomer.address.country || 'India')
    }
  }, [selectedCustomer, setValue])

  const handleProductSelect = (index: number, product: Product | null) => {
    if (product) {
      setValue(`items.${index}.product_id`, product.id)
      setValue(`items.${index}.description`, product.name)
      setValue(`items.${index}.unit_price`, product.selling_price)
      setValue(`items.${index}.tax_rate`, product.tax_rate)
    }
  }

  const handleFormSubmit = async (data: FormData) => {
    try {
      setError(null)
      setSubmitting(true)

      // Validate items
      if (data.items.length === 0) {
        setError('Please add at least one item')
        return
      }

      for (const item of data.items) {
        if (!item.product_id) {
          setError('Please select a product for all items')
          return
        }
        if (item.quantity <= 0) {
          setError('Quantity must be greater than 0')
          return
        }
        if (item.unit_price <= 0) {
          setError('Unit price must be greater than 0')
          return
        }
      }

      const orderData: CreateSalesOrderData = {
        customer_id: data.customer_id,
        warehouse_id: data.warehouse_id,
        order_date: data.order_date,
        delivery_date: data.delivery_date || undefined,
        shipping_address: {
          street: data.shipping_street,
          city: data.shipping_city,
          state: data.shipping_state,
          postal_code: data.shipping_postal_code,
          country: data.shipping_country,
        },
        items: data.items.map((item) => ({
          product_id: item.product_id,
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unit_price,
          discount_percentage: item.discount_percentage,
          tax_rate: item.tax_rate,
        })),
        notes: data.notes || undefined,
      }

      await onSubmit(orderData)
    } catch (err: any) {
      setError(err.message || 'Failed to create sales order')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    )
  }

  return (
    <Box component="form" onSubmit={handleSubmit(handleFormSubmit)}>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          Order Information
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} md={6}>
            <Controller
              name="customer_id"
              control={control}
              rules={{ required: 'Customer is required' }}
              render={({ field }) => (
                <Autocomplete
                  options={customers}
                  getOptionLabel={(option) =>
                    `${option.name} (${option.customer_code})`
                  }
                  value={customers.find((c) => c.id === field.value) || null}
                  onChange={(_, value) => {
                    field.onChange(value?.id || '')
                    setSelectedCustomer(value)
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Customer"
                      required
                      error={!!errors.customer_id}
                      helperText={errors.customer_id?.message}
                    />
                  )}
                />
              )}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <Controller
              name="warehouse_id"
              control={control}
              rules={{ required: 'Warehouse is required' }}
              render={({ field }) => (
                <Autocomplete
                  options={warehouses}
                  getOptionLabel={(option) => `${option.name} (${option.code})`}
                  value={warehouses.find((w) => w.id === field.value) || null}
                  onChange={(_, value) => field.onChange(value?.id || '')}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Warehouse"
                      required
                      error={!!errors.warehouse_id}
                      helperText={errors.warehouse_id?.message}
                    />
                  )}
                />
              )}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <Controller
              name="order_date"
              control={control}
              rules={{ required: 'Order date is required' }}
              render={({ field }) => (
                <TextField
                  {...field}
                  label="Order Date"
                  type="date"
                  fullWidth
                  required
                  InputLabelProps={{ shrink: true }}
                  error={!!errors.order_date}
                  helperText={errors.order_date?.message}
                />
              )}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <Controller
              name="delivery_date"
              control={control}
              render={({ field }) => (
                <TextField
                  {...field}
                  label="Expected Delivery Date"
                  type="date"
                  fullWidth
                  InputLabelProps={{ shrink: true }}
                />
              )}
            />
          </Grid>
        </Grid>
      </Paper>

      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          Shipping Address
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={12}>
            <Controller
              name="shipping_street"
              control={control}
              rules={{ required: 'Street address is required' }}
              render={({ field }) => (
                <TextField
                  {...field}
                  label="Street Address"
                  fullWidth
                  required
                  error={!!errors.shipping_street}
                  helperText={errors.shipping_street?.message}
                />
              )}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <Controller
              name="shipping_city"
              control={control}
              rules={{ required: 'City is required' }}
              render={({ field }) => (
                <TextField
                  {...field}
                  label="City"
                  fullWidth
                  required
                  error={!!errors.shipping_city}
                  helperText={errors.shipping_city?.message}
                />
              )}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <Controller
              name="shipping_state"
              control={control}
              rules={{ required: 'State is required' }}
              render={({ field }) => (
                <TextField
                  {...field}
                  label="State"
                  fullWidth
                  required
                  error={!!errors.shipping_state}
                  helperText={errors.shipping_state?.message}
                />
              )}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <Controller
              name="shipping_postal_code"
              control={control}
              rules={{ required: 'Postal code is required' }}
              render={({ field }) => (
                <TextField
                  {...field}
                  label="Postal Code"
                  fullWidth
                  required
                  error={!!errors.shipping_postal_code}
                  helperText={errors.shipping_postal_code?.message}
                />
              )}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <Controller
              name="shipping_country"
              control={control}
              rules={{ required: 'Country is required' }}
              render={({ field }) => (
                <TextField
                  {...field}
                  label="Country"
                  fullWidth
                  required
                  error={!!errors.shipping_country}
                  helperText={errors.shipping_country?.message}
                />
              )}
            />
          </Grid>
        </Grid>
      </Paper>

      <Paper sx={{ p: 3, mb: 3 }}>
        <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
          <Typography variant="h6">Order Items</Typography>
          <Button
            startIcon={<AddIcon />}
            onClick={() =>
              append({
                product_id: '',
                description: '',
                quantity: 1,
                unit_price: 0,
                discount_percentage: 0,
                tax_rate: 18,
              })
            }
          >
            Add Item
          </Button>
        </Box>

        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Product</TableCell>
                <TableCell>Description</TableCell>
                <TableCell align="right">Quantity</TableCell>
                <TableCell align="right">Unit Price</TableCell>
                <TableCell align="right">Discount %</TableCell>
                <TableCell align="right">Tax %</TableCell>
                <TableCell align="right">Total</TableCell>
                <TableCell align="center">Action</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {fields.map((field, index) => (
                <TableRow key={field.id}>
                  <TableCell>
                    <Controller
                      name={`items.${index}.product_id`}
                      control={control}
                      render={({ field }) => (
                        <Autocomplete
                          options={products}
                          getOptionLabel={(option) =>
                            `${option.name} (${option.sku})`
                          }
                          value={
                            products.find((p) => p.id === field.value) || null
                          }
                          onChange={(_, value) => handleProductSelect(index, value)}
                          renderInput={(params) => (
                            <TextField
                              {...params}
                              size="small"
                              placeholder="Select product"
                              sx={{ minWidth: 200 }}
                            />
                          )}
                        />
                      )}
                    />
                  </TableCell>
                  <TableCell>
                    <Controller
                      name={`items.${index}.description`}
                      control={control}
                      render={({ field }) => (
                        <TextField {...field} size="small" sx={{ minWidth: 150 }} />
                      )}
                    />
                  </TableCell>
                  <TableCell>
                    <Controller
                      name={`items.${index}.quantity`}
                      control={control}
                      render={({ field }) => (
                        <TextField
                          {...field}
                          type="number"
                          size="small"
                          inputProps={{ min: 1, step: 1 }}
                          sx={{ width: 80 }}
                        />
                      )}
                    />
                  </TableCell>
                  <TableCell>
                    <Controller
                      name={`items.${index}.unit_price`}
                      control={control}
                      render={({ field }) => (
                        <TextField
                          {...field}
                          type="number"
                          size="small"
                          inputProps={{ min: 0, step: 0.01 }}
                          sx={{ width: 100 }}
                        />
                      )}
                    />
                  </TableCell>
                  <TableCell>
                    <Controller
                      name={`items.${index}.discount_percentage`}
                      control={control}
                      render={({ field }) => (
                        <TextField
                          {...field}
                          type="number"
                          size="small"
                          inputProps={{ min: 0, max: 100, step: 0.01 }}
                          sx={{ width: 80 }}
                        />
                      )}
                    />
                  </TableCell>
                  <TableCell>
                    <Controller
                      name={`items.${index}.tax_rate`}
                      control={control}
                      render={({ field }) => (
                        <TextField
                          {...field}
                          type="number"
                          size="small"
                          inputProps={{ min: 0, max: 100, step: 0.01 }}
                          sx={{ width: 80 }}
                        />
                      )}
                    />
                  </TableCell>
                  <TableCell align="right">
                    {formatCurrency(calculateItemTotal(items[index]))}
                  </TableCell>
                  <TableCell align="center">
                    <IconButton
                      size="small"
                      onClick={() => remove(index)}
                      disabled={fields.length === 1}
                    >
                      <DeleteIcon />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>

        <Divider sx={{ my: 2 }} />

        <Box display="flex" justifyContent="flex-end">
          <Box sx={{ minWidth: 300 }}>
            <Box display="flex" justifyContent="space-between" mb={1}>
              <Typography>Subtotal:</Typography>
              <Typography>{formatCurrency(totals.subtotal)}</Typography>
            </Box>
            <Box display="flex" justifyContent="space-between" mb={1}>
              <Typography>Discount:</Typography>
              <Typography>-{formatCurrency(totals.discountAmount)}</Typography>
            </Box>
            <Box display="flex" justifyContent="space-between" mb={1}>
              <Typography>Tax:</Typography>
              <Typography>{formatCurrency(totals.taxAmount)}</Typography>
            </Box>
            <Divider sx={{ my: 1 }} />
            <Box display="flex" justifyContent="space-between">
              <Typography variant="h6">Total:</Typography>
              <Typography variant="h6">{formatCurrency(totals.total)}</Typography>
            </Box>
          </Box>
        </Box>
      </Paper>

      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          Additional Notes
        </Typography>
        <Controller
          name="notes"
          control={control}
          render={({ field }) => (
            <TextField
              {...field}
              multiline
              rows={3}
              fullWidth
              placeholder="Enter any additional notes or instructions"
            />
          )}
        />
      </Paper>

      <Box display="flex" justifyContent="flex-end" gap={2}>
        <Button onClick={onCancel} disabled={submitting}>
          Cancel
        </Button>
        <Button
          type="submit"
          variant="contained"
          disabled={submitting}
          startIcon={submitting && <CircularProgress size={20} />}
        >
          {submitting ? 'Creating...' : 'Create Sales Order'}
        </Button>
      </Box>
    </Box>
  )
}
