'use client'

import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  MenuItem,
  Grid,
  Alert,
  CircularProgress,
  Autocomplete,
  FormControl,
  InputLabel,
  Select,
  Typography,
  Box,
} from '@mui/material'
import { useForm, Controller } from 'react-hook-form'
import { InventoryService, StockAdjustmentData } from '@/lib/services/inventory'
import { ProductService } from '@/lib/services/product'
import { WarehouseService } from '@/lib/services/warehouse'
import { createClient } from '@/lib/supabase'
import { Product, Warehouse } from '@/types/erp'
import toast from 'react-hot-toast'

interface StockAdjustmentProps {
  open: boolean
  onClose: () => void
  companyId: string
  userId: string
  onSuccess?: () => void
  preselectedProductId?: string
  preselectedWarehouseId?: string
}

interface AdjustmentFormData {
  product_id: string
  warehouse_id: string
  quantity: number
  reason_code: string
  notes?: string
  batch_number?: string
  serial_number?: string
  expiry_date?: string
}

const REASON_CODES = [
  { value: 'damaged', label: 'Damaged Goods' },
  { value: 'expired', label: 'Expired Products' },
  { value: 'theft', label: 'Theft/Loss' },
  { value: 'found', label: 'Found Items' },
  { value: 'cycle_count', label: 'Cycle Count Adjustment' },
  { value: 'return', label: 'Customer Return' },
  { value: 'quality_issue', label: 'Quality Issue' },
  { value: 'system_error', label: 'System Error Correction' },
  { value: 'other', label: 'Other' },
]

