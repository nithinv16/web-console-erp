'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  TextField,
  Grid,
  Paper,
  Typography,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Alert,
  Autocomplete,
} from '@mui/material';
import {
  Save as SaveIcon,
  Cancel as CancelIcon,
  Add as AddIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import { Quotation, quotationService } from '@/lib/services/quotation';
import { Customer, customerService } from '@/lib/services/customer';
import { useAuth } from '@/contexts/AuthContext';
import { formatCurrency } from '@/lib/utils/formatting';
import { createClient } from '@supabase/supabase-js';
import { ProductService } from '@/lib/services/product';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);
const productService = new ProductService(supabase);

interface QuotationFormProps {
  quotation?: Quotation | null;
  onSave: (quotation: Quotation) => void;
  onCancel: () => void;
}

interface QuotationItemRow {
  product_id: string;
  product_name: string;
  description: string;
  quantity: number;
  unit_price: number;
  discount_percent: number;
  discount_amount: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
}

export default function QuotationForm({ quotation, onSave, onCancel }: QuotationFormProps) {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [products, setProducts] = useState<any[]>([]);

  const [formData, setFormData] = useState({
    customer_id: '',
    quotation_date: new Date().toISOString().split('T')[0],
    valid_until: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    notes: '',
    terms_conditions: 'Payment terms: Net 30 days\nDelivery: 7-10 business days\nPrices are subject to change without notice.',
  });

  const [items, setItems] = useState<QuotationItemRow[]>([]);

  useEffect(() => {
    loadData();
  }, [user]);

  useEffect(() => {
    if (quotation) {
      setFormData({
        customer_id: quotation.customer_id,
        quotation_date: quotation.quotation_date.split('T')[0],
        valid_until: quotation.valid_until.split('T')[0],
        notes: quotation.notes || '',
        terms_conditions: quotation.terms_conditions || '',
      });

      setItems(quotation.items.map(item => ({
        product_id: item.product_id,
        product_name: item.product_name || '',
        description: item.description || '',
        quantity: item.quantity,
        unit_price: item.unit_price,
        discount_percent: item.discount_percent,
        discount_amount: item.discount_amount,
        tax_rate: item.tax_rate,
        tax_amount: item.tax_amount,
        total_amount: item.total_amount,
      })));
    }
  }, [quotation]);

  const loadData = async () => {
    if (!user?.company_id) return;

    try {
      const [customersData, productsResult] = await Promise.all([
        customerService.getCustomers(user.company_id, { status: 'active' }),
        productService.getProducts({ company_id: user.company_id, status: 'active' }),
      ]);

      setCustomers(customersData);
      setProducts(productsResult.products);
    } catch (err) {
      console.error('Error loading data:', err);
    }
  };

  const handleAddItem = () => {
    setItems([
      ...items,
      {
        product_id: '',
        product_name: '',
        description: '',
        quantity: 1,
        unit_price: 0,
        discount_percent: 0,
        discount_amount: 0,
        tax_rate: 18,
        tax_amount: 0,
        total_amount: 0,
      },
    ]);
  };

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index));
  };

  const handleItemChange = (index: number, field: string, value: any) => {
    const newItems = [...items];
    newItems[index] = { ...newItems[index], [field]: value };

    // Recalculate amounts
    const item = newItems[index];
    const subtotal = item.unit_price * item.quantity;
    item.discount_amount = (subtotal * item.discount_percent) / 100;
    const afterDiscount = subtotal - item.discount_amount;
    item.tax_amount = (afterDiscount * item.tax_rate) / 100;
    item.total_amount = afterDiscount + item.tax_amount;

    setItems(newItems);
  };

  const handleProductSelect = (index: number, product: any) => {
    if (product) {
      handleItemChange(index, 'product_id', product.id);
      handleItemChange(index, 'product_name', product.name);
      handleItemChange(index, 'description', product.description || '');
      handleItemChange(index, 'unit_price', product.selling_price || 0);
    }
  };

  const calculateTotals = () => {
    const subtotal = items.reduce((sum, item) => sum + (item.unit_price * item.quantity), 0);
    const discount = items.reduce((sum, item) => sum + item.discount_amount, 0);
    const tax = items.reduce((sum, item) => sum + item.tax_amount, 0);
    const total = items.reduce((sum, item) => sum + item.total_amount, 0);

    return { subtotal, discount, tax, total };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!user?.company_id) {
      setError('Company ID not found');
      return;
    }

    if (!formData.customer_id) {
      setError('Please select a customer');
      return;
    }

    if (items.length === 0) {
      setError('Please add at least one item');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const quotationData: any = {
        company_id: user.company_id,
        customer_id: formData.customer_id,
        quotation_date: formData.quotation_date,
        valid_until: formData.valid_until,
        items: items.map(item => ({
          product_id: item.product_id,
          product_name: item.product_name,
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unit_price,
          discount_percent: item.discount_percent,
          discount_amount: item.discount_amount,
          tax_rate: item.tax_rate,
          tax_amount: item.tax_amount,
          total_amount: item.total_amount,
        })),
        notes: formData.notes,
        terms_conditions: formData.terms_conditions,
        created_by: user.id,
      };

      let savedQuotation: Quotation;
      if (quotation?.id) {
        savedQuotation = await quotationService.updateQuotation(quotation.id, quotationData);
      } else {
        savedQuotation = await quotationService.createQuotation(quotationData);
      }

      onSave(savedQuotation);
    } catch (err: any) {
      console.error('Error saving quotation:', err);
      setError(err.message || 'Failed to save quotation');
    } finally {
      setLoading(false);
    }
  };

  const totals = calculateTotals();

  return (
    <Paper sx={{ p: 3 }}>
      <Typography variant="h6" gutterBottom>
        {quotation ? 'Edit Quotation' : 'New Quotation'}
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit}>
        <Grid container spacing={3}>
          {/* Header Information */}
          <Grid item xs={12} md={6}>
            <Autocomplete
              options={customers}
              getOptionLabel={(option) => `${option.name} (${option.customer_code})`}
              value={customers.find(c => c.id === formData.customer_id) || null}
              onChange={(e, value) => setFormData({ ...formData, customer_id: value?.id || '' })}
              renderInput={(params) => (
                <TextField {...params} label="Customer" required />
              )}
            />
          </Grid>

          <Grid item xs={12} md={3}>
            <TextField
              fullWidth
              type="date"
              label="Quotation Date"
              value={formData.quotation_date}
              onChange={(e) => setFormData({ ...formData, quotation_date: e.target.value })}
              InputLabelProps={{ shrink: true }}
              required
            />
          </Grid>

          <Grid item xs={12} md={3}>
            <TextField
              fullWidth
              type="date"
              label="Valid Until"
              value={formData.valid_until}
              onChange={(e) => setFormData({ ...formData, valid_until: e.target.value })}
              InputLabelProps={{ shrink: true }}
              required
            />
          </Grid>

          {/* Items Table */}
          <Grid item xs={12}>
            <Box display="flex" justifyContent="space-between" alignItems="center" mb={2}>
              <Typography variant="subtitle1">Items</Typography>
              <Button
                variant="outlined"
                startIcon={<AddIcon />}
                onClick={handleAddItem}
              >
                Add Item
              </Button>
            </Box>

            <TableContainer>
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Product</TableCell>
                    <TableCell>Description</TableCell>
                    <TableCell width="80px">Qty</TableCell>
                    <TableCell width="100px">Price</TableCell>
                    <TableCell width="80px">Disc %</TableCell>
                    <TableCell width="80px">Tax %</TableCell>
                    <TableCell width="120px">Total</TableCell>
                    <TableCell width="50px"></TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {items.map((item, index) => (
                    <TableRow key={index}>
                      <TableCell>
                        <Autocomplete
                          options={products}
                          getOptionLabel={(option) => option.name}
                          value={products.find(p => p.id === item.product_id) || null}
                          onChange={(e, value) => handleProductSelect(index, value)}
                          renderInput={(params) => (
                            <TextField {...params} size="small" required />
                          )}
                          sx={{ minWidth: 200 }}
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          value={item.description}
                          onChange={(e) => handleItemChange(index, 'description', e.target.value)}
                          fullWidth
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          type="number"
                          value={item.quantity}
                          onChange={(e) => handleItemChange(index, 'quantity', parseFloat(e.target.value) || 0)}
                          inputProps={{ min: 0, step: 1 }}
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          type="number"
                          value={item.unit_price}
                          onChange={(e) => handleItemChange(index, 'unit_price', parseFloat(e.target.value) || 0)}
                          inputProps={{ min: 0, step: 0.01 }}
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          type="number"
                          value={item.discount_percent}
                          onChange={(e) => handleItemChange(index, 'discount_percent', parseFloat(e.target.value) || 0)}
                          inputProps={{ min: 0, max: 100, step: 0.1 }}
                        />
                      </TableCell>
                      <TableCell>
                        <TextField
                          size="small"
                          type="number"
                          value={item.tax_rate}
                          onChange={(e) => handleItemChange(index, 'tax_rate', parseFloat(e.target.value) || 0)}
                          inputProps={{ min: 0, max: 100, step: 0.1 }}
                        />
                      </TableCell>
                      <TableCell>
                        <Typography variant="body2">
                          {formatCurrency(item.total_amount)}
                        </Typography>
                      </TableCell>
                      <TableCell>
                        <IconButton
                          size="small"
                          onClick={() => handleRemoveItem(index)}
                          color="error"
                        >
                          <DeleteIcon />
                        </IconButton>
                      </TableCell>
                    </TableRow>
                  ))}
                  {items.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={8} align="center">
                        <Typography variant="body2" color="text.secondary">
                          No items added. Click "Add Item" to get started.
                        </Typography>
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </TableContainer>
          </Grid>

          {/* Totals */}
          <Grid item xs={12}>
            <Box display="flex" justifyContent="flex-end">
              <Box sx={{ minWidth: 300 }}>
                <Grid container spacing={1}>
                  <Grid item xs={6}>
                    <Typography variant="body2">Subtotal:</Typography>
                  </Grid>
                  <Grid item xs={6} textAlign="right">
                    <Typography variant="body2">{formatCurrency(totals.subtotal)}</Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="body2">Discount:</Typography>
                  </Grid>
                  <Grid item xs={6} textAlign="right">
                    <Typography variant="body2">-{formatCurrency(totals.discount)}</Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="body2">Tax:</Typography>
                  </Grid>
                  <Grid item xs={6} textAlign="right">
                    <Typography variant="body2">{formatCurrency(totals.tax)}</Typography>
                  </Grid>
                  <Grid item xs={6}>
                    <Typography variant="h6">Total:</Typography>
                  </Grid>
                  <Grid item xs={6} textAlign="right">
                    <Typography variant="h6">{formatCurrency(totals.total)}</Typography>
                  </Grid>
                </Grid>
              </Box>
            </Box>
          </Grid>

          {/* Notes and Terms */}
          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              multiline
              rows={4}
              label="Notes"
              value={formData.notes}
              onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
            />
          </Grid>

          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              multiline
              rows={4}
              label="Terms & Conditions"
              value={formData.terms_conditions}
              onChange={(e) => setFormData({ ...formData, terms_conditions: e.target.value })}
            />
          </Grid>

          {/* Actions */}
          <Grid item xs={12}>
            <Box display="flex" gap={2} justifyContent="flex-end">
              <Button
                variant="outlined"
                startIcon={<CancelIcon />}
                onClick={onCancel}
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
                {loading ? 'Saving...' : 'Save Quotation'}
              </Button>
            </Box>
          </Grid>
        </Grid>
      </form>
    </Paper>
  );
}
