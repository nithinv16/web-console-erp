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
  MenuItem,
  FormControl,
  InputLabel,
  Select,
  FormHelperText,
  InputAdornment,
  Box,
  Chip,
  IconButton,
  Typography,
} from '@mui/material'
import { useForm, Controller } from 'react-hook-form'
import { Product, TrackingMethod } from '@/types/erp'
import { Add as AddIcon, Delete as DeleteIcon, CloudUpload as UploadIcon } from '@mui/icons-material'
import toast from 'react-hot-toast'

interface ProductFormProps {
  open: boolean
  onClose: () => void
  onSubmit: (data: ProductFormData) => Promise<void>
  product?: Product | null
  companyId: string
  categories?: Array<{ id: string; name: string }>
}

export interface ProductFormData {
  sku: string
  name: string
  description?: string
  category_id?: string
  brand?: string
  unit_of_measure: string
  cost_price: number
  selling_price: number
  mrp?: number
  tax_rate: number
  hsn_code?: string
  barcode?: string
  min_stock_level: number
  max_stock_level?: number
  reorder_point?: number
  lead_time_days?: number
  tracking_method: TrackingMethod
  status: 'active' | 'inactive' | 'discontinued'
  weight?: number
  dimensions?: {
    length: number
    width: number
    height: number
    unit: string
  }
  images?: File[]
}

const TRACKING_METHODS: Array<{ value: TrackingMethod; label: string; description: string }> = [
  { value: 'none', label: 'No Tracking', description: 'Standard inventory tracking' },
  { value: 'batch', label: 'Batch Tracking', description: 'Track by batch/lot numbers' },
  { value: 'serial', label: 'Serial Tracking', description: 'Track individual serial numbers' },
  { value: 'expiry', label: 'Expiry Tracking', description: 'Track expiry dates' },
]

const UNITS_OF_MEASURE = [
  'PCS', 'KG', 'G', 'L', 'ML', 'M', 'CM', 'BOX', 'PACK', 'DOZEN', 'CASE'
]