export default function StockAdjustment({
  open,
  onClose,
  companyId,
  userId,
  onSuccess,
  preselectedProductId,
  preselectedWarehouseId,
}: StockAdjustmentProps) {
  const [loading, setLoading] = useState(false)
  const [products, setProducts] = useState<Product[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [loadingData, setLoadingData] = useState(true)
  const [currentStock, setCurrentStock] = useState<number | null>(null)
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)

  const supabase = createClient()
  const inventoryService = new InventoryService(supabase)
  const productService = new ProductService(supabase)
  const warehouseService = new WarehouseService()

  const {
    control,
    handleSubmit,
    formState: { errors },
    reset,
    watch,
    setValue,
  } = useForm<AdjustmentFormData>({
    defaultValues: {
      product_id: preselectedProductId || '',
      warehouse_id: preselectedWarehouseId || '',
      quantity: 0,
      reason_code: '',
      notes: '',
      batch_number: '',
      serial_number: '',
      expiry_date: '',
    },
  })

  const watchedProductId = watch('product_id')
  const watchedWarehouseId = watch('warehouse_id')

  // Load products and warehouses
  useEffect(() => {
    const loadData = async () => {
      try {
        setLoadingData(true)

        const [productsResult, warehousesData] = await Promise.all([
          productService.getProducts({ company_id: companyId, status: 'active' }),
          warehouseService.getActiveByCompany(companyId),
        ])

        setProducts(productsResult.products)
        setWarehouses(warehousesData as any)
      } catch (error) {
        console.error('Error loading data:', error)
        toast.error('Failed to load products and warehouses')
      } finally {
        setLoadingData(false)
      }
    }

    if (open) {
      loadData()
    }
  }, [open, companyId])

  // Load current stock when product and warehouse are selected
  useEffect(() => {
    const loadCurrentStock = async () => {
      if (watchedProductId && watchedWarehouseId) {
        try {
          const quantity = await inventoryService.getAvailableQuantity(
            companyId,
            watchedProductId,
            watchedWarehouseId
          )
          setCurrentStock(quantity)

          // Find and set selected product for tracking method
          const product = products.find(p => p.id === watchedProductId)
          setSelectedProduct(product || null)
        } catch (error) {
          console.error('Error loading current stock:', error)
          setCurrentStock(null)
        }
      } else {
        setCurrentStock(null)
        setSelectedProduct(null)
      }
    }

    loadCurrentStock()
  }, [watchedProductId, watchedWarehouseId, companyId, products])

  const onSubmit = async (data: AdjustmentFormData) => {
    try {
      setLoading(true)

      // Validate that quantity is not zero
      if (data.quantity === 0) {
        toast.error('Adjustment quantity cannot be zero')
        return
      }

      // Validate negative adjustment doesn't exceed current stock
      if (data.quantity < 0 && currentStock !== null) {
        if (Math.abs(data.quantity) > currentStock) {
          toast.error(`Cannot adjust by ${data.quantity}. Current stock is only ${currentStock}`)
          return
        }
      }

      const adjustmentData: StockAdjustmentData = {
        product_id: data.product_id,
        warehouse_id: data.warehouse_id,
        quantity: data.quantity,
        reason_code: data.reason_code,
        notes: data.notes,
        batch_number: data.batch_number || undefined,
        serial_number: data.serial_number || undefined,
        expiry_date: data.expiry_date || undefined,
      }

      await inventoryService.recordStockAdjustment(companyId, adjustmentData, userId)

      toast.success('Stock adjustment recorded successfully')
      reset()
      onSuccess?.()
      onClose()
    } catch (error: any) {
      console.error('Error recording stock adjustment:', error)
      toast.error(error.message || 'Failed to record stock adjustment')
    } finally {
      setLoading(false)
    }
  }

  const handleClose = () => {
    if (!loading) {
      reset()
      setCurrentStock(null)
      setSelectedProduct(null)
      onClose()
    }
  }

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
      <DialogTitle>Stock Adjustment</DialogTitle>
      <form onSubmit={handleSubmit(onSubmit)}>
        <DialogContent>
          {loadingData ? (
            <Box display="flex" justifyContent="center" p={3}>
              <CircularProgress />
            </Box>
          ) : (
            <Grid container spacing={3}>
              <Grid item xs={12}>
                <Alert severity="info">
                  Enter a positive number to increase stock or a negative number to decrease stock.
                  All adjustments require a reason code.
                </Alert>
              </Grid>

              <Grid item xs={12} md={6}>
                <Controller
                  name="product_id"
                  control={control}
                  rules={{ required: 'Product is required' }}
                  render={({ field }) => (
                    <Autocomplete
                      {...field}
                      options={products}
                      getOptionLabel={(option) =>
                        typeof option === 'string'
                          ? products.find(p => p.id === option)?.name || ''
                          : `${option.sku} - ${option.name}`
                      }
                      value={products.find(p => p.id === field.value) || null}
                      onChange={(_, value) => field.onChange(value?.id || '')}
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          label="Product"
                          error={!!errors.product_id}
                          helperText={errors.product_id?.message}
                          required
                        />
                      )}
                      disabled={!!preselectedProductId}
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
                    <FormControl fullWidth error={!!errors.warehouse_id}>
                      <InputLabel>Warehouse *</InputLabel>
                      <Select {...field} label="Warehouse *" disabled={!!preselectedWarehouseId}>
                        {warehouses.map((warehouse) => (
                          <MenuItem key={warehouse.id} value={warehouse.id}>
                            {warehouse.name}
                          </MenuItem>
                        ))}
                      </Select>
                      {errors.warehouse_id && (
                        <Typography variant="caption" color="error">
                          {errors.warehouse_id.message}
                        </Typography>
                      )}
                    </FormControl>
                  )}
                />
              </Grid>

              {currentStock !== null && (
                <Grid item xs={12}>
                  <Alert severity="info">
                    Current Available Stock: <strong>{currentStock}</strong> units
                  </Alert>
                </Grid>
              )}

              <Grid item xs={12} md={6}>
                <Controller
                  name="quantity"
                  control={control}
                  rules={{
                    required: 'Quantity is required',
                    validate: (value) => value !== 0 || 'Quantity cannot be zero',
                  }}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Adjustment Quantity"
                      type="number"
                      fullWidth
                      required
                      error={!!errors.quantity}
                      helperText={
                        errors.quantity?.message ||
                        'Positive to increase, negative to decrease'
                      }
                      onChange={(e) => field.onChange(parseFloat(e.target.value))}
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} md={6}>
                <Controller
                  name="reason_code"
                  control={control}
                  rules={{ required: 'Reason code is required' }}
                  render={({ field }) => (
                    <FormControl fullWidth error={!!errors.reason_code}>
                      <InputLabel>Reason Code *</InputLabel>
                      <Select {...field} label="Reason Code *">
                        {REASON_CODES.map((reason) => (
                          <MenuItem key={reason.value} value={reason.value}>
                            {reason.label}
                          </MenuItem>
                        ))}
                      </Select>
                      {errors.reason_code && (
                        <Typography variant="caption" color="error">
                          {errors.reason_code.message}
                        </Typography>
                      )}
                    </FormControl>
                  )}
                />
              </Grid>

              {selectedProduct?.tracking_method === 'batch' && (
                <Grid item xs={12} md={6}>
                  <Controller
                    name="batch_number"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Batch Number"
                        fullWidth
                        helperText="Optional: Specify batch number for tracking"
                      />
                    )}
                  />
                </Grid>
              )}

              {selectedProduct?.tracking_method === 'serial' && (
                <Grid item xs={12} md={6}>
                  <Controller
                    name="serial_number"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Serial Number"
                        fullWidth
                        helperText="Optional: Specify serial number for tracking"
                      />
                    )}
                  />
                </Grid>
              )}

              {selectedProduct?.tracking_method === 'expiry' && (
                <Grid item xs={12} md={6}>
                  <Controller
                    name="expiry_date"
                    control={control}
                    render={({ field }) => (
                      <TextField
                        {...field}
                        label="Expiry Date"
                        type="date"
                        fullWidth
                        InputLabelProps={{ shrink: true }}
                        helperText="Optional: Specify expiry date for tracking"
                      />
                    )}
                  />
                </Grid>
              )}

              <Grid item xs={12}>
                <Controller
                  name="notes"
                  control={control}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Notes"
                      fullWidth
                      multiline
                      rows={3}
                      helperText="Additional details about this adjustment"
                    />
                  )}
                />
              </Grid>
            </Grid>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            disabled={loading || loadingData}
            startIcon={loading && <CircularProgress size={20} />}
          >
            {loading ? 'Recording...' : 'Record Adjustment'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
