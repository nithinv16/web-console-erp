'use client'

import React, { useState, useEffect } from 'react'
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  IconButton,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  Paper,
  Chip,
  Avatar,
  TextField,
  InputAdornment,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Grid,
  Alert,
  Fab,
  Menu,
  ListItemIcon,
  ListItemText,
  Divider,
  Tooltip,
  LinearProgress,
  Badge
} from '@mui/material'
import {
  Add,
  Search,
  FilterList,
  Edit,
  Delete,
  MoreVert,
  Inventory,
  Warning,
  CheckCircle,
  Category,
  QrCode,
  CurrencyRupee,
  TrendingUp,
  TrendingDown,
  Download,
  Upload,
  Print,
  QrCodeScanner
} from '@mui/icons-material'
import BarcodeScanner from '@/components/barcode/BarcodeScanner'
import { searchProductByBarcode } from '@/services/barcodeService'
import { createClientComponentClient } from '@supabase/auth-helpers-nextjs'
import { sanitizePostgRestFilterValue } from '@/lib/utils/sql-injection-prevention'
import { Database, ERPProduct, ERPProductCategory } from '@/types/database'
import { useRouter } from 'next/navigation'
import toast from 'react-hot-toast'
import { buildCsv } from '@/lib/utils/csv'
import { productHasHistory } from '@/lib/services/product-history'

interface ProductWithCategory extends ERPProduct {
  category?: ERPProductCategory
  current_stock?: number
  stock_status?: 'in_stock' | 'low_stock' | 'out_of_stock'
}

interface ProductFilters {
  search: string
  category: string
  status: string
  stockStatus: string
}

