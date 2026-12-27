'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  TextField,
  Grid,
  Autocomplete,
  Chip,
  ToggleButtonGroup,
  ToggleButton,
  Divider,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  InputAdornment,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Avatar,
  Menu,
  ListItemIcon,
  ListItemText,
  Fab,
  Alert,
  LinearProgress
} from '@mui/material';
import {
  Add,
  Search,
  FilterList,
  MoreVert,
  Edit,
  Delete,
  Visibility,
  VisibilityOff,
  Warning,
  CheckCircle,
  Inventory2,
  CloudOff,
  CloudQueue,
  QrCode2
} from '@mui/icons-material';
import { useAuth } from '../../contexts/AuthContext';
import {
  HsnCode,
  HsnSuggestion,
  loadHsnCatalog,
  lookupHsnCode,
  searchHsnCodes,
  suggestForCategory,
} from '@/lib/services/hsn-catalog';
import { useOfflineProducts } from '../../hooks/useOfflineProducts';
import { createClient } from '@/lib/supabase';
import { setProductStock } from '@/lib/services/stock-ledger';
import { productHasHistory } from '@/lib/services/product-history';
import {
  CachedProduct,
  PENDING_FLAG,
  createProduct,
  deleteProduct,
  updateProduct,
} from '../../lib/repositories/products-repository';
import { toast } from 'react-hot-toast';
import { getPricesIncludeGstDefault } from '@/lib/repositories/erp-modules';
import { MainLayout } from '../../components/layout';
import PackBarcodesDialog from '@/components/erp/PackBarcodesDialog';

interface ProductFormData {
  name: string;
  description: string;
  category: string;
  price: number;
  /**
   * Whether `price` already contains the GST.
   *
   * A toggle rather than something inferred: the two are indistinguishable from the number
   * alone, and getting it backwards is a money error in both directions — an inclusive
   * price treated as exclusive over-charges the customer by the tax, and an exclusive one
   * treated as inclusive under-collects it.
   */
  tax_inclusive: boolean;
  /** Total GST percentage. NULL is rejected at billing time for a registered seller. */
  tax_rate: number | null;
  hsn_code: string;
  stock_available: number;
  unit: string;
  min_order_quantity: number;
  status: 'active' | 'inactive';
}

const initialFormData: ProductFormData = {
  name: '',
  description: '',
  category: '',
  price: 0,
  // Defaults to INCLUSIVE, matching the products.tax_inclusive column default set by
  // migration 20260916000008. This catalogue quotes MRP-style prices that already contain
  // the GST, so a new product created with the form's default is correct without the
  // operator having to remember to flip the toggle.
  tax_inclusive: true,
  tax_rate: null,
  hsn_code: '',
  stock_available: 0,
  unit: 'piece',
  min_order_quantity: 1,
  status: 'active'
};

/** Used only when the `categories` table cannot be read (offline, or not provisioned). */
const DEFAULT_CATEGORIES = [
  'Grains & Cereals',
  'Pulses & Legumes',
  'Spices & Seasonings',
  'Oils & Fats',
  'Dairy Products',
  'Beverages',
  'Snacks & Confectionery',
  'Personal Care',
  'Household Items',
  'Other'
];

const units = ['piece', 'kg', 'gram', 'liter', 'ml', 'packet', 'box', 'dozen'];

