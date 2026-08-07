'use client';

/**
 * Distribution List Form Component
 * 
 * Form for creating and editing distribution lists
 * 
 * Requirements: 16.8
 */

import React, { useState } from 'react';
import {
  Box,
  Button,
  Grid,
  TextField,
  Typography,
  Chip,
  IconButton,
  Alert,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
} from '@mui/material';
import {
  Add as AddIcon,
  Delete as DeleteIcon,
} from '@mui/icons-material';
import {
  reportSchedulerService,
  type DistributionList,
  type Recipient,
} from '@/lib/services/report-scheduler';

interface DistributionListFormProps {
  list?: DistributionList | null;
  companyId: string;
  userId: string;
  onSave: () => void;
  onCancel: () => void;
}

export default function DistributionListForm({ list, companyId, userId, onSave, onCancel }: DistributionListFormProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(list?.name || '');
  const [description, setDescription] = useState(list?.description || '');
  const [recipients, setRecipients] = useState<Recipient[]>(list?.recipients || []);
  const [newRecipient, setNewRecipient] = useState<Recipient>({
    email: '',
    name: '',
    type: 'to',
  });

  const handleAddRecipient = () => {
    if (!newRecipient.email.trim()) {
      setError('Email is required');
      return;
    }

    // Validate email format
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(newRecipient.email)) {
      setError('Invalid email format');
      return;
    }

    // Check for duplicates
    if (recipients.some(r => r.email === newRecipient.email)) {
      setError('This email is already in the list');
      return;
    }

    setRecipients(prev => [...prev, newRecipient]);
    setNewRecipient({ email: '', name: '', type: 'to' });
    setError(null);
  };

  const handleRemoveRecipient = (index: number) => {
    setRecipients(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);

    try {
      // Validate form
      if (!name.trim()) {
        setError('List name is required');
        setLoading(false);
        return;
      }

      if (recipients.length === 0) {
        setError('At least one recipient is required');
        setLoading(false);
        return;
      }

      // Create or update list
      if (list?.id) {
        await reportSchedulerService.updateDistributionList(list.id, {
          name,
          description,
          recipients,
        });
      } else {
        await reportSchedulerService.createDistributionList({
          company_id: companyId,
          name,
          description,
          recipients,
          created_by: userId,
        });
      }

      onSave();
    } catch (err: any) {
      console.error('Error saving distribution list:', err);
      setError(err.message || 'Failed to save distribution list');
    } finally {
      setLoading(false);
    }
  };

  const getRecipientTypeLabel = (type: string) => {
    switch (type) {
      case 'to': return 'To';
      case 'cc': return 'CC';
      case 'bcc': return 'BCC';
      default: return type;
    }
  };

  const getRecipientTypeColor = (type: string): "default" | "primary" | "secondary" => {
    switch (type) {
      case 'to': return 'primary';
      case 'cc': return 'secondary';
      case 'bcc': return 'default';
      default: return 'default';
    }
  };

  return (
    <Box component="form" onSubmit={handleSubmit}>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <Grid container spacing={3}>
        <Grid item xs={12}>
          <TextField
            fullWidth
            label="List Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            helperText="Give this distribution list a descriptive name"
          />
        </Grid>

        <Grid item xs={12}>
          <TextField
            fullWidth
            label="Description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            multiline
            rows={2}
            helperText="Optional description of this distribution list"
          />
        </Grid>

        <Grid item xs={12}>
          <Typography variant="h6" gutterBottom>
            Recipients
          </Typography>
        </Grid>

        <Grid item xs={12}>
          <Box sx={{ display: 'flex', gap: 2, mb: 2 }}>
            <TextField
              label="Email Address"
              value={newRecipient.email}
              onChange={(e) => setNewRecipient(prev => ({ ...prev, email: e.target.value }))}
              size="small"
              placeholder="user@example.com"
              sx={{ flex: 2 }}
            />
            <TextField
              label="Name (Optional)"
              value={newRecipient.name}
              onChange={(e) => setNewRecipient(prev => ({ ...prev, name: e.target.value }))}
              size="small"
              placeholder="John Doe"
              sx={{ flex: 1 }}
            />
            <FormControl sx={{ minWidth: 100 }} size="small">
              <InputLabel>Type</InputLabel>
              <Select
                value={newRecipient.type}
                onChange={(e) => setNewRecipient(prev => ({ ...prev, type: e.target.value as 'to' | 'cc' | 'bcc' }))}
                label="Type"
              >
                <MenuItem value="to">To</MenuItem>
                <MenuItem value="cc">CC</MenuItem>
                <MenuItem value="bcc">BCC</MenuItem>
              </Select>
            </FormControl>
            <Button
              variant="outlined"
              startIcon={<AddIcon />}
              onClick={handleAddRecipient}
            >
              Add
            </Button>
          </Box>

          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
            {recipients.map((recipient, index) => (
              <Box
                key={index}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  p: 1,
                  border: '1px solid',
                  borderColor: 'divider',
                  borderRadius: 1,
                }}
              >
                <Chip
                  label={getRecipientTypeLabel(recipient.type)}
                  color={getRecipientTypeColor(recipient.type)}
                  size="small"
                />
                <Typography sx={{ flex: 1 }}>
                  {recipient.name ? `${recipient.name} <${recipient.email}>` : recipient.email}
                </Typography>
                <IconButton
                  size="small"
                  onClick={() => handleRemoveRecipient(index)}
                  color="error"
                >
                  <DeleteIcon />
                </IconButton>
              </Box>
            ))}
          </Box>

          {recipients.length === 0 && (
            <Typography variant="body2" color="textSecondary" sx={{ mt: 1 }}>
              No recipients added yet. Add at least one recipient.
            </Typography>
          )}

          {recipients.length > 0 && (
            <Typography variant="body2" color="textSecondary" sx={{ mt: 1 }}>
              Total recipients: {recipients.length} (To: {recipients.filter(r => r.type === 'to').length}, 
              CC: {recipients.filter(r => r.type === 'cc').length}, 
              BCC: {recipients.filter(r => r.type === 'bcc').length})
            </Typography>
          )}
        </Grid>

        <Grid item xs={12}>
          <Box sx={{ display: 'flex', gap: 2, justifyContent: 'flex-end', mt: 2 }}>
            <Button onClick={onCancel} disabled={loading}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={loading}
            >
              {loading ? 'Saving...' : list ? 'Update List' : 'Create List'}
            </Button>
          </Box>
        </Grid>
      </Grid>
    </Box>
  );
}
