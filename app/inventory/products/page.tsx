// @ts-nocheck
'use client'

import { useState, useEffect } from 'react'
import {
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  Grid,
  IconButton,
  InputAdornment,
  MenuItem,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TextField,
  Tooltip,
  Typography,
  FormControl,
  InputLabel,
  Select,
} from '@mui/material'
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  Search as SearchIcon,
  FilterList as FilterIcon,
  Upload as UploadIcon,
  Refresh as RefreshIcon,
  Inventory as InventoryIcon,
} from '@mui/icons-material'
import { useAuth } from '@/contexts/AuthContext'
import { ProductService, ProductFilters } from '@/lib/services/product'
import { Product, TrackingMethod } from '@/types/erp'
import { createClient } from '@/lib/supabase'
import ProductForm, { ProductFormData } from '@/components/products/ProductForm'
import ProductImport from '@/components/products/ProductImport'
import toast from 'react-hot-toast'
import { formatCurrency } from '@/lib/utils/formatting'

export default function ProductsPage() {
  const { user } = useAuth()
  const [products, setProducts] = useState<Product[]>([])
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [total, setTotal] = useState(0)
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)

  // Filters
  const [filters, setFilters] = useState<ProductFilters>({
    company_id: '',
    search: '',
    category_id: '',
    status: undefined,
    tracking_method: undefined,
  })

  const supabase = createClient()
  const productService = new ProductService(supabase)

  useEffect(() => {
    if (user?.business_details?.company_id) {
      setFilters(prev => ({ ...prev, company_id: user.business_details.company_id }))
      loadCategories()
    }
  }, [user])

  useEffect(() => {
    if (filters.company_id) {
      loadProducts()
    }
  }, [filters, page, rowsPerPage])

  const loadCategories = async () => {
    try {
      const { data, error } = await supabase
        .from('categories')
        .select('id, name')
        .eq('is_active', true)
        .order('name')

      if (error) throw error
      setCategories(data || [])
    } catch (error) {
      console.error('Error loading categories:', error)
    }
  }

  const loadProducts = async () => {
    try {
      setLoading(true)
      const result = await productService.getProducts(filters, {
        limit: rowsPerPage,
        offset: page * rowsPerPage,
        orderBy: { column: 'created_at', ascending: false },
      })
      setProducts(result.products)
      setTotal(result.total)
    } catch (error) {
      console.error('Error loading products:', error)
      toast.error('Failed to load products')
    } finally {
      setLoading(false)
    }
  }

  const handleCreateProduct = () => {
    setSelectedProduct(null)
    setFormOpen(true)
  }

  const handleEditProduct = (product: Product) => {
    setSelectedProduct(product)
    setFormOpen(true)
  }

  const handleDeleteProduct = async (product: Product) => {
    if (!confirm(`Are you sure you want to delete "${product.name}"?`)) {
      return
    }

    try {
      await productService.deleteProduct(product.id)
      toast.success('Product deleted successfully')
      loadProducts()
    } catch (error: any) {
      console.error('Error deleting product:', error)
      toast.error(error.message || 'Failed to delete product')
    }
  }

  const handleSubmitProduct = async (data: ProductFormData) => {
    try {
      const productData: any = {
        ...data,
        company_id: filters.company_id,
        images: [],
        attributes: {},
      }

      if (selectedProduct) {
        // Update existing product
        await productService.updateProduct(selectedProduct.id, productData)
        
        // Upload new images if any
        if (data.images && data.images.length > 0) {
          await productService.uploadProductImages(selectedProduct.id, data.images)
        }
        
        toast.success('Product updated successfully')
      } else {
        // Create new product
        const newProduct = await productService.createProduct(productData)
        
        // Upload images if any
        if (data.images && data.images.length > 0) {
          await productService.uploadProductImages(newProduct.id, data.images)
        }
        
        toast.success('Product created successfully')
      }

      loadProducts()
    } catch (error: any) {
      console.error('Error saving product:', error)
      throw error
    }
  }

  const handleImportProducts = async (products: any[]) => {
    try {
      const result = await productService.bulkImportProducts(
        filters.company_id!,
        products
      )
      
      if (result.success.length > 0) {
        loadProducts()
      }
      
      return result
    } catch (error) {
      console.error('Error importing products:', error)
      throw error
    }
  }

  const handleChangePage = (_: unknown, newPage: number) => {
    setPage(newPage)
  }

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    setRowsPerPage(parseInt(event.target.value, 10))
    setPage(0)
  }

  const handleFilterChange = (key: keyof ProductFilters, value: any) => {
    setFilters(prev => ({ ...prev, [key]: value }))
    setPage(0)
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'active':
        return 'success'
      case 'inactive':
        return 'warning'
      case 'discontinued':
        return 'error'
      default:
        return 'default'
    }
  }

  const getTrackingMethodLabel = (method: TrackingMethod) => {
    switch (method) {
      case 'batch':
        return 'Batch'
      case 'serial':
        return 'Serial'
      case 'expiry':
        return 'Expiry'
      default:
        return 'None'
    }
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">Products</Typography>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<UploadIcon />}
            onClick={() => setImportOpen(true)}
          >
            Import
          </Button>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={handleCreateProduct}
          >
            Add Product
          </Button>
        </Box>
      </Box>

      {/* Filters */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2}>
            <Grid item xs={12} sm={6} md={3}>
              <TextField
                fullWidth
                placeholder="Search products..."
                value={filters.search}
                onChange={(e) => handleFilterChange('search', e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <SearchIcon />
                    </InputAdornment>
                  ),
                }}
              />
            </Grid>

            <Grid item xs={12} sm={6} md={3}>
              <FormControl fullWidth>
                <InputLabel>Category</InputLabel>
                <Select
                  value={filters.category_id || ''}
                  onChange={(e) => handleFilterChange('category_id', e.target.value || undefined)}
                  label="Category"
                >
                  <MenuItem value="">All Categories</MenuItem>
                  {categories.map(cat => (
                    <MenuItem key={cat.id} value={cat.id}>
                      {cat.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>

            <Grid item xs={12} sm={6} md={2}>
              <FormControl fullWidth>
                <InputLabel>Status</InputLabel>
                <Select
                  value={filters.status || ''}
                  onChange={(e) => handleFilterChange('status', e.target.value || undefined)}
                  label="Status"
                >
                  <MenuItem value="">All Status</MenuItem>
                  <MenuItem value="active">Active</MenuItem>
                  <MenuItem value="inactive">Inactive</MenuItem>
                  <MenuItem value="discontinued">Discontinued</MenuItem>
                </Select>
              </FormControl>
            </Grid>

            <Grid item xs={12} sm={6} md={2}>
              <FormControl fullWidth>
                <InputLabel>Tracking</InputLabel>
                <Select
                  value={filters.tracking_method || ''}
                  onChange={(e) => handleFilterChange('tracking_method', e.target.value || undefined)}
                  label="Tracking"
                >
                  <MenuItem value="">All Methods</MenuItem>
                  <MenuItem value="none">No Tracking</MenuItem>
                  <MenuItem value="batch">Batch</MenuItem>
                  <MenuItem value="serial">Serial</MenuItem>
                  <MenuItem value="expiry">Expiry</MenuItem>
                </Select>
              </FormControl>
            </Grid>

            <Grid item xs={12} sm={6} md={2}>
              <Button
                fullWidth
                variant="outlined"
                startIcon={<RefreshIcon />}
                onClick={loadProducts}
                sx={{ height: '56px' }}
              >
                Refresh
              </Button>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Products Table */}
      <TableContainer component={Paper}>
        <Table>
          <TableHead>
            <TableRow>
              <TableCell>SKU</TableCell>
              <TableCell>Name</TableCell>
              <TableCell>Category</TableCell>
              <TableCell>Brand</TableCell>
              <TableCell align="right">Cost Price</TableCell>
              <TableCell align="right">Selling Price</TableCell>
              <TableCell>Tracking</TableCell>
              <TableCell>Status</TableCell>
              <TableCell align="center">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {loading ? (
              <TableRow>
                <TableCell colSpan={9} align="center">
                  Loading...
                </TableCell>
              </TableRow>
            ) : products.length === 0 ? (
              <TableRow>
                <TableCell colSpan={9} align="center">
                  <Box sx={{ py: 3 }}>
                    <InventoryIcon sx={{ fontSize: 48, color: 'text.secondary', mb: 1 }} />
                    <Typography variant="body1" color="text.secondary">
                      No products found
                    </Typography>
                    <Button
                      variant="contained"
                      startIcon={<AddIcon />}
                      onClick={handleCreateProduct}
                      sx={{ mt: 2 }}
                    >
                      Add Your First Product
                    </Button>
                  </Box>
                </TableCell>
              </TableRow>
            ) : (
              products.map((product) => (
                <TableRow key={product.id} hover>
                  <TableCell>{product.sku}</TableCell>
                  <TableCell>
                    <Typography variant="body2" fontWeight="medium">
                      {product.name}
                    </Typography>
                    {product.description && (
                      <Typography variant="caption" color="text.secondary">
                        {product.description.substring(0, 50)}
                        {product.description.length > 50 ? '...' : ''}
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    {(product as any).category?.name || '-'}
                  </TableCell>
                  <TableCell>{product.brand || '-'}</TableCell>
                  <TableCell align="right">
                    {formatCurrency(product.cost_price)}
                  </TableCell>
                  <TableCell align="right">
                    {formatCurrency(product.selling_price)}
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={getTrackingMethodLabel(product.tracking_method)}
                      size="small"
                      variant="outlined"
                    />
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={product.status}
                      size="small"
                      color={getStatusColor(product.status) as any}
                    />
                  </TableCell>
                  <TableCell align="center">
                    <Tooltip title="Edit">
                      <IconButton
                        size="small"
                        onClick={() => handleEditProduct(product)}
                      >
                        <EditIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                    <Tooltip title="Delete">
                      <IconButton
                        size="small"
                        onClick={() => handleDeleteProduct(product)}
                        color="error"
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </Tooltip>
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        <TablePagination
          component="div"
          count={total}
          page={page}
          onPageChange={handleChangePage}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={handleChangeRowsPerPage}
          rowsPerPageOptions={[5, 10, 25, 50]}
        />
      </TableContainer>

      {/* Product Form Dialog */}
      <ProductForm
        open={formOpen}
        onClose={() => setFormOpen(false)}
        onSubmit={handleSubmitProduct}
        product={selectedProduct}
        companyId={filters.company_id!}
        categories={categories}
      />

      {/* Import Dialog */}
      <ProductImport
        open={importOpen}
        onClose={() => setImportOpen(false)}
        onImport={handleImportProducts}
        companyId={filters.company_id!}
      />
    </Box>
  )
}