export default function ProductsPage() {
  const { user } = useAuth();
  const {
    products,
    loading,
    isOnline,
    usingCache,
    pendingCount,
    reload: fetchProducts,
  } = useOfflineProducts(user?.id);
  const [searchTerm, setSearchTerm] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [catalogCategories, setCatalogCategories] = useState<string[] | null>(null);

  // Categories come from the `categories` table, falling back to the built-in list.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const { data, error } = await createClient()
          .from('categories')
          .select('name')
          .order('name');
        if (error) throw error;
        const names = (data || [])
          .map((row: any) => String(row?.name ?? '').trim())
          .filter(Boolean);
        if (!cancelled && names.length > 0) setCatalogCategories(names);
      } catch (error) {
        console.warn('[products] Using built-in categories:', (error as any)?.message ?? error);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  const [statusFilter, setStatusFilter] = useState('all');
  const [openDialog, setOpenDialog] = useState(false);
  const [packProduct, setPackProduct] = useState<CachedProduct | null>(null);
  const [editingProduct, setEditingProduct] = useState<CachedProduct | null>(null);
  const [formData, setFormData] = useState<ProductFormData>(initialFormData);
  // The seller's "prices include GST" setting (ERP Settings) is the default for new products.
  const [defaultInclusive, setDefaultInclusive] = useState(true);
  useEffect(() => {
    if (!user?.id) return;
    getPricesIncludeGstDefault(user.id).then((v) => {
      setDefaultInclusive(v);
      // Apply to a blank add form that is not being edited.
      setFormData((f) => (f === initialFormData ? { ...f, tax_inclusive: v } : f));
    });
  }, [user?.id]);
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [selectedProduct, setSelectedProduct] = useState<CachedProduct | null>(null);

  /** Suggested HSN/rate for the chosen category. Null when the category is unmapped. */
  const [hsnSuggestion, setHsnSuggestion] = useState<HsnSuggestion | null>(null);
  /** Options for the manual HSN picker. */
  const [hsnOptions, setHsnOptions] = useState<HsnCode[]>([]);
  /** The master row for whatever HSN is currently entered, to show its rate and caveat. */
  const [hsnDetail, setHsnDetail] = useState<HsnCode | null>(null);

  // Warm the catalogue once so the picker and the auto-fill work offline afterwards.
  useEffect(() => {
    loadHsnCatalog().then((c) => setHsnOptions(c.codes.slice(0, 20)));
  }, []);

  /**
   * AUTOMATIC population.
   *
   * Fills HSN and rate from the category default, but ONLY into empty fields — a value the
   * seller typed, or one already on the product being edited, is never overwritten. That
   * is the difference between a helpful default and a destructive one.
   */
  const applyCategory = async (category: string) => {
    setFormData((prev) => ({ ...prev, category }));

    const suggestion = await suggestForCategory(category);
    setHsnSuggestion(suggestion);
    if (!suggestion) return;

    setFormData((prev) => ({
      ...prev,
      hsn_code: prev.hsn_code.trim() ? prev.hsn_code : suggestion.hsn_code,
      tax_rate: prev.tax_rate ?? suggestion.tax_rate,
    }));
  };

  /** Keep the rate and caveat beside whatever HSN is entered, typed or picked. */
  useEffect(() => {
    let active = true;
    lookupHsnCode(formData.hsn_code).then((row) => {
      if (active) setHsnDetail(row);
    });
    return () => {
      active = false;
    };
  }, [formData.hsn_code]);

  const handleSubmit = async () => {
    if (!user) return;

    // Validate required fields
    if (!formData.name.trim()) {
      toast.error('Product name is required');
      return;
    }
    if (!formData.category) {
      toast.error('Category is required');
      return;
    }
    if (formData.price <= 0) {
      toast.error('Price must be greater than 0');
      return;
    }
    if (formData.stock_available < 0) {
      toast.error('Stock quantity cannot be negative');
      return;
    }
    if (formData.min_order_quantity <= 0) {
      toast.error('Minimum order quantity must be greater than 0');
      return;
    }

    try {
      // The table carries both a `status` text column and an `is_active` boolean, and the
      // rest of this page reads `is_active`. Write both, otherwise a product created here
      // renders as inactive and is hidden by the Active filter.
      // Stock is not a product column to write: products.stock_available is a rollup of
      // the stock ledger (inventory_stock). Writing it directly showed the number here
      // while POS and invoicing still saw 0. The quantity is posted to the ledger below.
      const { stock_available: targetStock, ...fields } = formData;
      const productData = {
        ...fields,
        // Normalised to NULL: '' is not a missing HSN, it is a blank one, and it would
        // render as an empty HSN column in GSTR-1 instead of being flagged as unset.
        hsn_code: formData.hsn_code.trim() || null,
        // Saving through this form IS the human confirmation the flag exists to record, so
        // clear it. This is what makes the flag decay to zero as the catalogue is reviewed
        // rather than becoming another field to maintain.
        price_review_required: false,
        is_active: formData.status === 'active',
        seller_id: user.id,
        updated_at: new Date().toISOString()
      };

      const result = editingProduct
        ? await updateProduct(editingProduct.id, productData)
        : await createProduct({ ...productData, stock_available: 0 } as any);
      const productId = editingProduct?.id ?? result.product.id;
      const stockChanged = Number(targetStock) !== Number(editingProduct?.stock_available ?? 0);
      if (result.queued) {
        toast.success(
          stockChanged
            ? 'Saved on this device. It will sync when you are back online; set the stock again then.'
            : 'Saved on this device. It will sync when you are back online.'
        );
      } else {
        if (stockChanged) {
          try {
            await setProductStock(
              createClient() as any,
              user.id,
              productId,
              Number(targetStock) || 0,
              editingProduct ? 'Stock edited on Products page' : 'Opening stock'
            );
          } catch (stockError: any) {
            toast.error(`Product saved, but the stock was not updated: ${stockError?.message || 'unknown error'}`);
          }
        }
        toast.success(editingProduct ? 'Product updated successfully' : 'Product added successfully');
      }

      setOpenDialog(false);
      setEditingProduct(null);
      setFormData({ ...initialFormData, tax_inclusive: defaultInclusive });
      fetchProducts();
    } catch (error: any) {
      console.error('Error saving product:', error);
      if (error?.code === '23505') {
        toast.error('A product with this name already exists');
      } else if (error?.code === '23502') {
        toast.error('Missing required field: ' + error.details);
      } else {
        toast.error('Error saving product: ' + (error?.message || 'Unknown error'));
      }
    }
  };

  const handleEdit = (product: CachedProduct) => {
    setEditingProduct(product);
    setFormData({
      name: product.name,
      description: product.description || '',
      category: product.category || '',
      price: product.price || 0,
      tax_inclusive: Boolean(product.tax_inclusive),
      tax_rate: product.tax_rate ?? null,
      hsn_code: product.hsn_code || '',
      stock_available: product.stock_available || 0,
      unit: product.unit || 'piece',
      min_order_quantity: product.min_order_quantity || 1,
      status: product.is_active ? 'active' : 'inactive'
    });
    setOpenDialog(true);
    // Close the menu but keep the selection the dialog works on.
    setAnchorEl(null);
  };

  const handleDelete = async (product: CachedProduct) => {
    try {
      // A product with stock movements, invoices or retailer purchases is deactivated:
      // deleting it would cascade through the stock ledger and purchase history.
      if (user?.id && !product[PENDING_FLAG] && (await productHasHistory(createClient() as any, user.id, product.id))) {
        if (!confirm(`"${product.name}" has stock or sales history, so it cannot be deleted. Mark it inactive instead? It will be hidden from POS, invoices and DukaaOn.`)) {
          handleMenuClose();
          return;
        }
        await updateProduct(product.id, { is_active: false, status: 'inactive' });
        toast.success('Product marked inactive');
        fetchProducts();
        handleMenuClose();
        return;
      }
      if (!confirm('Are you sure you want to delete this product?')) {
        handleMenuClose();
        return;
      }
      const { queued } = await deleteProduct(product.id);
      toast.success(
        queued
          ? 'Deleted on this device. It will sync when you are back online.'
          : 'Product deleted successfully'
      );
      fetchProducts();
    } catch (error) {
      console.error('Error deleting product:', error);
      toast.error('Failed to delete product');
    }
    handleMenuClose();
  };

  const handleToggleStatus = async (product: CachedProduct) => {
    try {
      const newStatus = product.is_active ? false : true;
      const { queued } = await updateProduct(product.id, {
        is_active: newStatus,
        status: newStatus ? 'active' : 'inactive'
      });

      toast.success(
        queued
          ? `Product ${newStatus ? 'activated' : 'deactivated'} on this device. It will sync when you are back online.`
          : `Product ${newStatus ? 'activated' : 'deactivated'}`
      );
      fetchProducts();
    } catch (error) {
      console.error('Error updating product status:', error);
      toast.error('Failed to update product status');
    }
    handleMenuClose();
  };

  const handleMenuOpen = (event: React.MouseEvent<HTMLElement>, product: CachedProduct) => {
    setAnchorEl(event.currentTarget);
    setSelectedProduct(product);
  };

  const handleMenuClose = () => {
    setAnchorEl(null);
    setSelectedProduct(null);
  };

  // Every category already used by this seller's products is always offered. A product
  // whose category was not in the fixed list used to be silently re-categorised on edit,
  // because the Select could not show its current value.
  const categories = useMemo(() => {
    const set = new Set<string>(catalogCategories ?? DEFAULT_CATEGORIES);
    for (const product of products) {
      if (product?.category) set.add(String(product.category));
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [catalogCategories, products]);

  const dialogCategories =
    formData.category && !categories.includes(formData.category)
      ? [formData.category, ...categories]
      : categories;

  const filteredProducts = products.filter(product => {
    const matchesSearch = product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         (product.category || '').toLowerCase().includes(searchTerm.toLowerCase());
    const matchesCategory = !categoryFilter || product.category === categoryFilter;
    const matchesStatus = statusFilter === 'all' || 
                         (statusFilter === 'active' && product.is_active) ||
        (statusFilter === 'inactive' && !product.is_active) ||
                         (statusFilter === 'low_stock' && (product.stock_available || 0) < 10) ||
        (statusFilter === 'needs_price' && Boolean(product.price_review_required));
    
    return matchesSearch && matchesCategory && matchesStatus;
  });

  const getStockStatus = (quantity: number) => {
    if (quantity === 0) return { label: 'Out of Stock', color: 'error' as const };
    if (quantity < 10) return { label: 'Low Stock', color: 'warning' as const };
    return { label: 'In Stock', color: 'success' as const };
  };

  return (
    <MainLayout>
      <Box sx={{ p: 3 }}>
        {/* Header */}
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
          <Box>
            <Typography variant="h4" gutterBottom>
              Products
            </Typography>
            <Typography variant="body1" color="text.secondary">
              Manage your product inventory
            </Typography>
          </Box>
          <Button
            variant="contained"
            startIcon={<Add />}
            onClick={() => setOpenDialog(true)}
            size="large"
          >
            Add Product
          </Button>
        </Box>

        {/* Offline / pending-sync status */}
        {!isOnline && (
          <Alert severity="warning" icon={<CloudOff />} sx={{ mb: 3 }}>
            You are offline. Products shown are the last copy saved on this device, and any
            changes you make are stored here and uploaded automatically once you reconnect.
          </Alert>
        )}
        {isOnline && pendingCount > 0 && (
          <Alert severity="info" icon={<CloudQueue />} sx={{ mb: 3 }}>
            {pendingCount} product {pendingCount === 1 ? 'change is' : 'changes are'} waiting
            to upload. This happens automatically.
          </Alert>
        )}
        {isOnline && pendingCount === 0 && usingCache && (
          <Alert severity="warning" icon={<CloudOff />} sx={{ mb: 3 }}>
            Could not reach the server, so this list may be out of date. Showing the copy
            saved on this device.
          </Alert>
        )}

        {/* Stats Cards */}
        <Grid container spacing={3} sx={{ mb: 3 }}>
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Box>
                    <Typography color="text.secondary" gutterBottom>
                      Total Products
                    </Typography>
                    <Typography variant="h4">
                      {products.length}
                    </Typography>
                  </Box>
                  <Inventory2 color="primary" sx={{ fontSize: 40 }} />
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Box>
                    <Typography color="text.secondary" gutterBottom>
                      Active Products
                    </Typography>
                    <Typography variant="h4">
                      {products.filter(p => p.is_active).length}
                    </Typography>
                  </Box>
                  <CheckCircle color="success" sx={{ fontSize: 40 }} />
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Box>
                    <Typography color="text.secondary" gutterBottom>
                      Low Stock
                    </Typography>
                    <Typography variant="h4">
                      {products.filter(p => (p.stock_available || 0) < 10).length}
                    </Typography>
                  </Box>
                  <Warning color="warning" sx={{ fontSize: 40 }} />
                </Box>
              </CardContent>
            </Card>
          </Grid>
          <Grid item xs={12} sm={6} md={3}>
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                  <Box>
                    <Typography color="text.secondary" gutterBottom>
                      Out of Stock
                    </Typography>
                    <Typography variant="h4">
                      {products.filter(p => (p.stock_available || 0) === 0).length}
                    </Typography>
                  </Box>
                  <Warning color="error" sx={{ fontSize: 40 }} />
                </Box>
              </CardContent>
            </Card>
          </Grid>
        </Grid>

        {/* Discoverability: nobody finds a filter they do not know exists. */}
        {products.some((p) => p.price_review_required) && (
          <Alert
            severity="warning"
            sx={{ mb: 3 }}
            action={
              <Button
                size="small"
                color="inherit"
                onClick={() => setStatusFilter('needs_price')}
              >
                Review them
              </Button>
            }
          >
            {products.filter((p) => p.price_review_required).length} products have an
            unconfirmed price and cannot be sold until it is set.
          </Alert>
        )}

        {/* Filters */}
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Grid container spacing={2} alignItems="center">
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth
                  placeholder="Search products..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <Search />
                      </InputAdornment>
                    ),
                  }}
                />
              </Grid>
              <Grid item xs={12} md={3}>
                <FormControl fullWidth>
                  <InputLabel>Category</InputLabel>
                  <Select
                    value={categoryFilter}
                    label="Category"
                    onChange={(e) => setCategoryFilter(e.target.value)}
                  >
                    <MenuItem value="">All Categories</MenuItem>
                    {categories.map((category) => (
                      <MenuItem key={category} value={category}>
                        {category}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={3}>
                <FormControl fullWidth>
                  <InputLabel>Status</InputLabel>
                  <Select
                    value={statusFilter}
                    label="Status"
                    onChange={(e) => setStatusFilter(e.target.value)}
                  >
                    <MenuItem value="all">All Products</MenuItem>
                    <MenuItem value="active">Active</MenuItem>
                    <MenuItem value="inactive">Inactive</MenuItem>
                    <MenuItem value="low_stock">Low Stock</MenuItem>
                    {/* The worklist: everything blocked from being sold until priced. */}
                    <MenuItem value="needs_price">Needs a price</MenuItem>
                  </Select>
                </FormControl>
              </Grid>
            </Grid>
          </CardContent>
        </Card>

        {/* Products Table */}
        <Card>
          <CardContent sx={{ p: 0 }}>
            {loading ? (
              <Box sx={{ p: 3 }}>
                <LinearProgress />
                <Typography sx={{ mt: 2, textAlign: 'center' }}>Loading products...</Typography>
              </Box>
            ) : filteredProducts.length === 0 ? (
              <Box sx={{ p: 6, textAlign: 'center' }}>
                <Inventory2 sx={{ fontSize: 64, color: 'text.secondary', mb: 2 }} />
                <Typography variant="h6" color="text.secondary" gutterBottom>
                  No products found
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
                  {products.length === 0 ? 'Start by adding your first product' : 'Try adjusting your filters'}
                </Typography>
                {products.length === 0 && (
                  <Button
                    variant="contained"
                    startIcon={<Add />}
                    onClick={() => setOpenDialog(true)}
                  >
                    Add Product
                  </Button>
                )}
              </Box>
            ) : (
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Product</TableCell>
                      <TableCell>Category</TableCell>
                      <TableCell>Price</TableCell>
                      <TableCell>Stock</TableCell>
                      <TableCell>Status</TableCell>
                      <TableCell align="right">Actions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {filteredProducts.map((product) => {
                      const stockStatus = getStockStatus(product.stock_available || 0);
                      return (
                        <TableRow key={product.id} hover>
                          <TableCell>
                            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
                              <Avatar
                                src={product.image_url}
                                sx={{ width: 40, height: 40 }}
                              >
                                {product.name.charAt(0)}
                              </Avatar>
                              <Box>
                                <Typography variant="subtitle2">
                                  {product.name}
                                </Typography>
                                <Typography variant="body2" color="text.secondary">
                                  {product.description}
                                </Typography>
                              </Box>
                            </Box>
                          </TableCell>
                          <TableCell>
                            <Chip label={product.category} size="small" variant="outlined" />
                          </TableCell>
                          <TableCell>
                            <Typography variant="subtitle2">
                              ₹{(product.price || 0).toLocaleString()}
                            </Typography>
                            {/* Named as unconfirmed rather than "cheap": the POS refuses to
                                sell this, so the row has to say why. */}
                            {product.price_review_required && (
                              <Chip
                                label="Price not confirmed"
                                size="small"
                                color="warning"
                                sx={{ mt: 0.5 }}
                              />
                            )}
                            <Typography variant="body2" color="text.secondary">
                              per {product.unit}
                            </Typography>
                          </TableCell>
                          <TableCell>
                            <Box>
                              <Typography variant="subtitle2">
                                {product.stock_available || 0} {product.unit}s
                              </Typography>
                              <Chip
                                label={stockStatus.label}
                                size="small"
                                color={stockStatus.color}
                                variant="outlined"
                              />
                            </Box>
                          </TableCell>
                          <TableCell>
                            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5, alignItems: 'flex-start' }}>
                              <Chip
                                label={product.is_active ? 'Active' : 'Inactive'}
                                size="small"
                                color={product.is_active ? 'success' : 'default'}
                                variant={product.is_active ? 'filled' : 'outlined'}
                              />
                              {product[PENDING_FLAG] && (
                                <Chip
                                  label="Not uploaded yet"
                                  size="small"
                                  color="warning"
                                  variant="outlined"
                                  icon={<CloudQueue />}
                                />
                              )}
                            </Box>
                          </TableCell>
                          <TableCell align="right">
                            <IconButton
                              onClick={(e) => handleMenuOpen(e, product)}
                            >
                              <MoreVert />
                            </IconButton>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </CardContent>
        </Card>

        {/* Action Menu */}
        <Menu
          anchorEl={anchorEl}
          open={Boolean(anchorEl)}
          onClose={handleMenuClose}
        >
          <MenuItem onClick={() => selectedProduct && handleEdit(selectedProduct)}>
            <ListItemIcon>
              <Edit fontSize="small" />
            </ListItemIcon>
            <ListItemText>Edit</ListItemText>
          </MenuItem>
          <MenuItem
            onClick={() => {
              if (selectedProduct) setPackProduct(selectedProduct);
              handleMenuClose();
            }}
            disabled={!selectedProduct || Boolean(selectedProduct?.[PENDING_FLAG])}
          >
            <ListItemIcon>
              <QrCode2 fontSize="small" />
            </ListItemIcon>
            <ListItemText>Pack barcodes</ListItemText>
          </MenuItem>
          <MenuItem onClick={() => selectedProduct && handleToggleStatus(selectedProduct)}>
            <ListItemIcon>
              {selectedProduct?.is_active ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
            </ListItemIcon>
            <ListItemText>
              {selectedProduct?.is_active ? 'Deactivate' : 'Activate'}
            </ListItemText>
          </MenuItem>
          <MenuItem onClick={() => selectedProduct && handleDelete(selectedProduct)}>
            <ListItemIcon>
              <Delete fontSize="small" />
            </ListItemIcon>
            <ListItemText>Delete</ListItemText>
          </MenuItem>
        </Menu>

        {user?.id && packProduct && (
          <PackBarcodesDialog
            open
            onClose={() => setPackProduct(null)}
            sellerId={user.id}
            productId={packProduct.id}
            productName={packProduct.name}
            productBarcode={(packProduct as any).barcode ?? null}
            unit={packProduct.unit ?? null}
          />
        )}

        {/* Add/Edit Product Dialog */}
        <Dialog open={openDialog} onClose={() => setOpenDialog(false)} maxWidth="md" fullWidth>
          <DialogTitle>
            {editingProduct ? 'Edit Product' : 'Add New Product'}
          </DialogTitle>
          <DialogContent>
            <Grid container spacing={3} sx={{ mt: 1 }}>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Product Name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <FormControl fullWidth required>
                  <InputLabel>Category</InputLabel>
                  <Select
                    value={formData.category}
                    label="Category"
                    // Drives the automatic HSN/rate fill. applyCategory only writes into
                    // empty fields, so this never clobbers a value already entered.
                    onChange={(e) => applyCategory(e.target.value)}
                  >
                    {dialogCategories.map((category) => (
                      <MenuItem key={category} value={category}>
                        {category}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  multiline
                  rows={3}
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth
                  label="Price"
                  type="number"
                  value={formData.price}
                  onChange={(e) => setFormData({ ...formData, price: Number(e.target.value) })}
                  InputProps={{
                    startAdornment: <InputAdornment position="start">₹</InputAdornment>,
                  }}
                  required
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth
                  label="Stock Quantity"
                  type="number"
                  value={formData.stock_available}
                      onChange={(e) => setFormData({ ...formData, stock_available: Number(e.target.value) })}
                  required
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <FormControl fullWidth required>
                  <InputLabel>Unit</InputLabel>
                  <Select
                    value={formData.unit}
                    label="Unit"
                    onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                  >
                    {units.map((unit) => (
                      <MenuItem key={unit} value={unit}>
                        {unit}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Minimum Order Quantity"
                  type="number"
                  value={formData.min_order_quantity}
                  onChange={(e) => setFormData({ ...formData, min_order_quantity: Number(e.target.value) })}
                  required
                />
              </Grid>

              {/* GST */}
              <Grid item xs={12}>
                <Divider sx={{ mt: 1 }}>
                  <Chip label="GST" size="small" />
                </Divider>
              </Grid>

              <Grid item xs={12} md={4}>
                <FormControl fullWidth>
                  <InputLabel>GST Rate</InputLabel>
                  <Select
                    value={formData.tax_rate ?? ''}
                    label="GST Rate"
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        tax_rate: e.target.value === '' ? null : Number(e.target.value),
                      })
                    }
                  >
                    {/*
                      Current slabs only. GST 2.0 (effective 22 September 2025) collapsed
                      the six-slab structure into 5% and 18%, with 40% for demerit goods,
                      so 12% and 28% are NOT offered — listing a retired slab invites
                      someone to pick it. 0.25% and 3% are kept for bullion and precious
                      stones, which retain their own rates.

                      0% is a real, meaningful choice (exempt and nil-rated goods) and is
                      deliberately distinct from "Not set", which blocks billing rather
                      than silently charging nothing.
                    */}
                    <MenuItem value="">Not set</MenuItem>
                    {[0, 0.25, 3, 5, 18, 40].map((rate) => (
                      <MenuItem key={rate} value={rate}>
                        {rate === 0
                          ? '0% (exempt / nil-rated)'
                          : rate === 40
                            ? '40% (demerit / luxury)'
                            : `${rate}%`}
                      </MenuItem>
                    ))}
                  </Select>
                </FormControl>
              </Grid>

              <Grid item xs={12} md={4}>
                {/*
                  MANUAL entry, with search. freeSolo because the master is a starter set
                  for a grocery catalogue — a seller stocking something unusual must be able
                  to type any valid code rather than being limited to what we seeded.
                */}
                <Autocomplete
                  freeSolo
                  options={hsnOptions}
                  filterOptions={(x) => x}
                  getOptionLabel={(option) =>
                    typeof option === 'string' ? option : option.code
                  }
                  renderOption={(props, option) => (
                    <li {...props} key={option.code}>
                      <Box>
                        <Typography variant="body2">
                          {option.code} — {option.tax_rate}%
                        </Typography>
                        <Typography variant="caption" color="text.secondary">
                          {option.description}
                        </Typography>
                      </Box>
                    </li>
                  )}
                  inputValue={formData.hsn_code}
                  onInputChange={async (_, value) => {
                    setFormData((prev) => ({ ...prev, hsn_code: value }));
                    setHsnOptions(await searchHsnCodes(value));
                  }}
                  onChange={(_, value) => {
                    if (!value || typeof value === 'string') return;
                    // Picking a code adopts its rate too: the pair is what makes the line
                    // correct, and a code with a mismatched rate is worse than neither.
                    setFormData((prev) => ({
                      ...prev,
                      hsn_code: value.code,
                      tax_rate: value.tax_rate,
                    }));
                  }}
                  renderInput={(params) => (
                    <TextField
                      {...params}
                      label="HSN / SAC Code"
                      helperText={
                        hsnDetail
                          ? `${hsnDetail.description} · ${hsnDetail.tax_rate}%`
                          : 'Search by code or description. Required per line in GSTR-1'
                      }
                    />
                  )}
                />
              </Grid>

              <Grid item xs={12} md={4}>
                <ToggleButtonGroup
                  fullWidth
                  exclusive
                  size="small"
                  value={formData.tax_inclusive ? 'inclusive' : 'exclusive'}
                  onChange={(_, value) => {
                    // Null when the active button is clicked again; keep the current
                    // choice rather than leaving the product in an undefined state.
                    if (value === null) return;
                    setFormData({ ...formData, tax_inclusive: value === 'inclusive' });
                  }}
                  sx={{ height: 56 }}
                >
                  <ToggleButton value="exclusive">Price excludes GST</ToggleButton>
                  <ToggleButton value="inclusive">Price includes GST</ToggleButton>
                </ToggleButtonGroup>
              </Grid>

              {/*
                Where the suggestion came from, and how much to trust it.

                A 'low' confidence category genuinely spans several rates — "Sugar, Salt &
                Jaggery" covers salt at nil and sugar at 5% — so the seller is asked to
                confirm rather than being allowed to assume the default is right. Silently
                accepting it is how a whole category ends up on the wrong rate.
              */}
              {hsnSuggestion && (
                <Grid item xs={12}>
                  <Alert
                    severity={hsnSuggestion.confidence === 'low' ? 'warning' : 'success'}
                    sx={{ py: 0.5 }}
                  >
                    Suggested from category: HSN {hsnSuggestion.hsn_code} at{' '}
                    {hsnSuggestion.tax_rate}% — {hsnSuggestion.description}.
                    {hsnSuggestion.confidence === 'low' &&
                      ` This category covers more than one rate, so please confirm. ${
                        hsnSuggestion.note ?? ''
                      }`}
                    {hsnSuggestion.confidence !== 'low' && hsnSuggestion.note
                      ? ` ${hsnSuggestion.note}`
                      : ''}
                  </Alert>
                </Grid>
              )}

              {/* Shows the operator the split their choice produces, so a mistake is
                  visible here rather than on a customer's bill. */}
              {formData.tax_rate !== null && formData.price > 0 && (
                <Grid item xs={12}>
                  <Alert severity="info" sx={{ py: 0.5 }}>
                    {formData.tax_inclusive
                      ? `₹${formData.price.toFixed(2)} includes GST: taxable ₹${(
                          formData.price / (1 + formData.tax_rate / 100)
                        ).toFixed(2)} + tax ₹${(
                          formData.price -
                          formData.price / (1 + formData.tax_rate / 100)
                        ).toFixed(2)}. Customer pays ₹${formData.price.toFixed(2)}.`
                      : `₹${formData.price.toFixed(2)} plus ${formData.tax_rate}% GST = ₹${(
                          formData.price *
                          (1 + formData.tax_rate / 100)
                        ).toFixed(2)}. Customer pays ₹${(
                          formData.price *
                          (1 + formData.tax_rate / 100)
                        ).toFixed(2)}.`}
                  </Alert>
                </Grid>
              )}
            </Grid>
          </DialogContent>
          <DialogActions>
            <Button onClick={() => setOpenDialog(false)}>Cancel</Button>
            <Button onClick={handleSubmit} variant="contained">
              {editingProduct ? 'Update' : 'Add'} Product
            </Button>
          </DialogActions>
        </Dialog>
      </Box>
    </MainLayout>
  );
}