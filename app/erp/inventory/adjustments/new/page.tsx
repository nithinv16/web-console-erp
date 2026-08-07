// @ts-nocheck
'use client'

import React, { useState, useEffect } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Grid,
  Alert,
  Divider,
  InputAdornment,
  Paper,
  Autocomplete,
  Chip,
  LinearProgress
} from '@mui/material'
import {
  Save,
  Cancel,
  ArrowBack,
  Inventory,
  TrendingUp,
  TrendingDown,
  Warning
} from '@mui/icons-material'
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/contexts/AuthContext'

interface Product {
  id: string
  name: string
  sku: string
  barcode?: string
  price?: number
  selling_price?: number
  stock_available?: number
  stock_quantity?: number
  current_stock?: number
  min_quantity?: number
  min_stock_level?: number
  category?: {
    id: string
    name: string
  }
}

interface AdjustmentFormData {
  product_id: string
  adjustment_type: 'increase' | 'decrease' | 'damage' | 'expired' | 'correction'
  quantity: number
  reason: string
  notes: string
}

const adjustmentTypes = [
  { value: 'increase', label: 'Stock Increase', icon: <TrendingUp />, color: 'success' },
  { value: 'decrease', label: 'Stock Decrease', icon: <TrendingDown />, color: 'error' },
  { value: 'damage', label: 'Damaged Goods', icon: <Warning />, color: 'warning' },
  { value: 'expired', label: 'Expired Stock', icon: <Warning />, color: 'error' },
  { value: 'correction', label: 'Stock Correction', icon: <Inventory />, color: 'info' },
]

const commonReasons = [
  'Physical count mismatch',
  'Damaged goods found',
  'Expired products removed',
  'Received additional stock',
  'Stock returned to supplier',
  'Customer return added',
  'Promotional stock added',
  'Theft or loss detected',
  'System error correction',
  'Inventory audit adjustment',
]

