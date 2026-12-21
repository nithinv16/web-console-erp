'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  TextField,
  Button,
  Grid,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  MenuItem,
  Alert,
  Autocomplete,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import DeleteIcon from '@mui/icons-material/Delete';
import SaveIcon from '@mui/icons-material/Save';
import { useRouter } from 'next/navigation';
import { purchaseOrderService, CreatePurchaseOrderRequest } from '@/lib/services/purchase-order';
import { supplierService } from '@/lib/services/supplier';
import { warehouseService } from '@/lib/services/warehouse';
import { ProductService } from '@/lib/services/product';
import { createClient } from '@/lib/api/client';

const productService = new ProductService(createClient());
import { formatCurrency } from '@/lib/utils/formatting';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';

interface PurchaseOrderFormProps {
  purchaseOrderId?: string;
  mode: 'create' | 'edit';
}

interface OrderItem {
  id?: string;
  product_id: string;
  product_name?: string;
  description?: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
  discount_percent: number;
}

export default function PurchaseOrderForm({ purchaseOrderId, mode }: PurchaseOrderFormProps) {
  const router = useRouter();
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  // Form data
  const [supplierId, setSupplierId] = useState('');
  const [warehouseId, setWarehouseId] = useState('');
  const [orderDate, setOrderDate] = useState(new Date().toISOString().split('T')[0]);
  const [expectedDeliveryDate, setExpectedDeliveryDate] = useState('');
  const [notes, setNotes] = useState('');
  const [termsAndConditions, setTermsAndConditions] = useState('');
  const [items, setItems] = useState<OrderItem[]>([]);

  // Dropdown data
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [warehouses, setWarehouses] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);

  useEffect(() => {
    loadDropdownData();
    if (mode === 'edit' && purchaseOrderId) {
      loadPurchaseOrder();
    } else {
      // Add one empty line item for new orders
      addItem();
    }
  }, []);

  const loadDropdownData = async () => {
    try {
      if (!sellerId) return;

      const [suppliersData, warehousesData, productsResult] = await Promise.all([
        supplierService.getSuppliers(sellerId, { status: 'active' }),
        warehouseService.getByCompany(sellerId),
        productService.getProducts({ company_id: sellerId, status: 'active' }),
      ]);

      setSuppliers(suppliersData);
      setWarehouses(warehousesData);
      setProducts(productsResult.products);
    } catch (err: any) {
      console.error('Error loading dropdown data:', err);
      setError('Failed to load form data');
    }
  };

  const loadPurchaseOrder = async () => {
    if (!purchaseOrderId) return;

    try {
      setLoading(true);
      const po = await purchaseOrderService.getPurchaseOrderById(purchaseOrderId);
      
      if (!po) {
        setError('Purchase order not found');
        return;
      }

      setSupplierId(po.supplier_id);
      setWarehouseId(po.warehouse_id);
      setOrderDate(po.order_date.split('T')[0]);
      setExpectedDeliveryDate(po.expected_delivery_date?.split('T')[0] || '');
      setNotes(po.notes || '');
      setTermsAndConditions(po.terms_and_conditions || '');

      if (po.items) {
        setItems(po.items.map(item => ({
          id: item.id,
          product_id: item.product_id,
          product_name: item.product?.name,
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unit_price,
          tax_rate: item.tax_rate,
          discount_percent: item.discount_percent,
        })));
      }
    } catch (err: any) {
      console.error('Error loading purchase order:', err);
      setError('Failed to load purchase order');
    } finally {
      setLoading(false);
    }
  };

  const addItem = () => {
    setItems([
      ...items,
      {
        product_id: '',
        quantity: 1,
        unit_price: 0,
        tax_rate: 18,
        discount_percent: 0,
      },
    ]);
  };

  const removeItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const updateItem = (index: number, field: keyof OrderItem, value: any) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };

    // If product is selected, auto-fill price
    if (field === 'product_id' && value) {
      const product = products.find(p => p.id === value);
      if (product) {
        newItems[index].product_name = product.name;
        newItems[index].unit_price = product.cost_price || 0;
        newItems[index].description = product.description;
      }
    }

    setItems(newItems);
  };

  const calculateLineTotal = (item: OrderItem): number => {
    const subtotal = item.quantity * item.unit_price;
    const discount = (subtotal * item.discount_percent) / 100;
    const subtotalAfterDiscount = subtotal - discount;
    const tax = (subtotalAfterDiscount * item.tax_rate) / 100;
    return subtotalAfterDiscount + tax;
  };

  const calculateTotals = () => {
    let subtotal = 0;
    let discountAmount = 0;
    let taxAmount = 0;

    items.forEach(item => {
      const itemSubtotal = item.quantity * item.unit_price;
      const itemDiscount = (itemSubtotal * item.discount_percent) / 100;
      const itemSubtotalAfterDiscount = itemSubtotal - itemDiscount;
      const itemTax = (itemSubtotalAfterDiscount * item.tax_rate) / 100;

      subtotal += itemSubtotal;
      discountAmount += itemDiscount;
      taxAmount += itemTax;
    });

    const total = subtotal - discountAmount + taxAmount;

    return { subtotal, discountAmount, taxAmount, total };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    if (!sellerId) {
      setError('Company ID not found');
      return;
    }

    // Validation
    if (!supplierId) {
      setError('Please select a supplier');
      return;
    }

    if (!warehouseId) {
      setError('Please select a warehouse');
      return;
    }

    if (items.length === 0 || items.some(item => !item.product_id || item.quantity <= 0)) {
      setError('Please add at least one valid item');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const request: CreatePurchaseOrderRequest = {
        company_id: sellerId,
        supplier_id: supplierId,
        warehouse_id: warehouseId,
        order_date: orderDate,
        expected_delivery_date: expectedDeliveryDate || undefined,
        items: items.map(item => ({
          product_id: item.product_id,
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unit_price,
          tax_rate: item.tax_rate,
          discount_percent: item.discount_percent,
        })),
        notes,
        terms_and_conditions: termsAndConditions,
        created_by: sellerId,
      };

      if (mode === 'create') {
        const newPO = await purchaseOrderService.createPurchaseOrder(request);
        setSuccess(true);
        setTimeout(() => {
          router.push(`/procurement/purchase-orders/${newPO.id}`);
        }, 1500);
      } else if (mode === 'edit' && purchaseOrderId) {
        await purchaseOrderService.updatePurchaseOrder(purchaseOrderId, {
          supplier_id: supplierId,
          warehouse_id: warehouseId,
          expected_delivery_date: expectedDeliveryDate || undefined,
          items: items.map(item => ({
            id: item.id,
            product_id: item.product_id,
            description: item.description,
            quantity: item.quantity,
            unit_price: item.unit_price,
            tax_rate: item.tax_rate,
            discount_percent: item.discount_percent,
          })),
          notes,
          terms_and_conditions: termsAndConditions,
        });
        setSuccess(true);
        setTimeout(() => {
          router.push(`/procurement/purchase-orders/${purchaseOrderId}`);
        }, 1500);
      }
    } catch (err: any) {
      console.error('Error saving purchase order:', err);
      setError(err.message || 'Failed to save purchase order');
    } finally {
      setLoading(false);
    }
  };

  const totals = calculateTotals();

  return (
    <Box component="form" onSubmit={handleSubmit}>
      {/* Error/Success Alerts */}
      {error && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}
      {success && (
        <Alert severity="success" sx={{ mb: 3 }}>
          Purchase order saved successfully!
        </Alert>
      )}

      {/* Header Information */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          Purchase Order Details
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} md={6}>
            <Autocomplete
              options={suppliers}
              getOptionLabel={(option) => option.name}
              value={suppliers.find(s => s.id === supplierId) || null}
              onChange={(_, newValue) => setSupplierId(newValue?.id || '')}
              renderInput={(params) => (
                <TextField {...params} label="Supplier *" required />
              )}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <Autocomplete
              options={warehouses}
              getOptionLabel={(option) => option.name}
              value={warehouses.find(w => w.id === warehouseId) || null}
              onChange={(_, newValue) => setWarehouseId(newValue?.id || '')}
              renderInput={(params) => (
                <TextField {...params} label="Warehouse *" required />
              )}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="Order Date"
              type="date"
              InputLabelProps={{ shrink: true }}
              value={orderDate}
              onChange={(e) => setOrderDate(e.target.value)}
              required
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="Expected Delivery Date"
              type="date"
              InputLabelProps={{ shrink: true }}
              value={expectedDeliveryDate}
              onChange={(e) => setExpectedDeliveryDate(e.target.value)}
            />
          </Grid>
        </Grid>
      </Paper>

      {/* Line Items */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
          <Typography variant="h6">Items</Typography>
          <Button startIcon={<AddIcon />} onClick={addItem}>
            Add Item
          </Button>
        </Box>

        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Product *</TableCell>
                <TableCell>Description</TableCell>
                <TableCell width={100}>Quantity *</TableCell>
                <TableCell width={120}>Unit Price *</TableCell>
                <TableCell width={100}>Tax %</TableCell>
                <TableCell width={100}>Discount %</TableCell>
                <TableCell width={120} align="right">Line Total</TableCell>
                <TableCell width={50}></TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {items.map((item, index) => (
                <TableRow key={index}>
                  <TableCell>
                    <Autocomplete
                      size="small"
                      options={products}
                      getOptionLabel={(option) => option.name}
                      value={products.find(p => p.id === item.product_id) || null}
                      onChange={(_, newValue) => updateItem(index, 'product_id', newValue?.id || '')}
                      renderInput={(params) => (
                        <TextField {...params} size="small" required />
                      )}
                      sx={{ minWidth: 200 }}
                    />
                  </TableCell>
                  <TableCell>
                    <TextField
                      size="small"
                      fullWidth
                      value={item.description || ''}
                      onChange={(e) => updateItem(index, 'description', e.target.value)}
                      placeholder="Optional description"
                    />
                  </TableCell>
                  <TableCell>
                    <TextField
                      size="small"
                      type="number"
                      value={item.quantity}
                      onChange={(e) => updateItem(index, 'quantity', parseFloat(e.target.value) || 0)}
                      inputProps={{ min: 0, step: 1 }}
                      required
                    />
                  </TableCell>
                  <TableCell>
                    <TextField
                      size="small"
                      type="number"
                      value={item.unit_price}
                      onChange={(e) => updateItem(index, 'unit_price', parseFloat(e.target.value) || 0)}
                      inputProps={{ min: 0, step: 0.01 }}
                      required
                    />
                  </TableCell>
                  <TableCell>
                    <TextField
                      size="small"
                      type="number"
                      value={item.tax_rate}
                      onChange={(e) => updateItem(index, 'tax_rate', parseFloat(e.target.value) || 0)}
                      inputProps={{ min: 0, max: 100, step: 0.01 }}
                    />
                  </TableCell>
                  <TableCell>
                    <TextField
                      size="small"
                      type="number"
                      value={item.discount_percent}
                      onChange={(e) => updateItem(index, 'discount_percent', parseFloat(e.target.value) || 0)}
                      inputProps={{ min: 0, max: 100, step: 0.01 }}
                    />
                  </TableCell>
                  <TableCell align="right">
                    <Typography variant="body2" fontWeight="medium">
                      {formatCurrency(calculateLineTotal(item))}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    <IconButton size="small" onClick={() => removeItem(index)} color="error">
                      <DeleteIcon fontSize="small" />
                    </IconButton>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>

        {/* Totals */}
        <Box sx={{ mt: 3, display: 'flex', justifyContent: 'flex-end' }}>
          <Box sx={{ width: 300 }}>
            <Grid container spacing={1}>
              <Grid item xs={6}>
                <Typography>Subtotal:</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography align="right">{formatCurrency(totals.subtotal)}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography>Discount:</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography align="right" color="error">
                  -{formatCurrency(totals.discountAmount)}
                </Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography>Tax:</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography align="right">{formatCurrency(totals.taxAmount)}</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="h6">Total:</Typography>
              </Grid>
              <Grid item xs={6}>
                <Typography variant="h6" align="right">
                  {formatCurrency(totals.total)}
                </Typography>
              </Grid>
            </Grid>
          </Box>
        </Box>
      </Paper>

      {/* Additional Information */}
      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          Additional Information
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={12}>
            <TextField
              fullWidth
              label="Notes"
              multiline
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </Grid>
          <Grid item xs={12}>
            <TextField
              fullWidth
              label="Terms and Conditions"
              multiline
              rows={3}
              value={termsAndConditions}
              onChange={(e) => setTermsAndConditions(e.target.value)}
            />
          </Grid>
        </Grid>
      </Paper>

      {/* Actions */}
      <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
        <Button
          variant="outlined"
          onClick={() => router.back()}
          disabled={loading}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          variant="contained"
          startIcon={<SaveIcon />}
          disabled={loading}
        >
          {loading ? 'Saving...' : mode === 'create' ? 'Create Purchase Order' : 'Update Purchase Order'}
        </Button>
      </Box>
    </Box>
  );
}
