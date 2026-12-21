'use client';

/**
 * Ticket Form Component
 * 
 * Form for creating and editing support tickets with customer selection,
 * priority, category, and description.
 * 
 * Requirements: 7.8, 20.5
 */

import React, { useState, useEffect } from 'react';
import {
  Box,
  TextField,
  MenuItem,
  Button,
  Stack,
  Alert,
  CircularProgress,
  Autocomplete,
} from '@mui/material';
import { supportService } from '@/lib/services/support';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';
import { createClient as createSessionClient } from '@/lib/supabase';

const supabase = createSessionClient();

interface Customer {
  id: string;
  name: string;
  email?: string;
}

interface TicketFormProps {
  ticketId?: string;
  customerId?: string;
  onSuccess?: () => void;
  onCancel?: () => void;
}

export default function TicketForm({
  ticketId,
  customerId,
  onSuccess,
  onCancel,
}: TicketFormProps) {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loadingCustomers, setLoadingCustomers] = useState(false);

  // Form state
  const [formData, setFormData] = useState({
    customer_id: customerId || '',
    subject: '',
    description: '',
    category: '',
    priority: 'medium' as 'low' | 'medium' | 'high' | 'urgent',
    source: 'portal' as 'portal' | 'email' | 'phone' | 'chat' | 'web_form',
  });

  useEffect(() => {
    if (sellerId) {
      loadCustomers();
    }
  }, [sellerId]);

  useEffect(() => {
    if (ticketId) {
      loadTicket();
    }
  }, [ticketId]);

  const loadCustomers = async () => {
    if (!sellerId) return;

    try {
      setLoadingCustomers(true);
      const { data, error } = await supabase
        .from('customers')
        .select('id, name, email')
        .eq('company_id', sellerId)
        .eq('status', 'active')
        .order('name');

      if (error) throw error;

      setCustomers(data || []);
    } catch (err: any) {
      console.error('Failed to load customers:', err);
    } finally {
      setLoadingCustomers(false);
    }
  };

  const loadTicket = async () => {
    if (!ticketId) return;

    try {
      setLoading(true);
      const ticket = await supportService.getTicketById(ticketId);
      if (ticket) {
        setFormData({
          customer_id: ticket.customer_id,
          subject: ticket.subject,
          description: ticket.description,
          category: ticket.category || '',
          priority: ticket.priority,
          source: ticket.source,
        });
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load ticket');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!sellerId || !user?.id) {
      setError('User not authenticated');
      return;
    }

    if (!formData.customer_id) {
      setError('Please select a customer');
      return;
    }

    if (!formData.subject.trim()) {
      setError('Please enter a subject');
      return;
    }

    if (!formData.description.trim()) {
      setError('Please enter a description');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      if (ticketId) {
        // Update existing ticket
        await supportService.updateTicket(ticketId, {
          subject: formData.subject,
          description: formData.description,
          category: formData.category || undefined,
          priority: formData.priority,
        });
      } else {
        // Create new ticket
        await supportService.createTicket({
          customer_id: formData.customer_id,
          company_id: sellerId,
          subject: formData.subject,
          description: formData.description,
          category: formData.category || undefined,
          priority: formData.priority,
          source: formData.source,
          created_by: user.id,
        });
      }

      onSuccess?.();
    } catch (err: any) {
      setError(err.message || 'Failed to save ticket');
    } finally {
      setLoading(false);
    }
  };

  const selectedCustomer = customers.find(c => c.id === formData.customer_id);

  return (
    <Box component="form" onSubmit={handleSubmit}>
      <Stack spacing={3} sx={{ mt: 2 }}>
        {error && (
          <Alert severity="error" onClose={() => setError(null)}>
            {error}
          </Alert>
        )}

        <Autocomplete
          options={customers}
          getOptionLabel={(option) => option.name}
          value={selectedCustomer || null}
          onChange={(event, newValue) => {
            setFormData({ ...formData, customer_id: newValue?.id || '' });
          }}
          loading={loadingCustomers}
          disabled={!!customerId || !!ticketId}
          renderInput={(params) => (
            <TextField
              {...params}
              label="Customer"
              required
              InputProps={{
                ...params.InputProps,
                endAdornment: (
                  <>
                    {loadingCustomers ? <CircularProgress color="inherit" size={20} /> : null}
                    {params.InputProps.endAdornment}
                  </>
                ),
              }}
            />
          )}
        />

        <TextField
          label="Subject"
          value={formData.subject}
          onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
          required
          fullWidth
          placeholder="Brief description of the issue"
        />

        <TextField
          label="Description"
          value={formData.description}
          onChange={(e) => setFormData({ ...formData, description: e.target.value })}
          required
          fullWidth
          multiline
          rows={4}
          placeholder="Detailed description of the issue"
        />

        <TextField
          label="Category"
          value={formData.category}
          onChange={(e) => setFormData({ ...formData, category: e.target.value })}
          fullWidth
          select
        >
          <MenuItem value="">None</MenuItem>
          <MenuItem value="technical">Technical Issue</MenuItem>
          <MenuItem value="billing">Billing</MenuItem>
          <MenuItem value="product">Product Question</MenuItem>
          <MenuItem value="feature_request">Feature Request</MenuItem>
          <MenuItem value="complaint">Complaint</MenuItem>
          <MenuItem value="other">Other</MenuItem>
        </TextField>

        <TextField
          label="Priority"
          value={formData.priority}
          onChange={(e) => setFormData({ ...formData, priority: e.target.value as any })}
          required
          fullWidth
          select
        >
          <MenuItem value="low">Low</MenuItem>
          <MenuItem value="medium">Medium</MenuItem>
          <MenuItem value="high">High</MenuItem>
          <MenuItem value="urgent">Urgent</MenuItem>
        </TextField>

        {!ticketId && (
          <TextField
            label="Source"
            value={formData.source}
            onChange={(e) => setFormData({ ...formData, source: e.target.value as any })}
            required
            fullWidth
            select
          >
            <MenuItem value="portal">Customer Portal</MenuItem>
            <MenuItem value="email">Email</MenuItem>
            <MenuItem value="phone">Phone</MenuItem>
            <MenuItem value="chat">Chat</MenuItem>
            <MenuItem value="web_form">Web Form</MenuItem>
          </TextField>
        )}

        <Stack direction="row" spacing={2} justifyContent="flex-end">
          {onCancel && (
            <Button onClick={onCancel} disabled={loading}>
              Cancel
            </Button>
          )}
          <Button
            type="submit"
            variant="contained"
            disabled={loading}
          >
            {loading ? <CircularProgress size={24} /> : ticketId ? 'Update Ticket' : 'Create Ticket'}
          </Button>
        </Stack>
      </Stack>
    </Box>
  );
}

