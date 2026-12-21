'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  TextField,
  Grid,
  Paper,
  Typography,
  MenuItem,
  FormControl,
  InputLabel,
  Select,
  Chip,
  InputAdornment,
  Alert,
} from '@mui/material';
import { Save as SaveIcon, Cancel as CancelIcon } from '@mui/icons-material';
import { Customer, customerService } from '@/lib/services/customer';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';

interface CustomerFormProps {
  customer?: Customer | null;
  onSave: (customer: Customer) => void;
  onCancel: () => void;
}

export default function CustomerForm({ customer, onSave, onCancel }: CustomerFormProps) {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    name: '',
    contact_person: '',
    email: '',
    phone: '',
    street: '',
    city: '',
    state: '',
    postal_code: '',
    country: 'India',
    gst_number: '',
    pan_number: '',
    credit_limit: '',
    credit_days: '30',
    payment_terms: 'Net 30',
    territory: '',
    customer_type: 'retail' as 'retail' | 'wholesale' | 'distributor' | 'manufacturer',
    status: 'active' as 'active' | 'inactive' | 'blocked',
    rating: '3',
    notes: '',
  });

  useEffect(() => {
    if (customer) {
      setFormData({
        name: customer.name || '',
        contact_person: customer.contact_person || '',
        email: customer.email || '',
        phone: customer.phone || '',
        street: customer.address?.street || '',
        city: customer.address?.city || '',
        state: customer.address?.state || '',
        postal_code: customer.address?.postal_code || '',
        country: customer.address?.country || 'India',
        gst_number: customer.gst_number || '',
        pan_number: customer.pan_number || '',
        credit_limit: customer.credit_limit?.toString() || '',
        credit_days: customer.credit_days?.toString() || '30',
        payment_terms: customer.payment_terms || 'Net 30',
        territory: customer.territory || '',
        customer_type: customer.customer_type || 'retail',
        status: customer.status || 'active',
        rating: customer.rating?.toString() || '3',
        notes: customer.notes || '',
      });
    }
  }, [customer]);

  const handleChange = (field: string, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!sellerId) {
      setError('Company ID not found');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const customerData: any = {
        company_id: sellerId,
        name: formData.name,
        contact_person: formData.contact_person || undefined,
        email: formData.email || undefined,
        phone: formData.phone || undefined,
        address: {
          street: formData.street || undefined,
          city: formData.city || undefined,
          state: formData.state || undefined,
          postal_code: formData.postal_code || undefined,
          country: formData.country || undefined,
        },
        gst_number: formData.gst_number || undefined,
        pan_number: formData.pan_number || undefined,
        credit_limit: formData.credit_limit ? parseFloat(formData.credit_limit) : undefined,
        credit_days: formData.credit_days ? parseInt(formData.credit_days) : 30,
        payment_terms: formData.payment_terms || undefined,
        territory: formData.territory || undefined,
        customer_type: formData.customer_type,
        status: formData.status,
        rating: formData.rating ? parseInt(formData.rating) : 3,
        notes: formData.notes || undefined,
      };

      let savedCustomer: Customer;
      if (customer?.id) {
        savedCustomer = await customerService.updateCustomer(customer.id, customerData);
      } else {
        savedCustomer = await customerService.createCustomer(customerData);
      }

      onSave(savedCustomer);
    } catch (err) {
      console.error('Error saving customer:', err);
      setError('Failed to save customer');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Paper sx={{ p: 3 }}>
      <Typography variant="h6" gutterBottom>
        {customer ? 'Edit Customer' : 'New Customer'}
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit}>
        <Grid container spacing={3}>
          {/* Basic Information */}
          <Grid item xs={12}>
            <Typography variant="subtitle1" gutterBottom>
              Basic Information
            </Typography>
          </Grid>

          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              required
              label="Customer Name"
              value={formData.name}
              onChange={(e) => handleChange('name', e.target.value)}
            />
          </Grid>

          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="Contact Person"
              value={formData.contact_person}
              onChange={(e) => handleChange('contact_person', e.target.value)}
            />
          </Grid>

          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              type="email"
              label="Email"
              value={formData.email}
              onChange={(e) => handleChange('email', e.target.value)}
            />
          </Grid>

          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="Phone"
              value={formData.phone}
              onChange={(e) => handleChange('phone', e.target.value)}
            />
          </Grid>

          {/* Address */}
          <Grid item xs={12}>
            <Typography variant="subtitle1" gutterBottom sx={{ mt: 2 }}>
              Address
            </Typography>
          </Grid>

          <Grid item xs={12}>
            <TextField
              fullWidth
              label="Street Address"
              value={formData.street}
              onChange={(e) => handleChange('street', e.target.value)}
            />
          </Grid>

          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="City"
              value={formData.city}
              onChange={(e) => handleChange('city', e.target.value)}
            />
          </Grid>

          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="State"
              value={formData.state}
              onChange={(e) => handleChange('state', e.target.value)}
            />
          </Grid>

          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="Postal Code"
              value={formData.postal_code}
              onChange={(e) => handleChange('postal_code', e.target.value)}
            />
          </Grid>

          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="Country"
              value={formData.country}
              onChange={(e) => handleChange('country', e.target.value)}
            />
          </Grid>

          {/* Tax Information */}
          <Grid item xs={12}>
            <Typography variant="subtitle1" gutterBottom sx={{ mt: 2 }}>
              Tax Information
            </Typography>
          </Grid>

          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="GST Number"
              value={formData.gst_number}
              onChange={(e) => handleChange('gst_number', e.target.value)}
            />
          </Grid>

          <Grid item xs={12} md={6}>
            <TextField
              fullWidth
              label="PAN Number"
              value={formData.pan_number}
              onChange={(e) => handleChange('pan_number', e.target.value)}
            />
          </Grid>

          {/* Credit Management */}
          <Grid item xs={12}>
            <Typography variant="subtitle1" gutterBottom sx={{ mt: 2 }}>
              Credit Management
            </Typography>
          </Grid>

          <Grid item xs={12} md={4}>
            <TextField
              fullWidth
              type="number"
              label="Credit Limit"
              value={formData.credit_limit}
              onChange={(e) => handleChange('credit_limit', e.target.value)}
              InputProps={{
                startAdornment: <InputAdornment position="start">₹</InputAdornment>,
              }}
            />
          </Grid>

          <Grid item xs={12} md={4}>
            <TextField
              fullWidth
              type="number"
              label="Credit Days"
              value={formData.credit_days}
              onChange={(e) => handleChange('credit_days', e.target.value)}
            />
          </Grid>

          <Grid item xs={12} md={4}>
            <TextField
              fullWidth
              label="Payment Terms"
              value={formData.payment_terms}
              onChange={(e) => handleChange('payment_terms', e.target.value)}
            />
          </Grid>

          {/* Classification */}
          <Grid item xs={12}>
            <Typography variant="subtitle1" gutterBottom sx={{ mt: 2 }}>
              Classification
            </Typography>
          </Grid>

          <Grid item xs={12} md={4}>
            <FormControl fullWidth>
              <InputLabel>Customer Type</InputLabel>
              <Select
                value={formData.customer_type}
                label="Customer Type"
                onChange={(e) => handleChange('customer_type', e.target.value)}
              >
                <MenuItem value="retail">Retail</MenuItem>
                <MenuItem value="wholesale">Wholesale</MenuItem>
                <MenuItem value="distributor">Distributor</MenuItem>
                <MenuItem value="manufacturer">Manufacturer</MenuItem>
              </Select>
            </FormControl>
          </Grid>

          <Grid item xs={12} md={4}>
            <TextField
              fullWidth
              label="Territory"
              value={formData.territory}
              onChange={(e) => handleChange('territory', e.target.value)}
            />
          </Grid>

          <Grid item xs={12} md={4}>
            <FormControl fullWidth>
              <InputLabel>Status</InputLabel>
              <Select
                value={formData.status}
                label="Status"
                onChange={(e) => handleChange('status', e.target.value)}
              >
                <MenuItem value="active">Active</MenuItem>
                <MenuItem value="inactive">Inactive</MenuItem>
                <MenuItem value="blocked">Blocked</MenuItem>
              </Select>
            </FormControl>
          </Grid>

          <Grid item xs={12} md={6}>
            <FormControl fullWidth>
              <InputLabel>Rating</InputLabel>
              <Select
                value={formData.rating}
                label="Rating"
                onChange={(e) => handleChange('rating', e.target.value)}
              >
                <MenuItem value="1">1 - Poor</MenuItem>
                <MenuItem value="2">2 - Below Average</MenuItem>
                <MenuItem value="3">3 - Average</MenuItem>
                <MenuItem value="4">4 - Good</MenuItem>
                <MenuItem value="5">5 - Excellent</MenuItem>
              </Select>
            </FormControl>
          </Grid>

          {/* Notes */}
          <Grid item xs={12}>
            <TextField
              fullWidth
              multiline
              rows={3}
              label="Notes"
              value={formData.notes}
              onChange={(e) => handleChange('notes', e.target.value)}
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
                {loading ? 'Saving...' : 'Save Customer'}
              </Button>
            </Box>
          </Grid>
        </Grid>
      </form>
    </Paper>
  );
}