export default function NewAdjustmentPage() {
  const [products, setProducts] = useState<Product[]>([])
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [formData, setFormData] = useState<AdjustmentFormData>({
    product_id: '',
    adjustment_type: 'correction',
    quantity: 0,
    reason: '',
    notes: ''
  })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)

  const supabase = createClientComponentClient()
  const router = useRouter()
  const { user } = useAuth()

  useEffect(() => {
    fetchProducts()
  }, [])

  const fetchProducts = async () => {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from('products')
        .select(`
          *,
          category:categories(id, name)
        `)
        .order('name')

      if (error) throw error
      setProducts(data || [])
    } catch (err) {
      console.error('Error fetching products:', err)
      setError('Failed to load products')
    } finally {
      setLoading(false)
    }
  }

  const getCurrentStock = (product: Product): number => {
    return product.stock_available || product.stock_quantity || product.current_stock || 0
  }

  const getNewStock = (): number => {
    if (!selectedProduct) return 0
    const currentStock = getCurrentStock(selectedProduct)
    const qty = formData.quantity || 0

    if (formData.adjustment_type === 'increase') {
      return currentStock + qty
    }
    return currentStock - qty
  }

  const handleProductSelect = (_: any, product: Product | null) => {
    setSelectedProduct(product)
    setFormData(prev => ({
      ...prev,
      product_id: product?.id || ''
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!selectedProduct) {
      setError('Please select a product')
      return
    }

    if (formData.quantity <= 0) {
      setError('Quantity must be greater than 0')
      return
    }

    if (!formData.reason.trim()) {
      setError('Please provide a reason for this adjustment')
      return
    }

    const currentStock = getCurrentStock(selectedProduct)
    const newStock = getNewStock()

    if (newStock < 0) {
      setError(`Cannot decrease stock by ${formData.quantity}. Current stock is only ${currentStock}.`)
      return
    }

    try {
      setSaving(true)

      // Update the product stock directly in the products table
      const stockField = selectedProduct.stock_available !== undefined
        ? 'stock_available'
        : selectedProduct.stock_quantity !== undefined
          ? 'stock_quantity'
          : 'current_stock'

      const { error: updateError } = await supabase
        .from('products')
        .update({ [stockField]: newStock })
        .eq('id', selectedProduct.id)

      if (updateError) throw updateError

      // Try to record the adjustment in the adjustments table
      try {
        await supabase
          .from('erp_stock_adjustments')
          .insert({
            product_id: selectedProduct.id,
            product_name: selectedProduct.name,
            product_code: selectedProduct.sku || '',
            adjustment_type: formData.adjustment_type,
            quantity: formData.quantity,
            previous_stock: currentStock,
            new_stock: newStock,
            reason: formData.reason,
            notes: formData.notes,
            status: 'approved',
            created_by: user?.id || 'system',
            company_id: user?.id || '',
          })
      } catch {
        // If erp_stock_adjustments table doesn't exist, that's okay
        // The stock update on the products table was already applied
        console.warn('Could not record adjustment log — table may not exist yet')
      }

      setSuccess(true)
      setTimeout(() => {
        router.push('/erp/inventory/adjustments')
      }, 1500)

    } catch (err) {
      console.error('Error saving adjustment:', err)
      setError('Failed to save stock adjustment. Please try again.')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <Box sx={{ p: 3 }}>
        <Typography variant="h4" gutterBottom>New Stock Adjustment</Typography>
        <LinearProgress />
        <Typography sx={{ mt: 2 }}>Loading products...</Typography>
      </Box>
    )
  }

  const currentStock = selectedProduct ? getCurrentStock(selectedProduct) : 0
  const newStock = getNewStock()
  const isDecrease = ['decrease', 'damage', 'expired'].includes(formData.adjustment_type)

  return (
    <Box sx={{ p: 3, maxWidth: 900, mx: 'auto' }}>
      {/* Header */}
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 3 }}>
        <Button
          startIcon={<ArrowBack />}
          onClick={() => router.push('/erp/inventory/adjustments')}
          variant="outlined"
          size="small"
        >
          Back
        </Button>
        <Typography variant="h4" component="h1">
          New Stock Adjustment
        </Typography>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {success && (
        <Alert severity="success" sx={{ mb: 3 }}>
          Stock adjustment saved successfully! Redirecting...
        </Alert>
      )}

      <form onSubmit={handleSubmit}>
        <Grid container spacing={3}>
          {/* Product Selection */}
          <Grid item xs={12}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Inventory fontSize="small" />
                  Select Product
                </Typography>
                <Divider sx={{ mb: 2 }} />

                <Autocomplete
                  options={products}
                  getOptionLabel={(option) => `${option.name}${option.sku ? ` (${option.sku})` : ''}`}
                  value={selectedProduct}
                  onChange={handleProductSelect}
                  renderOption={(props, option) => (
                    <li {...props} key={option.id}>
                      <Box sx={{ display: 'flex', flexDirection: 'column' }}>
                        <Typography variant="body1">{option.name}</Typography>
                        <Typography variant="caption" color="text.secondary">
                          SKU: {option.sku || 'N/A'} • Stock: {getCurrentStock(option)}
                          {option.category?.name ? ` • ${option.category.name}` : ''}
                        </Typography>
                      </Box>
                    </li>
                  )}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="Search and select a product"
                      placeholder="Type product name or SKU..."
                      fullWidth
                      required
                    />
                  )}
                />

                {selectedProduct && (
                  <Paper variant="outlined" sx={{ mt: 2, p: 2, bgcolor: 'action.hover' }}>
                    <Grid container spacing={2}>
                      <Grid item xs={6} sm={3}>
                        <Typography variant="caption" color="text.secondary">Product</Typography>
                        <Typography variant="body2" fontWeight="bold">{selectedProduct.name}</Typography>
                      </Grid>
                      <Grid item xs={6} sm={3}>
                        <Typography variant="caption" color="text.secondary">SKU</Typography>
                        <Typography variant="body2">{selectedProduct.sku || 'N/A'}</Typography>
                      </Grid>
                      <Grid item xs={6} sm={3}>
                        <Typography variant="caption" color="text.secondary">Current Stock</Typography>
                        <Typography variant="body2" fontWeight="bold" color="primary.main">
                          {currentStock}
                        </Typography>
                      </Grid>
                      <Grid item xs={6} sm={3}>
                        <Typography variant="caption" color="text.secondary">Category</Typography>
                        <Typography variant="body2">
                          {selectedProduct.category?.name || 'Uncategorized'}
                        </Typography>
                      </Grid>
                    </Grid>
                  </Paper>
                )}
              </CardContent>
            </Card>
          </Grid>

          {/* Adjustment Details */}
          <Grid item xs={12}>
            <Card>
              <CardContent>
                <Typography variant="h6" gutterBottom>
                  Adjustment Details
                </Typography>
                <Divider sx={{ mb: 2 }} />

                <Grid container spacing={3}>
                  <Grid item xs={12} sm={6}>
                    <FormControl fullWidth required>
                      <InputLabel>Adjustment Type</InputLabel>
                      <Select
                        value={formData.adjustment_type}
                        label="Adjustment Type"
                        onChange={(e) => setFormData(prev => ({ ...prev, adjustment_type: e.target.value as any }))}
                      >
                        {adjustmentTypes.map((type) => (
                          <MenuItem key={type.value} value={type.value}>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                              {type.icon}
                              {type.label}
                            </Box>
                          </MenuItem>
                        ))}
                      </Select>
                    </FormControl>
                  </Grid>

                  <Grid item xs={12} sm={6}>
                    <TextField
                      fullWidth
                      required
                      label="Quantity"
                      type="number"
                      value={formData.quantity || ''}
                      onChange={(e) => setFormData(prev => ({ ...prev, quantity: parseInt(e.target.value) || 0 }))}
                      InputProps={{
                        inputProps: { min: 1 },
                        startAdornment: (
                          <InputAdornment position="start">
                            {isDecrease ? '-' : '+'}
                          </InputAdornment>
                        ),
                      }}
                    />
                  </Grid>

                  <Grid item xs={12}>
                    <Autocomplete
                      freeSolo
                      options={commonReasons}
                      value={formData.reason}
                      onInputChange={(_, value) => setFormData(prev => ({ ...prev, reason: value }))}
                      renderInput={(params) => (
                        <TextField
                          {...params}
                          label="Reason"
                          placeholder="Select or type a reason..."
                          required
                          fullWidth
                        />
                      )}
                    />
                  </Grid>

                  <Grid item xs={12}>
                    <TextField
                      fullWidth
                      label="Additional Notes"
                      multiline
                      rows={3}
                      value={formData.notes}
                      onChange={(e) => setFormData(prev => ({ ...prev, notes: e.target.value }))}
                      placeholder="Any additional details about this adjustment..."
                    />
                  </Grid>
                </Grid>
              </CardContent>
            </Card>
          </Grid>

          {/* Stock Preview */}
          {selectedProduct && formData.quantity > 0 && (
            <Grid item xs={12}>
              <Card sx={{ border: `2px solid`, borderColor: newStock < 0 ? 'error.main' : 'success.main' }}>
                <CardContent>
                  <Typography variant="h6" gutterBottom>
                    Stock Change Preview
                  </Typography>
                  <Divider sx={{ mb: 2 }} />

                  <Grid container spacing={2} alignItems="center" justifyContent="center">
                    <Grid item xs={4} sx={{ textAlign: 'center' }}>
                      <Typography variant="caption" color="text.secondary">Current Stock</Typography>
                      <Typography variant="h4">{currentStock}</Typography>
                    </Grid>
                    <Grid item xs={4} sx={{ textAlign: 'center' }}>
                      <Chip
                        label={`${isDecrease ? '-' : '+'}${formData.quantity}`}
                        color={isDecrease ? 'error' : 'success'}
                        sx={{ fontSize: '1.2rem', py: 2, px: 1 }}
                      />
                    </Grid>
                    <Grid item xs={4} sx={{ textAlign: 'center' }}>
                      <Typography variant="caption" color="text.secondary">New Stock</Typography>
                      <Typography
                        variant="h4"
                        color={newStock < 0 ? 'error.main' : 'success.main'}
                        fontWeight="bold"
                      >
                        {newStock}
                      </Typography>
                    </Grid>
                  </Grid>

                  {newStock < 0 && (
                    <Alert severity="error" sx={{ mt: 2 }}>
                      Warning: This adjustment would result in negative stock!
                    </Alert>
                  )}

                  {newStock === 0 && (
                    <Alert severity="warning" sx={{ mt: 2 }}>
                      This adjustment will bring the stock to zero.
                    </Alert>
                  )}
                </CardContent>
              </Card>
            </Grid>
          )}

          {/* Actions */}
          <Grid item xs={12}>
            <Box sx={{ display: 'flex', justifyContent: 'flex-end', gap: 2 }}>
              <Button
                variant="outlined"
                startIcon={<Cancel />}
                onClick={() => router.push('/erp/inventory/adjustments')}
                disabled={saving}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                variant="contained"
                startIcon={<Save />}
                disabled={saving || !selectedProduct || formData.quantity <= 0 || success}
              >
                {saving ? 'Saving...' : 'Save Adjustment'}
              </Button>
            </Box>
          </Grid>
        </Grid>
      </form>
    </Box>
  )
}
