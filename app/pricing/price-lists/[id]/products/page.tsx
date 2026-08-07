// @ts-nocheck
'use client';

import { useState, useEffect } from 'react';
import { useRouter, useParams } from 'next/navigation';
import {
  Box,
  Button,
  Card,
  CardContent,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Alert,
  CircularProgress,
  Breadcrumbs,
  Link,
  Autocomplete,
  InputAdornment,
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon,
  ArrowBack as BackIcon,
  Upload as UploadIcon,
} from '@mui/icons-material';
import { ProductPrice, PriceList } from '@/lib/services/pricing-engine';

interface Product {
  id: string;
  name: string;
  sku: string;
  selling_price: number;
}

export default function PriceListProductsPage() {
  const router = useRouter();
  const params = useParams();
  const priceListId = params.id as string;

  const [priceList, setPriceList] = useState<PriceList | null>(null);
  const [productPrices, setProductPrices] = useState<(ProductPrice & { product?: Product })[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [openDialog, setOpenDialog] = useState(false);
  const [openBulkDialog, setOpenBulkDialog] = useState(false);
  const [editingPrice, setEditingPrice] = useState<ProductPrice | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [formData, setFormData] = useState({
    product_id: '',
    price: 0,
    min_quantity: 1,
    max_quantity: '',
    effective_from: new Date().toISOString().split('T')[0],
    effective_to: '',
  });
  const [bulkUpdateData, setBulkUpdateData] = useState({
    adjustment_type: 'percentage',
    adjustment_value: 0,
  });

  useEffect(() => {
    loadData();
  }, [priceListId]);

  const loadData = async () => {
    try {
      setLoading(true);
      
      // Load price list details
      const priceListRes = await fetch(`/api/pricing/price-lists/${priceListId}`);
      if (!priceListRes.ok) throw new Error('Failed to load price list');
      const priceListData = await priceListRes.json();
      setPriceList(priceListData);

      // Load product prices
      const pricesRes = await fetch(`/api/pricing/price-lists/${priceListId}/products`);
      if (!pricesRes.ok) throw new Error('Failed to load product prices');
      const pricesData = await pricesRes.json();
      setProductPrices(pricesData);

      // Load all products for selection
      const productsRes = await fetch('/api/products');
      if (!productsRes.ok) throw new Error('Failed to load products');
      const productsData = await productsRes.json();
      setProducts(productsData);

      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setLoading(false);
    }
  };

  const handleOpenDialog = (price?: ProductPrice & { product?: Product }) => {
    if (price) {
      setEditingPrice(price);
      setSelectedProduct(price.product || null);
      setFormData({
        product_id: price.product_id,
        price: price.price,
        min_quantity: price.min_quantity,
        max_quantity: price.max_quantity?.toString() || '',
        effective_from: price.effective_from,
        effective_to: price.effective_to || '',
      });
    } else {
      setEditingPrice(null);
      setSelectedProduct(null);
      setFormData({
        product_id: '',
        price: 0,
        min_quantity: 1,
        max_quantity: '',
        effective_from: new Date().toISOString().split('T')[0],
        effective_to: '',
      });
    }
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setEditingPrice(null);
    setSelectedProduct(null);
  };

  const handleSave = async () => {
    try {
      const url = editingPrice
        ? `/api/pricing/price-lists/${priceListId}/products/${editingPrice.id}`
        : `/api/pricing/price-lists/${priceListId}/products`;
      
      const method = editingPrice ? 'PUT' : 'POST';
      
      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          max_quantity: formData.max_quantity ? parseInt(formData.max_quantity) : null,
        }),
      });

      if (!response.ok) throw new Error('Failed to save product price');
      
      await loadData();
      handleCloseDialog();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this product price?')) return;
    
    try {
      const response = await fetch(`/api/pricing/price-lists/${priceListId}/products/${id}`, {
        method: 'DELETE',
      });
      
      if (!response.ok) throw new Error('Failed to delete product price');
      
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const handleBulkUpdate = async () => {
    try {
      const response = await fetch(`/api/pricing/price-lists/${priceListId}/products/bulk-update`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(bulkUpdateData),
      });

      if (!response.ok) throw new Error('Failed to update prices');
      
      await loadData();
      setOpenBulkDialog(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update');
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 3 }}>
      <Box mb={3}>
        <Breadcrumbs>
          <Link
            component="button"
            variant="body1"
            onClick={() => router.push('/pricing/price-lists')}
            sx={{ cursor: 'pointer' }}
          >
            Price Lists
          </Link>
          <Typography color="text.primary">{priceList?.name}</Typography>
        </Breadcrumbs>
      </Box>

      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Box>
          <Typography variant="h4">{priceList?.name}</Typography>
          <Typography variant="body2" color="text.secondary">
            {priceList?.description}
          </Typography>
        </Box>
        <Box display="flex" gap={2}>
          <Button
            variant="outlined"
            startIcon={<UploadIcon />}
            onClick={() => setOpenBulkDialog(true)}
          >
            Bulk Update
          </Button>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => handleOpenDialog()}
          >
            Add Product
          </Button>
        </Box>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      <Card>
        <CardContent>
          <TableContainer component={Paper}>
            <Table>
              <TableHead>
                <TableRow>
                  <TableCell>Product</TableCell>
                  <TableCell>SKU</TableCell>
                  <TableCell align="right">Base Price</TableCell>
                  <TableCell align="right">List Price</TableCell>
                  <TableCell align="right">Discount</TableCell>
                  <TableCell align="right">Min Qty</TableCell>
                  <TableCell align="right">Max Qty</TableCell>
                  <TableCell>Effective From</TableCell>
                  <TableCell>Effective To</TableCell>
                  <TableCell align="right">Actions</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {productPrices.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} align="center">
                      <Typography variant="body2" color="text.secondary">
                        No products added to this price list yet.
                      </Typography>
                    </TableCell>
                  </TableRow>
                ) : (
                  productPrices.map((price) => {
                    const basePrice = price.product?.selling_price || 0;
                    const discount = basePrice > 0 ? ((basePrice - price.price) / basePrice * 100) : 0;
                    
                    return (
                      <TableRow key={price.id}>
                        <TableCell>
                          <Typography variant="body2" fontWeight="medium">
                            {price.product?.name || 'Unknown Product'}
                          </Typography>
                        </TableCell>
                        <TableCell>{price.product?.sku || '-'}</TableCell>
                        <TableCell align="right">₹{basePrice.toFixed(2)}</TableCell>
                        <TableCell align="right">
                          <Typography variant="body2" fontWeight="medium">
                            ₹{price.price.toFixed(2)}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Typography
                            variant="body2"
                            color={discount > 0 ? 'success.main' : 'text.secondary'}
                          >
                            {discount > 0 ? `-${discount.toFixed(1)}%` : '-'}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">{price.min_quantity}</TableCell>
                        <TableCell align="right">{price.max_quantity || '-'}</TableCell>
                        <TableCell>
                          {new Date(price.effective_from).toLocaleDateString()}
                        </TableCell>
                        <TableCell>
                          {price.effective_to
                            ? new Date(price.effective_to).toLocaleDateString()
                            : '-'}
                        </TableCell>
                        <TableCell align="right">
                          <IconButton
                            size="small"
                            onClick={() => handleOpenDialog(price)}
                            title="Edit"
                          >
                            <EditIcon />
                          </IconButton>
                          <IconButton
                            size="small"
                            onClick={() => handleDelete(price.id)}
                            title="Delete"
                          >
                            <DeleteIcon />
                          </IconButton>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </TableContainer>
        </CardContent>
      </Card>

      {/* Add/Edit Product Price Dialog */}
      <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth="sm" fullWidth>
        <DialogTitle>
          {editingPrice ? 'Edit Product Price' : 'Add Product Price'}
        </DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Autocomplete
              options={products}
              getOptionLabel={(option) => `${option.name} (${option.sku})`}
              value={selectedProduct}
              onChange={(_, newValue) => {
                setSelectedProduct(newValue);
                setFormData({ ...formData, product_id: newValue?.id || '' });
              }}
              disabled={!!editingPrice}
              renderInput={(params) => (
                <TextField {...params} label="Product" required />
              )}
            />
            <TextField
              label="Price"
              type="number"
              value={formData.price}
              onChange={(e) => setFormData({ ...formData, price: parseFloat(e.target.value) })}
              fullWidth
              required
              InputProps={{
                startAdornment: <InputAdornment position="start">₹</InputAdornment>,
              }}
            />
            <Box display="flex" gap={2}>
              <TextField
                label="Min Quantity"
                type="number"
                value={formData.min_quantity}
                onChange={(e) => setFormData({ ...formData, min_quantity: parseInt(e.target.value) })}
                fullWidth
                required
              />
              <TextField
                label="Max Quantity"
                type="number"
                value={formData.max_quantity}
                onChange={(e) => setFormData({ ...formData, max_quantity: e.target.value })}
                fullWidth
                helperText="Leave empty for unlimited"
              />
            </Box>
            <TextField
              label="Effective From"
              type="date"
              value={formData.effective_from}
              onChange={(e) => setFormData({ ...formData, effective_from: e.target.value })}
              fullWidth
              required
              InputLabelProps={{ shrink: true }}
            />
            <TextField
              label="Effective To"
              type="date"
              value={formData.effective_to}
              onChange={(e) => setFormData({ ...formData, effective_to: e.target.value })}
              fullWidth
              InputLabelProps={{ shrink: true }}
              helperText="Leave empty for no end date"
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseDialog}>Cancel</Button>
          <Button
            onClick={handleSave}
            variant="contained"
            disabled={!formData.product_id || formData.price <= 0}
          >
            {editingPrice ? 'Update' : 'Add'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Bulk Update Dialog */}
      <Dialog open={openBulkDialog} onClose={() => setOpenBulkDialog(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Bulk Price Update</DialogTitle>
        <DialogContent>
          <Box sx={{ pt: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
            <Alert severity="info">
              This will update all product prices in this price list.
            </Alert>
            <Autocomplete
              options={['percentage', 'fixed']}
              value={bulkUpdateData.adjustment_type}
              onChange={(_, newValue) =>
                setBulkUpdateData({ ...bulkUpdateData, adjustment_type: newValue || 'percentage' })
              }
              renderInput={(params) => <TextField {...params} label="Adjustment Type" />}
            />
            <TextField
              label="Adjustment Value"
              type="number"
              value={bulkUpdateData.adjustment_value}
              onChange={(e) =>
                setBulkUpdateData({ ...bulkUpdateData, adjustment_value: parseFloat(e.target.value) })
              }
              fullWidth
              helperText={
                bulkUpdateData.adjustment_type === 'percentage'
                  ? 'Enter percentage (e.g., 10 for 10% increase, -5 for 5% decrease)'
                  : 'Enter fixed amount (e.g., 100 to add ₹100, -50 to subtract ₹50)'
              }
              InputProps={{
                startAdornment: (
                  <InputAdornment position="start">
                    {bulkUpdateData.adjustment_type === 'percentage' ? '%' : '₹'}
                  </InputAdornment>
                ),
              }}
            />
          </Box>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenBulkDialog(false)}>Cancel</Button>
          <Button onClick={handleBulkUpdate} variant="contained">
            Update All Prices
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