export default function ProductsPage() {
  const [products, setProducts] = useState<ProductWithCategory[]>([])
  const [categories, setCategories] = useState<ERPProductCategory[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [page, setPage] = useState(0)
  const [rowsPerPage, setRowsPerPage] = useState(10)
  const [totalCount, setTotalCount] = useState(0)
  const [filters, setFilters] = useState<ProductFilters>({
    search: '',
    category: '',
    status: '',
    stockStatus: ''
  })
  const [selectedProduct, setSelectedProduct] = useState<ProductWithCategory | null>(null)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [actionMenuAnchor, setActionMenuAnchor] = useState<null | HTMLElement>(null)
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [scanResult, setScanResult] = useState<string | null>(null)
  // Set when a scan finds nothing, so we can offer to add a product with that barcode.
  const [notFoundBarcode, setNotFoundBarcode] = useState<string | null>(null)
  
  const supabase = createClientComponentClient<Database>()
  const router = useRouter()

  useEffect(() => {
    fetchProducts()
    fetchCategories()
  }, [page, rowsPerPage, filters])

  const fetchProducts = async () => {
    try {
      setLoading(true)

      // The tenant is the seller (seller_id = auth.uid()). Without this filter the
      // page read every row of the shared `products` table — all 790 across all
      // sellers — instead of only the ones this seller uploaded or updated.
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        setError('You must be signed in to view products.')
        return
      }

      let query = supabase
        .from('products')
        .select(`
          *,
          category:categories(*)
        `)
        .eq('seller_id', user.id)
      
      // Apply filters
      if (filters.search) {
        const safeSearch = sanitizePostgRestFilterValue(filters.search)
        query = query.or(`name.ilike.%${safeSearch}%,barcode.ilike.%${safeSearch}%,brand.ilike.%${safeSearch}%`)
      }
      
      if (filters.category) {
        query = query.eq('category_id', filters.category)
      }
      
      if (filters.status) {
        query = query.eq('status', filters.status)
      }
      
      // Get total count with same filters
      let countQuery = supabase
        .from('products')
        .select('*', { count: 'exact', head: true })
        .eq('seller_id', user.id)
      
      if (filters.search) {
        const safeSearch = sanitizePostgRestFilterValue(filters.search)
        countQuery = countQuery.or(`name.ilike.%${safeSearch}%,barcode.ilike.%${safeSearch}%,brand.ilike.%${safeSearch}%`)
      }
      if (filters.category) {
        countQuery = countQuery.eq('category_id', filters.category)
      }
      if (filters.status) {
        countQuery = countQuery.eq('status', filters.status)
      }
      
      // Stock status is derived (stock vs low-stock level), so it cannot be filtered in
      // the query: with that filter on, load all matches and page them here.
      const byStock = !!filters.stockStatus
      const { count } = byStock ? { count: 0 } : await countQuery
      setTotalCount(count || 0)
      const ordered = query.order('created_at', { ascending: false })
      const { data, error } = byStock
        ? await ordered.limit(5000)
        : await ordered.range(page * rowsPerPage, (page + 1) * rowsPerPage - 1)
      
      if (error) throw error
      
      // Map products to expected shape
      const enhancedProducts = (data || []).map((product) => {
        const totalStock = product.stock_available || product.stock_quantity || product.current_stock || 0
        const minStock = product.min_stock_level !== undefined ? product.min_stock_level : (product.min_quantity || 0)
        
        let stockStatus: 'in_stock' | 'low_stock' | 'out_of_stock' = 'out_of_stock'
        if (totalStock > minStock) {
          stockStatus = 'in_stock'
        } else if (totalStock > 0) {
          stockStatus = 'low_stock'
        }
        
        return {
          ...product,
          cost_price: product.cost_price !== undefined ? product.cost_price : 0,
          selling_price: product.selling_price !== undefined ? product.selling_price : (product.price || 0),
          current_stock: totalStock,
          stock_status: stockStatus
        }
      })
      
      if (byStock) {
        const matching = enhancedProducts.filter((p) => p.stock_status === filters.stockStatus)
        setTotalCount(matching.length)
        setProducts(matching.slice(page * rowsPerPage, (page + 1) * rowsPerPage))
      } else {
        setProducts(enhancedProducts)
      }
      
    } catch (err) {
      console.error('Error fetching products:', err)
      setError('Failed to load products')
    } finally {
      setLoading(false)
    }
  }
  
  const fetchCategories = async () => {
    try {
      const { data, error } = await supabase
        .from('categories')
        .select('*')
        .eq('is_active', true)
        .order('name')
      
      if (error) throw error
      setCategories(data || [])
      
    } catch (err) {
      console.error('Error fetching categories:', err)
    }
  }
  
  const handleDeleteProduct = async () => {
    if (!selectedProduct) return
    
    try {
      // erp_products does not exist, so this never deleted anything. Delete from products,
      // or deactivate when the product has history (delete would cascade through the
      // stock ledger and retailers' purchase history).
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) throw new Error('Not signed in')
      if (await productHasHistory(supabase as any, user.id, selectedProduct.id)) {
        const { error } = await supabase.from('products').update({ is_active: false, status: 'inactive' } as any)
          .eq('id', selectedProduct.id).eq('seller_id', user.id)
        if (error) throw error
        toast.success('Product has stock or sales history, so it was marked inactive instead of deleted')
      } else {
        const { error } = await supabase.from('products').delete().eq('id', selectedProduct.id).eq('seller_id', user.id)
        if (error) throw error
        toast.success('Product deleted')
      }
      setDeleteDialogOpen(false)
      setSelectedProduct(null)
      fetchProducts()
      
    } catch (err) {
      console.error('Error deleting product:', err)
      setError(`Failed to delete product: ${(err as any)?.message || 'unknown error'}`)
    }
  }
  
  // Exports every product matching the current filters (not just this page).
  const handleExport = async () => {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    let q = supabase.from('products').select('name, brand, barcode, category, unit, price, mrp, tax_rate, hsn_code, stock_available, min_quantity, status').eq('seller_id', user.id).order('name')
    if (filters.search) {
      const safe = sanitizePostgRestFilterValue(filters.search)
      q = q.or(`name.ilike.%${safe}%,barcode.ilike.%${safe}%,brand.ilike.%${safe}%`)
    }
    if (filters.category) q = q.eq('category_id', filters.category)
    if (filters.status) q = q.eq('status', filters.status)
    const { data, error } = await q
    if (error) return toast.error(error.message)
    if (!data?.length) return toast.error('Nothing to export')
    const header = ['Product', 'Brand', 'Barcode', 'Category', 'Unit', 'Price', 'MRP', 'GST %', 'HSN', 'Stock', 'Low-stock level', 'Status']
    const rows = (data as any[]).map((p) => [p.name, p.brand, p.barcode, p.category, p.unit, p.price, p.mrp, p.tax_rate, p.hsn_code, p.stock_available, p.min_quantity, p.status])
    const blob = new Blob([buildCsv([header, ...rows], { bom: true })], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `products_${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const getStockStatusColor = (status: string) => {
    switch (status) {
      case 'in_stock': return 'success'
      case 'low_stock': return 'warning'
      case 'out_of_stock': return 'error'
      default: return 'default'
    }
  }
  
  const getStockStatusText = (status: string) => {
    switch (status) {
      case 'in_stock': return 'In Stock'
      case 'low_stock': return 'Low Stock'
      case 'out_of_stock': return 'Out of Stock'
      default: return 'Unknown'
    }
  }
  
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR'
    }).format(amount)
  }
  
  const handleFilterChange = (key: keyof ProductFilters, value: string) => {
    setFilters(prev => ({ ...prev, [key]: value }))
    setPage(0) // Reset to first page when filtering
  }
  
  const clearFilters = () => {
    setFilters({
      search: '',
      category: '',
      status: '',
      stockStatus: ''
    })
    setPage(0)
  }

  const handleBarcodeScanned = async (barcode: string) => {
    const code = barcode.trim()
    setScanResult(code)
    setScannerOpen(false)
    setNotFoundBarcode(null)

    if (!code) {
      setScanResult(null)
      return
    }

    try {
      // The tenant is the seller (seller_id = auth.uid()), not a company. The previous
      // version looked up an unowned `companies` row and passed its id; the search then
      // ran against a non-existent erp_products table. Resolve the real seller instead.
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        setError('You must be signed in to scan products.')
        return
      }

      const { products: found, error: searchError } = await searchProductByBarcode(
        supabase,
        code,
        user.id
      )

      if (searchError) {
        setError('Error searching for product: ' + ((searchError as any)?.message || 'Unknown error'))
        return
      }

      if (found.length === 0) {
        // Not in the catalogue. Offer to add it rather than dead-ending — the scanned
        // code is carried into the new-product form via the query string.
        setNotFoundBarcode(code)
        setFilters(prev => ({ ...prev, search: code }))
      } else {
        setFilters(prev => ({ ...prev, search: code }))
        setError(null)
      }
    } catch (err) {
      console.error('Error in barcode search:', err)
      setError('Failed to search for product')
    }

    setPage(0)

    setTimeout(() => {
      setScanResult(null)
    }, 5000)
  }

  if (loading && products.length === 0) {
    return (
      <Box>
        <Typography variant="h4" gutterBottom>Products</Typography>
        <LinearProgress />
        <Typography sx={{ mt: 2 }}>Loading products...</Typography>
      </Box>
    )
  }

  return (
    <Box>
      {/* Header */}
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Box>
          <Typography variant="h4" gutterBottom>
            Products
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Manage your product catalog and inventory
          </Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 1 }}>
          <Button
            variant="outlined"
            startIcon={<QrCodeScanner />}
            onClick={() => setScannerOpen(true)}
          >
            Scan Barcode
          </Button>
          <Button
            variant="outlined"
            startIcon={<Download />}
            onClick={handleExport}
          >
            Export
          </Button>
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={() => router.push('/erp/inventory/products/new')}
          >
            Add Product
          </Button>
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      {scanResult && !notFoundBarcode && (
        <Alert severity="success" sx={{ mb: 3 }}>
          Barcode scanned: {scanResult} - Searching products...
        </Alert>
      )}

      {notFoundBarcode && (
        <Alert
          severity="info"
          sx={{ mb: 3 }}
          onClose={() => setNotFoundBarcode(null)}
          action={
            <Button
              color="inherit"
              size="small"
              onClick={() =>
                router.push(
                  `/erp/inventory/products/new?barcode=${encodeURIComponent(notFoundBarcode)}`
                )
              }
            >
              Add Product
            </Button>
          }
        >
          No product found with barcode {notFoundBarcode}. Add it to your catalogue?
        </Alert>
      )}

      {/* Filters */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={3}>
              <TextField
                fullWidth
                placeholder="Search products..."
                value={filters.search}
                onChange={(e) => handleFilterChange('search', e.target.value)}
                InputProps={{
                  startAdornment: (
                    <InputAdornment position="start">
                      <Search />
                    </InputAdornment>
                  )
                }}
              />
            </Grid>
            <Grid item xs={12} md={2}>
              <FormControl fullWidth>
                <InputLabel>Category</InputLabel>
                <Select
                  value={filters.category}
                  onChange={(e) => handleFilterChange('category', e.target.value)}
                  label="Category"
                >
                  <MenuItem value="">All Categories</MenuItem>
                  {categories.map((category) => (
                    <MenuItem key={category.id} value={category.id}>
                      {category.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={2}>
              <FormControl fullWidth>
                <InputLabel>Status</InputLabel>
                <Select
                  value={filters.status}
                  onChange={(e) => handleFilterChange('status', e.target.value)}
                  label="Status"
                >
                  <MenuItem value="">All Status</MenuItem>
                  <MenuItem value="active">Active</MenuItem>
                  <MenuItem value="inactive">Inactive</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={2}>
              <FormControl fullWidth>
                <InputLabel>Stock Status</InputLabel>
                <Select
                  value={filters.stockStatus}
                  onChange={(e) => handleFilterChange('stockStatus', e.target.value)}
                  label="Stock Status"
                >
                  <MenuItem value="">All Stock</MenuItem>
                  <MenuItem value="in_stock">In Stock</MenuItem>
                  <MenuItem value="low_stock">Low Stock</MenuItem>
                  <MenuItem value="out_of_stock">Out of Stock</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={3}>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button
                  variant="outlined"
                  startIcon={<FilterList />}
                  onClick={clearFilters}
                >
                  Clear Filters
                </Button>
              </Box>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Products Table */}
      <Card>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Product</TableCell>
                <TableCell>Barcode</TableCell>
                <TableCell>Category</TableCell>
                <TableCell>Price</TableCell>
                <TableCell>Stock</TableCell>
                <TableCell>Status</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {products.map((product) => (
                <TableRow key={product.id} hover>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <Avatar
                        src={product.images?.[0]}
                        sx={{ mr: 2, bgcolor: 'primary.light' }}
                      >
                        <Inventory />
                      </Avatar>
                      <Box>
                        <Typography variant="subtitle2">
                          {product.name}
                        </Typography>
                        <Typography variant="body2" color="text.secondary">
                          {product.brand}
                        </Typography>
                      </Box>
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center' }}>
                      <QrCode sx={{ mr: 1, fontSize: 16, color: 'text.secondary' }} />
                      <Typography variant="body2">
                        {(product as any).barcode || '—'}
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell>
                    {product.category ? (
                      <Chip
                        label={product.category.name}
                        size="small"
                        variant="outlined"
                        icon={<Category />}
                      />
                    ) : (
                      <Typography variant="body2" color="text.secondary">
                        No category
                      </Typography>
                    )}
                  </TableCell>
                  <TableCell>
                    <Box>
                      <Typography variant="subtitle2">
                        {formatCurrency(product.selling_price || 0)}
                      </Typography>
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                      <Typography variant="body2">
                        {product.current_stock || 0}
                      </Typography>
                      <Chip
                        label={getStockStatusText(product.stock_status || 'out_of_stock')}
                        size="small"
                        color={getStockStatusColor(product.stock_status || 'out_of_stock') as any}
                        icon={
                          product.stock_status === 'low_stock' ? <Warning /> :
                          product.stock_status === 'in_stock' ? <CheckCircle /> :
                          <Warning />
                        }
                      />
                    </Box>
                  </TableCell>
                  <TableCell>
                    <Chip
                      label={product.status}
                      size="small"
                      color={product.status === 'active' ? 'success' : 'default'}
                    />
                  </TableCell>
                  <TableCell align="right">
                    <IconButton
                      onClick={(e) => {
                        setActionMenuAnchor(e.currentTarget)
                        setSelectedProductId(product.id)
                        setSelectedProduct(product)
                      }}
                    >
                      <MoreVert />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
        
        <TablePagination
          component="div"
          count={totalCount}
          page={page}
          onPageChange={(_, newPage) => setPage(newPage)}
          rowsPerPage={rowsPerPage}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(parseInt(e.target.value, 10))
            setPage(0)
          }}
          rowsPerPageOptions={[5, 10, 25, 50]}
        />
      </Card>

      {/* Action Menu */}
      <Menu
        anchorEl={actionMenuAnchor}
        open={Boolean(actionMenuAnchor)}
        onClose={() => setActionMenuAnchor(null)}
      >
        <MenuItem
          onClick={() => {
            // /erp/inventory/products/[id] and /[id]/edit never existed (404).
            router.push(`/erp/inventory/products/new?id=${selectedProductId}`)
            setActionMenuAnchor(null)
          }}
        >
          <ListItemIcon><Edit /></ListItemIcon>
          <ListItemText>Edit Product</ListItemText>
        </MenuItem>
        <Divider />
        <MenuItem
          onClick={() => {
            setDeleteDialogOpen(true)
            setActionMenuAnchor(null)
          }}
          sx={{ color: 'error.main' }}
        >
          <ListItemIcon><Delete color="error" /></ListItemIcon>
          <ListItemText>Delete Product</ListItemText>
        </MenuItem>
      </Menu>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onClose={() => setDeleteDialogOpen(false)}>
        <DialogTitle>Delete Product</DialogTitle>
        <DialogContent>
          <Typography>
            Delete &quot;{selectedProduct?.name}&quot;? A product with stock or sales history is marked inactive instead, so its history is kept.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDeleteDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleDeleteProduct} color="error" variant="contained">
            Delete
          </Button>
        </DialogActions>
      </Dialog>

      {/* Floating Action Button */}
      <Fab
        color="primary"
        sx={{ position: 'fixed', bottom: 16, right: 16 }}
        onClick={() => router.push('/erp/inventory/products/new')}
      >
        <Add />
      </Fab>

      {/* Barcode Scanner */}
      <BarcodeScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleBarcodeScanned}
        title="Scan Product Barcode"
      />
    </Box>
  )
}