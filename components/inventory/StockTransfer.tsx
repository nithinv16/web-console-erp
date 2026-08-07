'use client'

import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Grid,
  Alert,
  CircularProgress,
  Autocomplete,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Typography,
  Box,
  Paper,
} from '@mui/material'
import { useForm, Controller } from 'react-hook-form'
import { InventoryService, StockTransferData } from '@/lib/services/inventory'
import { ProductService } from '@/lib/services/product'
import { WarehouseService } from '@/lib/services/warehouse'
import { createClient } from '@/lib/supabase'
import { Product, Warehouse } from '@/types/erp'
import toast from 'react-hot-toast'
import SwapHorizIcon from '@mui/icons-material/SwapHoriz'

interface StockTransferProps {
  open: boolean
  onClose: () => void
  companyId: string
  userId: string
  onSuccess?: () => void
  preselectedProductId?: string
  preselectedFromWarehouseId?: string
}

interface TransferFormData {
  product_id: string
  from_warehouse_id: string
  to_warehouse_id: string
  quantity: number
  notes?: string
  batch_number?: string
  serial_number?: string
  expiry_date?: string
}

export default function StockTransfer({
  open,
  onClose,
  companyId,
  userId,
  onSuccess,
  preselectedProductId,
  preselectedFromWarehouseId,
}: StockTransferProps) {
  const [loading, setLoading] = useState(false)
  const [products, setProducts] = useState<Product[]>([])
  const [warehouses, setWarehouses] = useState<Warehouse[]>([])
  const [loadingData, setLoadingData] = useState(true)
  const [sourceStock, setSourceStock] = useState<number | null>(null)
  const [destinationStock, setDestinationStock] = useState<number | null>(null)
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
  } = useForm<TransferFormData>({
    defaultValues: {
      product_id: preselectedProductId || '',
      from_warehouse_id: preselectedFromWarehouseId || '',
      to_warehouse_id: '',
      quantity: 0,
      notes: '',
      batch_number: '',
      serial_number: '',
      expiry_date: '',
    },
  })

  const watchedProductId = watch('product_id')
  const watchedFromWarehouseId = watch('from_warehouse_id')
  const watchedToWarehouseId = watch('to_warehouse_id')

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

  // Load stock levels when product and warehouses are selected
  useEffect(() => {
    const loadStockLevels = async () => {
      if (watchedProductId && watchedFromWarehouseId) {
        try {
          const sourceQty = await inventoryService.getAvailableQuantity(
            companyId,
            watchedProductId,
            watchedFromWarehouseId
          )
          setSourceStock(sourceQty)

          // Find and set selected product for tracking method
          const product = products.find(p => p.id === watchedProductId)
          setSelectedProduct(product || null)
        } catch (error) {
          console.error('Error loading source stock:', error)
          setSourceStock(null)
        }
      } else {
        setSourceStock(null)
        setSelectedProduct(null)
      }

      if (watchedProductId && watchedToWarehouseId) {
        try {
          const destQty = await inventoryService.getAvailableQuantity(
            companyId,
            watchedProductId,
            watchedToWarehouseId
          )
          setDestinationStock(destQty)
        } catch (error) {
          console.error('Error loading destination stock:', error)
          setDestinationStock(null)
        }
      } else {
        setDestinationStock(null)
      }
    }

    loadStockLevels()
  }, [watchedProductId, watchedFromWarehouseId, watchedToWarehouseId, companyId, products])

  const onSubmit = async (data: TransferFormData) => {
    try {
      setLoading(true)

      // Validate quantity
      if (data.quantity <= 0) {
        toast.error('Transfer quantity must be greater than zero')
        return
      }

      // Validate warehouses are different
      if (data.from_warehouse_id === data.to_warehouse_id) {
        toast.error('Source and destination warehouses must be different')
        return
      }

      // Validate sufficient stock
      if (sourceStock !== null && data.quantity > sourceStock) {
        toast.error(`Insufficient stock in source warehouse. Available: ${sourceStock}`)
        return
      }

      const transferData: StockTransferData = {
        product_id: data.product_id,
        from_warehouse_id: data.from_warehouse_id,
        to_warehouse_id: data.to_warehouse_id,
        quantity: data.quantity,
        notes: data.notes,
        batch_number: data.batch_number || undefined,
        serial_number: data.serial_number || undefined,
        expiry_date: data.expiry_date || undefined,
      }

      await inventoryService.recordStockTransfer(companyId, transferData, userId)

      toast.success('Stock transfer recorded successfully')
      reset()
      onSuccess?.()
      onClose()
    } catch (error: any) {
      console.error('Error recording stock transfer:', error)
      toast.error(error.message || 'Failed to record stock transfer')
    } finally {
      setLoading(false)
    }
  }

  const handleClose = () => {
    if (!loading) {
      reset()
      setSourceStock(null)
      setDestinationStock(null)
      setSelectedProduct(null)
      onClose()
    }
  }

  const getAvailableDestinationWarehouses = () => {
    return warehouses.filter(w => w.id !== watchedFromWarehouseId)
  }

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
      <DialogTitle>
        <Box display="flex" alignItems="center" gap={1}>
          <SwapHorizIcon />
          Stock Transfer Between Warehouses
        </Box>
      </DialogTitle>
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
                  Transfer stock from one warehouse to another. Both transactions will be recorded
                  automatically.
                </Alert>
              </Grid>

              <Grid item xs={12}>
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
                <Paper elevation={2} sx={{ p: 2, bgcolor: 'background.default' }}>
                  <Typography variant="subtitle2" gutterBottom color="primary">
                    Source Warehouse
                  </Typography>
                  <Controller
                    name="from_warehouse_id"
                    control={control}
                    rules={{ required: 'Source warehouse is required' }}
                    render={({ field }) => (
                      <FormControl fullWidth error={!!errors.from_warehouse_id}>
                        <InputLabel>From Warehouse *</InputLabel>
                        <Select
                          {...field}
                          label="From Warehouse *"
                          disabled={!!preselectedFromWarehouseId}
                        >
                          {warehouses.map((warehouse) => (
                            <MenuItem key={warehouse.id} value={warehouse.id}>
                              {warehouse.name}
                            </MenuItem>
                          ))}
                        </Select>
                        {errors.from_warehouse_id && (
                          <Typography variant="caption" color="error">
                            {errors.from_warehouse_id.message}
                          </Typography>
                        )}
                      </FormControl>
                    )}
                  />
                  {sourceStock !== null && (
                    <Alert severity="info" sx={{ mt: 2 }}>
                      Available: <strong>{sourceStock}</strong> units
                    </Alert>
                  )}
                </Paper>
              </Grid>

              <Grid item xs={12} md={6}>
                <Paper elevation={2} sx={{ p: 2, bgcolor: 'background.default' }}>
                  <Typography variant="subtitle2" gutterBottom color="secondary">
                    Destination Warehouse
                  </Typography>
                  <Controller
                    name="to_warehouse_id"
                    control={control}
                    rules={{ required: 'Destination warehouse is required' }}
                    render={({ field }) => (
                      <FormControl fullWidth error={!!errors.to_warehouse_id}>
                        <InputLabel>To Warehouse *</InputLabel>
                        <Select {...field} label="To Warehouse *">
                          {getAvailableDestinationWarehouses().map((warehouse) => (
                            <MenuItem key={warehouse.id} value={warehouse.id}>
                              {warehouse.name}
                            </MenuItem>
                          ))}
                        </Select>
                        {errors.to_warehouse_id && (
                          <Typography variant="caption" color="error">
                            {errors.to_warehouse_id.message}
                          </Typography>
                        )}
                      </FormControl>
                    )}
                  />
                  {destinationStock !== null && (
                    <Alert severity="info" sx={{ mt: 2 }}>
                      Current: <strong>{destinationStock}</strong> units
                    </Alert>
                  )}
                </Paper>
              </Grid>

              <Grid item xs={12} md={6}>
                <Controller
                  name="quantity"
                  control={control}
                  rules={{
                    required: 'Quantity is required',
                    min: { value: 1, message: 'Quantity must be at least 1' },
                  }}
                  render={({ field }) => (
                    <TextField
                      {...field}
                      label="Transfer Quantity"
                      type="number"
                      fullWidth
                      required
                      error={!!errors.quantity}
                      helperText={errors.quantity?.message || 'Number of units to transfer'}
                      onChange={(e) => field.onChange(parseFloat(e.target.value))}
                      inputProps={{ min: 1, step: 1 }}
                    />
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
                      label="Transfer Notes"
                      fullWidth
                      multiline
                      rows={3}
                      helperText="Additional details about this transfer"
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
            startIcon={loading ? <CircularProgress size={20} /> : <SwapHorizIcon />}
          >
            {loading ? 'Transferring...' : 'Transfer Stock'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
