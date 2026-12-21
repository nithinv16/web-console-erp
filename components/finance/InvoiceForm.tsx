'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Grid,
  TextField,
  Typography,
  MenuItem,
  Select,
  FormControl,
  InputLabel,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  IconButton,
  Paper,
  Autocomplete,
} from '@mui/material';
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  Save as SaveIcon,
  Send as SendIcon,
} from '@mui/icons-material';
import { useRouter } from 'next/navigation';
import { invoiceService, type InvoiceCreateRequest } from '@/lib/services/invoice';
import { customerService } from '@/lib/services/customer';
import { supplierService } from '@/lib/services/supplier';
import { ProductService } from '@/lib/services/product';
import { useAuth } from '@/contexts/AuthContext';
import { formatCurrency } from '@/lib/utils/formatting';
import { createClient } from '@/lib/supabase';
import { newRequestId } from '@/lib/services/erp-rpc';

interface InvoiceFormProps {
  invoiceType: 'sales' | 'purchase';
  initialData?: any;
  onSuccess?: () => void;
}

interface InvoiceLineItem {
  product_id?: string;
  product_name?: string;
  description: string;
  quantity: number;
  unit_price: number;
  tax_rate: number;
  tax_amount: number;
  total_amount: number;
}

export default function InvoiceForm({ invoiceType, initialData, onSuccess }: InvoiceFormProps) {
  const router = useRouter();
  const { user } = useAuth();
  // Seller-scoped tenancy: profiles has no company_id, the seller's own id is the scope.
  const sellerId = user?.id ?? null;
  const [loading, setLoading] = useState(false);
  // Re-entry guard: `loading` state lags a render behind a double click.
  const submittingRef = useRef(false);
  // One idempotency key per form session; renewed when the form changes or after a save.
  const requestIdRef = useRef<string>(newRequestId('create_invoice'));
  const formTouchedRef = useRef(false);
  const [customers, setCustomers] = useState<any[]>([]);
  const [suppliers, setSuppliers] = useState<any[]>([]);
  const [products, setProducts] = useState<any[]>([]);

  const [formData, setFormData] = useState({
    party_id: initialData?.customer_id || initialData?.supplier_id || '',
    invoice_date: initialData?.invoice_date || new Date().toISOString().split('T')[0],
    due_date: initialData?.due_date || '',
    notes: initialData?.notes || '',
    payment_terms: initialData?.payment_terms || '',
  });

  const [items, setItems] = useState<InvoiceLineItem[]>(
    initialData?.items || [
      {
        description: '',
        quantity: 1,
        unit_price: 0,
        tax_rate: 0,
        tax_amount: 0,
        total_amount: 0,
      },
    ]
  );

  useEffect(() => {
    if (sellerId) {
      loadParties();
      loadProducts();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sellerId]);

  useEffect(() => {
    if (!formTouchedRef.current) {
      formTouchedRef.current = true;
      return;
    }
    requestIdRef.current = newRequestId('create_invoice');
  }, [items, formData]);

  const loadParties = async () => {
    if (!sellerId) return;

    try {
      if (invoiceType === 'sales') {
        const data = await customerService.getCustomers(sellerId);
        setCustomers(data);
      } else {
        const data = await supplierService.getSuppliers(sellerId);
        setSuppliers(data);
      }
    } catch (error) {
      console.error('Error loading parties:', error);
    }
  };

  const loadProducts = async () => {
    if (!sellerId) return;

    try {
      const supabase = createClient();
      const productService = new ProductService(supabase);
      const result = await productService.getProducts({ company_id: sellerId } as any);
      setProducts(result.products);
    } catch (error) {
      console.error('Error loading products:', error);
    }
  };

  const handleAddItem = () => {
    setItems([
      ...items,
      {
        description: '',
        quantity: 1,
        unit_price: 0,
        tax_rate: 0,
        tax_amount: 0,
        total_amount: 0,
      },
    ]);
  };

  const handleRemoveItem = (index: number) => {
    if (items.length > 1) {
      setItems(items.filter((_, i) => i !== index));
    }
  };

  const updateItemFields = (index: number, patch: Partial<InvoiceLineItem>) => {
    setItems((prev) =>
      prev.map((existing, i) => {
        if (i !== index) return existing;
        const item = { ...existing, ...patch };
        // Indicative only; the server recomputes tax on save.
        const subtotal = item.quantity * item.unit_price;
        item.tax_amount = (subtotal * item.tax_rate) / 100;
        item.total_amount = subtotal + item.tax_amount;
        return item;
      })
    );
  };

  const handleItemChange = (index: number, field: keyof InvoiceLineItem, value: any) => {
    updateItemFields(index, { [field]: value } as Partial<InvoiceLineItem>);
  };

  // One combined update: five sequential handleItemChange calls each started from the same
  // stale `items`, so only the last field survived.
  const handleProductSelect = (index: number, product: any) => {
    if (product) {
      updateItemFields(index, {
        product_id: product.id,
        product_name: product.name,
        description: product.name,
        // products has `price`; there is no selling_price column.
        unit_price: Number(product.price ?? product.selling_price ?? 0),
        tax_rate: Number(product.tax_rate ?? 0),
      });
    }
  };

  const calculateTotals = () => {
    const subtotal = items.reduce((sum, item) => sum + (item.quantity * item.unit_price), 0);
    const taxAmount = items.reduce((sum, item) => sum + item.tax_amount, 0);
    const total = subtotal + taxAmount;

    return { subtotal, taxAmount, total };
  };

  const handleSubmit = async (sendImmediately: boolean = false) => {
    if (submittingRef.current) return;
    if (!sellerId || !user?.id) return;

    if (!formData.party_id) {
      alert(`Please select a ${invoiceType === 'sales' ? 'customer' : 'supplier'}`);
      return;
    }

    if (items.length === 0 || items.every(item => !item.description)) {
      alert('Please add at least one item');
      return;
    }

    submittingRef.current = true;
    try {
      setLoading(true);

      const request: InvoiceCreateRequest = {
        // Same key for a retry of this unchanged form.
        request_id: requestIdRef.current,
        company_id: sellerId,
        invoice_type: invoiceType,
        ...(invoiceType === 'sales' 
          ? { customer_id: formData.party_id }
          : { supplier_id: formData.party_id }
        ),
        invoice_date: formData.invoice_date,
        due_date: formData.due_date,
        items: items.map(item => ({
          product_id: item.product_id,
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unit_price,
          tax_rate: item.tax_rate,
          tax_amount: item.tax_amount,
          total_amount: item.total_amount,
        })),
        notes: formData.notes,
        payment_terms: formData.payment_terms,
        created_by: user.id,
      };

      const invoice = await invoiceService.createInvoice(request);
      requestIdRef.current = newRequestId('create_invoice');

      if (sendImmediately) {
        await invoiceService.sendInvoice(invoice.id, user.id);
      }

      if (onSuccess) {
        onSuccess();
      } else {
        router.push('/finance/invoices');
      }
    } catch (error) {
      console.error('Error creating invoice:', error);
      alert((error as any)?.message || 'Failed to create invoice');
    } finally {
      submittingRef.current = false;
      setLoading(false);
    }
  };

  const totals = calculateTotals();
  const parties = invoiceType === 'sales' ? customers : suppliers;
  const partyLabel = invoiceType === 'sales' ? 'Customer' : 'Supplier';

  return (
    <Box>
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Invoice Details
          </Typography>
          <Grid container spacing={2}>
            <Grid item xs={12} md={6}>
              <FormControl fullWidth>
                <InputLabel>{partyLabel}</InputLabel>
                <Select
                  value={formData.party_id}
                  onChange={(e) => setFormData({ ...formData, party_id: e.target.value })}
                  label={partyLabel}
                >
                  {parties.map((party) => (
                    <MenuItem key={party.id} value={party.id}>
                      {party.business_name || party.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} md={3}>
              <TextField
                fullWidth
                type="date"
                label="Invoice Date"
                value={formData.invoice_date}
                onChange={(e) => setFormData({ ...formData, invoice_date: e.target.value })}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12} md={3}>
              <TextField
                fullWidth
                type="date"
                label="Due Date"
                value={formData.due_date}
                onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
            <Typography variant="h6">Line Items</Typography>
            <Button startIcon={<AddIcon />} onClick={handleAddItem}>
              Add Item
            </Button>
          </Box>

          <TableContainer component={Paper} variant="outlined">
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Product</TableCell>
                  <TableCell>Description</TableCell>
                  <TableCell align="right">Qty</TableCell>
                  <TableCell align="right">Unit Price</TableCell>
                  <TableCell align="right">Tax %</TableCell>
                  <TableCell align="right">Total</TableCell>
                  <TableCell align="center">Action</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {items.map((item, index) => (
                  <TableRow key={index}>
                    <TableCell>
                      <Autocomplete
                        options={products}
                        getOptionLabel={(option) => option.name || ''}
                        onChange={(_, value) => handleProductSelect(index, value)}
                        renderInput={(params) => (
                          <TextField {...params} size="small" placeholder="Select product" />
                        )}
                        sx={{ minWidth: 200 }}
                      />
                    </TableCell>
                    <TableCell>
                      <TextField
                        fullWidth
                        size="small"
                        value={item.description}
                        onChange={(e) => handleItemChange(index, 'description', e.target.value)}
                        placeholder="Description"
                      />
                    </TableCell>
                    <TableCell>
                      <TextField
                        type="number"
                        size="small"
                        value={item.quantity}
                        onChange={(e) => handleItemChange(index, 'quantity', parseFloat(e.target.value) || 0)}
                        inputProps={{ min: 0, step: 1 }}
                        sx={{ width: 80 }}
                      />
                    </TableCell>
                    <TableCell>
                      <TextField
                        type="number"
                        size="small"
                        value={item.unit_price}
                        onChange={(e) => handleItemChange(index, 'unit_price', parseFloat(e.target.value) || 0)}
                        inputProps={{ min: 0, step: 0.01 }}
                        sx={{ width: 100 }}
                      />
                    </TableCell>
                    <TableCell>
                      <TextField
                        type="number"
                        size="small"
                        value={item.tax_rate}
                        onChange={(e) => handleItemChange(index, 'tax_rate', parseFloat(e.target.value) || 0)}
                        inputProps={{ min: 0, max: 100, step: 0.01 }}
                        sx={{ width: 80 }}
                      />
                    </TableCell>
                    <TableCell align="right">
                      <Typography variant="body2">
                        {formatCurrency(item.total_amount)}
                      </Typography>
                    </TableCell>
                    <TableCell align="center">
                      <IconButton
                        size="small"
                        onClick={() => handleRemoveItem(index)}
                        disabled={items.length === 1}
                      >
                        <DeleteIcon fontSize="small" />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </TableContainer>

          <Box sx={{ mt: 2, display: 'flex', justifyContent: 'flex-end' }}>
            <Box sx={{ width: 300 }}>
              <Grid container spacing={1}>
                <Grid item xs={6}>
                  <Typography>Subtotal:</Typography>
                </Grid>
                <Grid item xs={6}>
                  <Typography align="right">{formatCurrency(totals.subtotal)}</Typography>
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
        </CardContent>
      </Card>

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Typography variant="h6" gutterBottom>
            Additional Information
          </Typography>
          <Grid container spacing={2}>
            <Grid item xs={12}>
              <TextField
                fullWidth
                multiline
                rows={3}
                label="Notes"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                multiline
                rows={3}
                label="Payment Terms"
                value={formData.payment_terms}
                onChange={(e) => setFormData({ ...formData, payment_terms: e.target.value })}
              />
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end' }}>
        <Button
          variant="outlined"
          onClick={() => router.back()}
          disabled={loading}
        >
          Cancel
        </Button>
        <Button
          variant="contained"
          startIcon={<SaveIcon />}
          onClick={() => handleSubmit(false)}
          disabled={loading}
        >
          Save as Draft
        </Button>
        <Button
          variant="contained"
          color="primary"
          startIcon={<SendIcon />}
          onClick={() => handleSubmit(true)}
          disabled={loading}
        >
          Save and Send
        </Button>
      </Box>
    </Box>
  );
}