export default function ProductForm({
  open,
  onClose,
  onSubmit,
  product,
  companyId,
  categories = [],
}: ProductFormProps) {
  const [loading, setLoading] = useState(false)
  const [imageFiles, setImageFiles] = useState<File[]>([])
  const [imagePreviews, setImagePreviews] = useState<string[]>([])

  const {
    control,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<ProductFormData>({
    defaultValues: {
      sku: '',
      name: '',
      description: '',
      category_id: '',
      brand: '',
      unit_of_measure: 'PCS',
      cost_price: 0,
      selling_price: 0,
      mrp: 0,
      tax_rate: 18,
      hsn_code: '',
      barcode: '',
      min_stock_level: 0,
      max_stock_level: 0,
      reorder_point: 0,
      lead_time_days: 0,
      tracking_method: 'none',
      status: 'active',
      weight: 0,
    },
  })

  const trackingMethod = watch('tracking_method')
  const costPrice = watch('cost_price')
  const sellingPrice = watch('selling_price')

  useEffect(() => {
    if (product) {
      reset({
        sku: product.sku,
        name: product.name,
        description: product.description || '',
        category_id: product.category_id || '',
        brand: product.brand || '',
        unit_of_measure: product.unit_of_measure,
        cost_price: product.cost_price,
        selling_price: product.selling_price,
        mrp: product.mrp || 0,
        tax_rate: product.tax_rate,
        hsn_code: product.hsn_code || '',
        barcode: product.barcode || '',
        min_stock_level: product.min_stock_level,
        max_stock_level: product.max_stock_level || 0,
        reorder_point: product.reorder_point || 0,
        lead_time_days: product.lead_time_days || 0,
        tracking_method: product.tracking_method,
        status: product.status,
        weight: product.weight || 0,
        dimensions: product.dimensions,
      })
      if (product.images && product.images.length > 0) {
        setImagePreviews(product.images)
      }
    } else {
      reset({
        sku: '',
        name: '',
        description: '',
        category_id: '',
        brand: '',
        unit_of_measure: 'PCS',
        cost_price: 0,
        selling_price: 0,
        mrp: 0,
        tax_rate: 18,
        hsn_code: '',
        barcode: '',
        min_stock_level: 0,
        max_stock_level: 0,
        reorder_point: 0,
        lead_time_days: 0,
        tracking_method: 'none',
        status: 'active',
        weight: 0,
      })
      setImageFiles([])
      setImagePreviews([])
    }
  }, [product, reset])

  const handleImageUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files || [])
    if (files.length === 0) return

    // Validate file types
    const validFiles = files.filter(file => file.type.startsWith('image/'))
    if (validFiles.length !== files.length) {
      toast.error('Only image files are allowed')
      return
    }

    // Create previews
    const newPreviews = validFiles.map(file => URL.createObjectURL(file))
    setImageFiles(prev => [...prev, ...validFiles])
    setImagePreviews(prev => [...prev, ...newPreviews])
  }

  const handleRemoveImage = (index: number) => {
    setImageFiles(prev => prev.filter((_, i) => i !== index))
    setImagePreviews(prev => {
      const newPreviews = prev.filter((_, i) => i !== index)
      // Revoke object URL to prevent memory leaks
      if (prev[index].startsWith('blob:')) {
        URL.revokeObjectURL(prev[index])
      }
      return newPreviews
    })
  }

  const onFormSubmit = async (data: ProductFormData) => {
    try {
      setLoading(true)

      // Validate prices
      if (data.cost_price > data.selling_price) {
        toast.error('Cost price cannot be greater than selling price')
        return
      }

      // Validate stock levels
      if (data.max_stock_level && data.min_stock_level > data.max_stock_level) {
        toast.error('Minimum stock level cannot be greater than maximum stock level')
        return
      }

      // Add images to form data
      const formData = {
        ...data,
        images: imageFiles,
      }

      await onSubmit(formData)
      handleClose()
    } catch (error) {
      console.error('Error submitting product form:', error)
      toast.error('Failed to save product')
    } finally {
      setLoading(false)
    }
  }

  const handleClose = () => {
    // Cleanup object URLs
    imagePreviews.forEach(url => {
      if (url.startsWith('blob:')) {
        URL.revokeObjectURL(url)
      }
    })
    setImageFiles([])
    setImagePreviews([])
    reset()
    onClose()
  }

  return (
    <Dialog open={open} onClose={handleClose} maxWidth="md" fullWidth>
      <DialogTitle>
        {product ? 'Edit Product' : 'Create New Product'}
      </DialogTitle>
      <form onSubmit={handleSubmit(onFormSubmit)}>
        <DialogContent dividers>
          <Grid container spacing={2}>
            {/* Basic Information */}
            <Grid item xs={12}>
              <Typography variant="subtitle2" color="primary" gutterBottom>
                Basic Information
              </Typography>
            </Grid>

            <Grid item xs={12} sm={6}>
              <Controller
                name="sku"
                control={control}
                rules={{ required: 'SKU is required' }}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="SKU"
                    fullWidth
                    required
                    error={!!errors.sku}
                    helperText={errors.sku?.message}
                    disabled={!!product}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <Controller
                name="barcode"
                control={control}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Barcode"
                    fullWidth
                    error={!!errors.barcode}
                    helperText={errors.barcode?.message}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12}>
              <Controller
                name="name"
                control={control}
                rules={{ required: 'Product name is required' }}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Product Name"
                    fullWidth
                    required
                    error={!!errors.name}
                    helperText={errors.name?.message}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12}>
              <Controller
                name="description"
                control={control}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Description"
                    fullWidth
                    multiline
                    rows={3}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <Controller
                name="category_id"
                control={control}
                render={({ field }) => (
                  <FormControl fullWidth>
                    <InputLabel>Category</InputLabel>
                    <Select {...field} label="Category">
                      <MenuItem value="">
                        <em>None</em>
                      </MenuItem>
                      {categories.map(cat => (
                        <MenuItem key={cat.id} value={cat.id}>
                          {cat.name}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                )}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <Controller
                name="brand"
                control={control}
                render={({ field }) => (
                  <TextField {...field} label="Brand" fullWidth />
                )}
              />
            </Grid>

            {/* Pricing */}
            <Grid item xs={12}>
              <Typography variant="subtitle2" color="primary" gutterBottom>
                Pricing & Tax
              </Typography>
            </Grid>

            <Grid item xs={12} sm={4}>
              <Controller
                name="cost_price"
                control={control}
                rules={{ required: 'Cost price is required', min: 0 }}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Cost Price"
                    type="number"
                    fullWidth
                    required
                    InputProps={{
                      startAdornment: <InputAdornment position="start">₹</InputAdornment>,
                    }}
                    error={!!errors.cost_price}
                    helperText={errors.cost_price?.message}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} sm={4}>
              <Controller
                name="selling_price"
                control={control}
                rules={{ required: 'Selling price is required', min: 0 }}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Selling Price"
                    type="number"
                    fullWidth
                    required
                    InputProps={{
                      startAdornment: <InputAdornment position="start">₹</InputAdornment>,
                    }}
                    error={!!errors.selling_price || costPrice > sellingPrice}
                    helperText={
                      errors.selling_price?.message ||
                      (costPrice > sellingPrice ? 'Must be greater than cost price' : '')
                    }
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} sm={4}>
              <Controller
                name="mrp"
                control={control}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="MRP"
                    type="number"
                    fullWidth
                    InputProps={{
                      startAdornment: <InputAdornment position="start">₹</InputAdornment>,
                    }}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <Controller
                name="tax_rate"
                control={control}
                rules={{ required: 'Tax rate is required', min: 0, max: 100 }}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Tax Rate"
                    type="number"
                    fullWidth
                    required
                    InputProps={{
                      endAdornment: <InputAdornment position="end">%</InputAdornment>,
                    }}
                    error={!!errors.tax_rate}
                    helperText={errors.tax_rate?.message}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <Controller
                name="hsn_code"
                control={control}
                render={({ field }) => (
                  <TextField {...field} label="HSN Code" fullWidth />
                )}
              />
            </Grid>

            {/* Inventory Settings */}
            <Grid item xs={12}>
              <Typography variant="subtitle2" color="primary" gutterBottom>
                Inventory Settings
              </Typography>
            </Grid>

            <Grid item xs={12} sm={6}>
              <Controller
                name="unit_of_measure"
                control={control}
                rules={{ required: 'Unit of measure is required' }}
                render={({ field }) => (
                  <FormControl fullWidth required>
                    <InputLabel>Unit of Measure</InputLabel>
                    <Select {...field} label="Unit of Measure">
                      {UNITS_OF_MEASURE.map(unit => (
                        <MenuItem key={unit} value={unit}>
                          {unit}
                        </MenuItem>
                      ))}
                    </Select>
                  </FormControl>
                )}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <Controller
                name="weight"
                control={control}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Weight"
                    type="number"
                    fullWidth
                    InputProps={{
                      endAdornment: <InputAdornment position="end">kg</InputAdornment>,
                    }}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} sm={4}>
              <Controller
                name="min_stock_level"
                control={control}
                rules={{ required: 'Minimum stock level is required', min: 0 }}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Min Stock Level"
                    type="number"
                    fullWidth
                    required
                    error={!!errors.min_stock_level}
                    helperText={errors.min_stock_level?.message}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} sm={4}>
              <Controller
                name="max_stock_level"
                control={control}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Max Stock Level"
                    type="number"
                    fullWidth
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} sm={4}>
              <Controller
                name="reorder_point"
                control={control}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Reorder Point"
                    type="number"
                    fullWidth
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <Controller
                name="lead_time_days"
                control={control}
                render={({ field }) => (
                  <TextField
                    {...field}
                    label="Lead Time"
                    type="number"
                    fullWidth
                    InputProps={{
                      endAdornment: <InputAdornment position="end">days</InputAdornment>,
                    }}
                  />
                )}
              />
            </Grid>

            <Grid item xs={12} sm={6}>
              <Controller
                name="status"
                control={control}
                render={({ field }) => (
                  <FormControl fullWidth>
                    <InputLabel>Status</InputLabel>
                    <Select {...field} label="Status">
                      <MenuItem value="active">Active</MenuItem>
                      <MenuItem value="inactive">Inactive</MenuItem>
                      <MenuItem value="discontinued">Discontinued</MenuItem>
                    </Select>
                  </FormControl>
                )}
              />
            </Grid>

            {/* Tracking Method */}
            <Grid item xs={12}>
              <Typography variant="subtitle2" color="primary" gutterBottom>
                Tracking Method
              </Typography>
            </Grid>

            <Grid item xs={12}>
              <Controller
                name="tracking_method"
                control={control}
                render={({ field }) => (
                  <FormControl fullWidth>
                    <InputLabel>Tracking Method</InputLabel>
                    <Select {...field} label="Tracking Method">
                      {TRACKING_METHODS.map(method => (
                        <MenuItem key={method.value} value={method.value}>
                          <Box>
                            <Typography variant="body1">{method.label}</Typography>
                            <Typography variant="caption" color="text.secondary">
                              {method.description}
                            </Typography>
                          </Box>
                        </MenuItem>
                      ))}
                    </Select>
                    <FormHelperText>
                      {TRACKING_METHODS.find(m => m.value === trackingMethod)?.description}
                    </FormHelperText>
                  </FormControl>
                )}
              />
            </Grid>

            {/* Product Images */}
            <Grid item xs={12}>
              <Typography variant="subtitle2" color="primary" gutterBottom>
                Product Images
              </Typography>
            </Grid>

            <Grid item xs={12}>
              <Box>
                <input
                  accept="image/*"
                  style={{ display: 'none' }}
                  id="product-image-upload"
                  multiple
                  type="file"
                  onChange={handleImageUpload}
                />
                <label htmlFor="product-image-upload">
                  <Button
                    variant="outlined"
                    component="span"
                    startIcon={<UploadIcon />}
                  >
                    Upload Images
                  </Button>
                </label>
              </Box>

              {imagePreviews.length > 0 && (
                <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 1, mt: 2 }}>
                  {imagePreviews.map((preview, index) => (
                    <Box
                      key={index}
                      sx={{
                        position: 'relative',
                        width: 100,
                        height: 100,
                        border: '1px solid',
                        borderColor: 'divider',
                        borderRadius: 1,
                      }}
                    >
                      <img
                        src={preview}
                        alt={`Product ${index + 1}`}
                        style={{
                          width: '100%',
                          height: '100%',
                          objectFit: 'cover',
                          borderRadius: 4,
                        }}
                      />
                      <IconButton
                        size="small"
                        sx={{
                          position: 'absolute',
                          top: -8,
                          right: -8,
                          bgcolor: 'background.paper',
                        }}
                        onClick={() => handleRemoveImage(index)}
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Box>
                  ))}
                </Box>
              )}
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleClose} disabled={loading}>
            Cancel
          </Button>
          <Button type="submit" variant="contained" disabled={loading}>
            {loading ? 'Saving...' : product ? 'Update' : 'Create'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
