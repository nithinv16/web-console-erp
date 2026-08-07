'use client'

import React, { useState, useEffect } from 'react'
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  TextField,
  Grid,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Autocomplete,
  Typography,
  Box,
  Chip,
  Alert,
  Tabs,
  Tab,
} from '@mui/material'
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  ContentCopy as CopyIcon,
  Save as SaveIcon,
  Close as CloseIcon,
} from '@mui/icons-material'
import { useForm, Controller, useFieldArray } from 'react-hook-form'
import toast from 'react-hot-toast'
import { BOMService, BOMItem, BOMCostBreakdown } from '@/lib/services/bom'
import { ProductService } from '@/lib/services/product'
import { createClient } from '@/lib/supabase'

interface BOMFormProps {
  open: boolean
  onClose: () => void
  companyId: string
  productId?: string
  onSuccess?: () => void
  mode?: 'create' | 'edit' | 'copy'
  existingBOM?: BOMItem[]
}

interface BOMFormData {
  product_id: string
  effective_date: string
  items: Array<{
    component_product_id: string
    quantity_required: number
    unit_cost?: number
    waste_percentage: number
    is_optional: boolean
    notes?: string
  }>
}

interface Product {
  id: string
  sku: string
  name: string
  unit_of_measure: string
  cost_price: number
}

interface TabPanelProps {
  children?: React.ReactNode
  index: number
  value: number
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props
  return (
    <div
      role="tabpanel"
      hidden={value !== index}
      id={`bom-tabpanel-${index}`}
      aria-labelledby={`bom-tab-${index}`}
      {...other}
    >
      {value === index && <Box sx={{ py: 3 }}>{children}</Box>}
    </div>
  )
}

export default function BOMForm({
  open,
  onClose,
  companyId,
  productId,
  onSuccess,
  mode = 'create',
  existingBOM = [],
}: BOMFormProps) {
  const supabase = createClient()
  const bomService = new BOMService(supabase)
  const productService = new ProductService(supabase)

  const [loading, setLoading] = useState(false)
  const [products, setProducts] = useState<Product[]>([])
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [costBreakdown, setCostBreakdown] = useState<BOMCostBreakdown | null>(null)
  const [tabValue, setTabValue] = useState(0)

  const {
    control,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<BOMFormData>({
    defaultValues: {
      product_id: productId || '',
      effective_date: new Date().toISOString().split('T')[0],
      items: existingBOM.length > 0
        ? existingBOM.map((item) => ({
            component_product_id: item.component_product_id,
            quantity_required: item.quantity_required,
            unit_cost: item.unit_cost,
            waste_percentage: item.waste_percentage,
            is_optional: item.is_optional,
            notes: item.notes,
          }))
        : [
            {
              component_product_id: '',
              quantity_required: 1,
              unit_cost: 0,
              waste_percentage: 0,
              is_optional: false,
              notes: '',
            },
          ],
    },
  })

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'items',
  })

  const watchItems = watch('items')

  // Load products
  useEffect(() => {
    loadProducts()
  }, [companyId])

  // Load selected product details
  useEffect(() => {
    const productId = watch('product_id')
    if (productId) {
      const product = products.find((p) => p.id === productId)
      setSelectedProduct(product || null)
    }
  }, [watch('product_id'), products])

  // Calculate cost breakdown when items change
  useEffect(() => {
    calculateCost()
  }, [watchItems])

  const loadProducts = async () => {
    try {
      const { products: data } = await productService.getProducts(
        { company_id: companyId, status: 'active' },
        { limit: 1000 }
      )
      setProducts(
        data.map((p) => ({
          id: p.id,
          sku: p.sku,
          name: p.name,
          unit_of_measure: p.unit_of_measure,
          cost_price: p.cost_price,
        }))
      )
    } catch (error) {
      console.error('Failed to load products:', error)
      toast.error('Failed to load products')
    }
  }

  const calculateCost = () => {
    const items = watchItems.map((item) => {
      const product = products.find((p) => p.id === item.component_product_id)
      return {
        ...item,
        component: product
          ? {
              id: product.id,
              sku: product.sku,
              name: product.name,
              unit_of_measure: product.unit_of_measure,
              cost_price: product.cost_price,
            }
          : undefined,
      } as BOMItem
    })

    const breakdown = bomService.calculateBOMCost(items)
    setCostBreakdown(breakdown)
  }

  const onSubmit = async (data: BOMFormData) => {
    if (!data.product_id) {
      toast.error('Please select a product')
      return
    }

    if (data.items.length === 0) {
      toast.error('Please add at least one component')
      return
    }

    // Validate all items have components selected
    const invalidItems = data.items.filter((item) => !item.component_product_id)
    if (invalidItems.length > 0) {
      toast.error('Please select components for all items')
      return
    }

    setLoading(true)
    try {
      await bomService.createBOM(
        companyId,
        data.product_id,
        data.items,
        data.effective_date
      )

      toast.success('BOM saved successfully')
      onSuccess?.()
      handleClose()
    } catch (error: any) {
      console.error('Failed to save BOM:', error)
      toast.error(error.message || 'Failed to save BOM')
    } finally {
      setLoading(false)
    }
  }

  const handleClose = () => {
    reset()
    setCostBreakdown(null)
    setTabValue(0)
    onClose()
  }

  const handleAddItem = () => {
    append({
      component_product_id: '',
      quantity_required: 1,
      unit_cost: 0,
      waste_percentage: 0,
      is_optional: false,
      notes: '',
    })
  }

  const handleRemoveItem = (index: number) => {
    remove(index)
  }

  const handleComponentChange = (index: number, productId: string) => {
    const product = products.find((p) => p.id === productId)
    if (product) {
      setValue(`items.${index}.component_product_id`, productId)
      setValue(`items.${index}.unit_cost`, product.cost_price)
    }
  }

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="lg" fullWidth>
      <DialogTitle>
        <Box display="flex" justifyContent="space-between" alignItems="center">
          <Typography variant="h6">
            {mode === 'create' && 'Create Bill of Materials'}
            {mode === 'edit' && 'Edit Bill of Materials'}
            {mode === 'copy' && 'Copy Bill of Materials'}
          </Typography>
          <IconButton onClick={handleClose} size="small">
            <CloseIcon />
          </IconButton>
        </Box>
      </DialogTitle>

      <form onSubmit={handleSubmit(onSubmit)}>
        <DialogContent dividers>
          <Grid container spacing={3}>
            {/* Product Selection */}
            <Grid item xs={12} md={8}>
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
                        ? products.find((p) => p.id === option)?.name || ''
                        : `${option.sku} - ${option.name}`
                    }
                    value={products.find((p) => p.id === field.value) || null}
                    onChange={(_, value) => field.onChange(value?.id || '')}
                    disabled={mode === 'edit' || !!productId}
                    renderInput={(params) => (
                      <TextField
                        {...params}
                        label="Product"
                        required
                        error={!!errors.product_id}
                        helperText={errors.product_id?.message}
                      />
                    )}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} md={4}>
              <Controller
                name="effective_date"
                control={control}
                rules={{ required: 'Effective date is required' }}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Effective Date"
                    type="date"
                    fullWidth
                    required
                    InputLabelProps={{ shrink: true }}
                    error={!!errors.effective_date}
                    helperText={errors.effective_date?.message}
                  />
                )}
              />
            </Grid>

            {/* Product Info */}
            {selectedProduct && (
              <Grid item xs={12}>
                <Alert severity="info">
                  <Typography variant="body2">
                    <strong>Product:</strong> {selectedProduct.sku} - {selectedProduct.name}
                    <br />
                    <strong>Unit:</strong> {selectedProduct.unit_of_measure}
                    <br />
                    <strong>Cost Price:</strong> ₹{selectedProduct.cost_price.toFixed(2)}
                  </Typography>
                </Alert>
              </Grid>
            )}

            {/* Tabs */}
            <Grid item xs={12}>
              <Tabs value={tabValue} onChange={(_, v) => setTabValue(v)}>
                <Tab label="Components" />
                <Tab label="Cost Breakdown" />
              </Tabs>
            </Grid>

            {/* Components Tab */}
            <Grid item xs={12}>
              <TabPanel value={tabValue} index={0}>
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell width="30%">Component</TableCell>
                        <TableCell width="12%">Quantity</TableCell>
                        <TableCell width="12%">Unit Cost</TableCell>
                        <TableCell width="12%">Waste %</TableCell>
                        <TableCell width="10%">Optional</TableCell>
                        <TableCell width="18%">Notes</TableCell>
                        <TableCell width="6%">Actions</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {fields.map((field, index) => (
                        <TableRow key={field.id}>
                          <TableCell>
                            <Controller
                              name={`items.${index}.component_product_id`}
                              control={control}
                              rules={{ required: 'Component is required' }}
                              render={({ field }) => (
                                <Autocomplete
                                  {...field}
                                  options={products.filter(
                                    (p) => p.id !== watch('product_id')
                                  )}
                                  getOptionLabel={(option) =>
                                    typeof option === 'string'
                                      ? products.find((p) => p.id === option)?.name || ''
                                      : `${option.sku} - ${option.name}`
                                  }
                                  value={
                                    products.find((p) => p.id === field.value) || null
                                  }
                                  onChange={(_, value) =>
                                    handleComponentChange(index, value?.id || '')
                                  }
                                  size="small"
                                  renderInput={(params) => (
                                    <TextField
                                      {...params}
                                      size="small"
                                      error={!!errors.items?.[index]?.component_product_id}
                                    />
                                  )}
                                />
                              )}
                            />
                          </TableCell>
                          <TableCell>
                            <Controller
                              name={`items.${index}.quantity_required`}
                              control={control}
                              rules={{
                                required: 'Required',
                                min: { value: 0.001, message: 'Must be > 0' },
                              }}
                              render={({ field }) => (
                                <TextField
                                  {...field}
                                  type="number"
                                  size="small"
                                  fullWidth
                                  inputProps={{ step: '0.001', min: '0.001' }}
                                  error={!!errors.items?.[index]?.quantity_required}
                                />
                              )}
                            />
                          </TableCell>
                          <TableCell>
                            <Controller
                              name={`items.${index}.unit_cost`}
                              control={control}
                              render={({ field }) => (
                                <TextField
                                  {...field}
                                  type="number"
                                  size="small"
                                  fullWidth
                                  inputProps={{ step: '0.01', min: '0' }}
                                />
                              )}
                            />
                          </TableCell>
                          <TableCell>
                            <Controller
                              name={`items.${index}.waste_percentage`}
                              control={control}
                              render={({ field }) => (
                                <TextField
                                  {...field}
                                  type="number"
                                  size="small"
                                  fullWidth
                                  inputProps={{ step: '0.1', min: '0', max: '100' }}
                                />
                              )}
                            />
                          </TableCell>
                          <TableCell>
                            <Controller
                              name={`items.${index}.is_optional`}
                              control={control}
                              render={({ field }) => (
                                <Chip
                                  label={field.value ? 'Yes' : 'No'}
                                  color={field.value ? 'default' : 'primary'}
                                  size="small"
                                  onClick={() => field.onChange(!field.value)}
                                  sx={{ cursor: 'pointer' }}
                                />
                              )}
                            />
                          </TableCell>
                          <TableCell>
                            <Controller
                              name={`items.${index}.notes`}
                              control={control}
                              render={({ field }) => (
                                <TextField
                                  {...field}
                                  size="small"
                                  fullWidth
                                  multiline
                                  rows={1}
                                />
                              )}
                            />
                          </TableCell>
                          <TableCell>
                            <IconButton
                              size="small"
                              color="error"
                              onClick={() => handleRemoveItem(index)}
                              disabled={fields.length === 1}
                            >
                              <DeleteIcon fontSize="small" />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>

                <Box mt={2}>
                  <Button
                    startIcon={<AddIcon />}
                    onClick={handleAddItem}
                    variant="outlined"
                  >
                    Add Component
                  </Button>
                </Box>
              </TabPanel>

              {/* Cost Breakdown Tab */}
              <TabPanel value={tabValue} index={1}>
                {costBreakdown && (
                  <>
                    <Grid container spacing={2} mb={3}>
                      <Grid item xs={12} md={4}>
                        <Paper sx={{ p: 2 }}>
                          <Typography variant="body2" color="text.secondary">
                            Material Cost
                          </Typography>
                          <Typography variant="h6">
                            ₹{costBreakdown.material_cost.toFixed(2)}
                          </Typography>
                        </Paper>
                      </Grid>
                      <Grid item xs={12} md={4}>
                        <Paper sx={{ p: 2 }}>
                          <Typography variant="body2" color="text.secondary">
                            Waste Cost
                          </Typography>
                          <Typography variant="h6">
                            ₹{costBreakdown.waste_cost.toFixed(2)}
                          </Typography>
                        </Paper>
                      </Grid>
                      <Grid item xs={12} md={4}>
                        <Paper sx={{ p: 2, bgcolor: 'primary.light' }}>
                          <Typography variant="body2" color="primary.contrastText">
                            Total Cost
                          </Typography>
                          <Typography variant="h6" color="primary.contrastText">
                            ₹{costBreakdown.total_cost.toFixed(2)}
                          </Typography>
                        </Paper>
                      </Grid>
                    </Grid>

                    <TableContainer component={Paper} variant="outlined">
                      <Table size="small">
                        <TableHead>
                          <TableRow>
                            <TableCell>Component</TableCell>
                            <TableCell align="right">Quantity</TableCell>
                            <TableCell align="right">Unit Cost</TableCell>
                            <TableCell align="right">Line Cost</TableCell>
                            <TableCell align="right">Waste %</TableCell>
                            <TableCell align="right">Waste Cost</TableCell>
                            <TableCell align="right">Total Cost</TableCell>
                          </TableRow>
                        </TableHead>
                        <TableBody>
                          {costBreakdown.items.map((item, index) => (
                            <TableRow key={index}>
                              <TableCell>{item.component_name}</TableCell>
                              <TableCell align="right">
                                {item.quantity_required.toFixed(3)}
                              </TableCell>
                              <TableCell align="right">
                                ₹{item.unit_cost.toFixed(2)}
                              </TableCell>
                              <TableCell align="right">
                                ₹{item.line_cost.toFixed(2)}
                              </TableCell>
                              <TableCell align="right">
                                {item.waste_percentage.toFixed(1)}%
                              </TableCell>
                              <TableCell align="right">
                                ₹{item.waste_cost.toFixed(2)}
                              </TableCell>
                              <TableCell align="right">
                                <strong>₹{item.total_cost.toFixed(2)}</strong>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </TableContainer>
                  </>
                )}
              </TabPanel>
            </Grid>
          </Grid>
        </DialogContent>

        <DialogActions>
          <Button onClick={handleClose} disabled={loading}>
            Cancel
          </Button>
          <Button
            type="submit"
            variant="contained"
            startIcon={<SaveIcon />}
            disabled={loading}
          >
            {loading ? 'Saving...' : 'Save BOM'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
