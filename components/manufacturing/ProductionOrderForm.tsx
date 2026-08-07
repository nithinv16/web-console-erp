'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Grid,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Button,
  Typography,
  Alert,
  Card,
  CardContent,
  Divider,
  Chip,
  List,
  ListItem,
  ListItemText,
} from '@mui/material';
import { productionService, type ProductionOrder, type MaterialRequirement } from '@/lib/services/production';

interface ProductionOrderFormProps {
  order?: ProductionOrder;
  companyId: string;
  onSubmit: (order: Partial<ProductionOrder>) => void;
  onCancel: () => void;
}

export default function ProductionOrderForm({
  order,
  companyId,
  onSubmit,
  onCancel,
}: ProductionOrderFormProps) {
  const [formData, setFormData] = useState<Partial<ProductionOrder>>({
    product_id: '',
    quantity_to_produce: 0,
    priority: 'medium',
    status: 'planned',
    ...order,
  });
  const [materialRequirements, setMaterialRequirements] = useState<MaterialRequirement[]>([]);
  const [checkingMaterials, setCheckingMaterials] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (formData.product_id && formData.quantity_to_produce && formData.quantity_to_produce > 0) {
      checkMaterialAvailability();
    }
  }, [formData.product_id, formData.quantity_to_produce]);

  const checkMaterialAvailability = async () => {
    if (!formData.product_id || !formData.quantity_to_produce) return;

    try {
      setCheckingMaterials(true);
      const { data, error } = await productionService.checkMaterialAvailability(
        companyId,
        formData.product_id,
        formData.quantity_to_produce,
        formData.warehouse_id
      );

      if (error) throw error;

      setMaterialRequirements(data || []);
    } catch (err) {
      console.error('Error checking material availability:', err);
    } finally {
      setCheckingMaterials(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!formData.product_id || !formData.quantity_to_produce) {
      setError('Please fill in all required fields');
      return;
    }

    onSubmit(formData);
  };

  const hasShortage = materialRequirements.some(req => !req.is_available);

  return (
    <Box component="form" onSubmit={handleSubmit}>
      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <Grid container spacing={3}>
        {/* Basic Information */}
        <Grid item xs={12}>
          <Typography variant="h6" gutterBottom>
            Basic Information
          </Typography>
        </Grid>

        <Grid item xs={12} md={6}>
          <TextField
            fullWidth
            label="Product ID"
            value={formData.product_id || ''}
            onChange={(e) => setFormData({ ...formData, product_id: e.target.value })}
            required
            disabled={!!order}
          />
        </Grid>

        <Grid item xs={12} md={6}>
          <TextField
            fullWidth
            label="Quantity to Produce"
            type="number"
            value={formData.quantity_to_produce || 0}
            onChange={(e) =>
              setFormData({ ...formData, quantity_to_produce: parseFloat(e.target.value) })
            }
            required
            inputProps={{ min: 0, step: 0.01 }}
          />
        </Grid>

        <Grid item xs={12} md={6}>
          <FormControl fullWidth>
            <InputLabel>Priority</InputLabel>
            <Select
              value={formData.priority || 'medium'}
              onChange={(e) => setFormData({ ...formData, priority: e.target.value as any })}
              label="Priority"
            >
              <MenuItem value="low">Low</MenuItem>
              <MenuItem value="medium">Medium</MenuItem>
              <MenuItem value="high">High</MenuItem>
              <MenuItem value="urgent">Urgent</MenuItem>
            </Select>
          </FormControl>
        </Grid>

        <Grid item xs={12} md={6}>
          <FormControl fullWidth>
            <InputLabel>Status</InputLabel>
            <Select
              value={formData.status || 'planned'}
              onChange={(e) => setFormData({ ...formData, status: e.target.value as any })}
              label="Status"
            >
              <MenuItem value="planned">Planned</MenuItem>
              <MenuItem value="released">Released</MenuItem>
              <MenuItem value="in_progress">In Progress</MenuItem>
              <MenuItem value="completed">Completed</MenuItem>
              <MenuItem value="on_hold">On Hold</MenuItem>
              <MenuItem value="cancelled">Cancelled</MenuItem>
            </Select>
          </FormControl>
        </Grid>

        {/* Scheduling */}
        <Grid item xs={12}>
          <Divider sx={{ my: 2 }} />
          <Typography variant="h6" gutterBottom>
            Scheduling
          </Typography>
        </Grid>

        <Grid item xs={12} md={4}>
          <TextField
            fullWidth
            label="Planned Start Date"
            type="date"
            value={formData.planned_start_date?.split('T')[0] || ''}
            onChange={(e) => setFormData({ ...formData, planned_start_date: e.target.value })}
            InputLabelProps={{ shrink: true }}
          />
        </Grid>

        <Grid item xs={12} md={4}>
          <TextField
            fullWidth
            label="Planned End Date"
            type="date"
            value={formData.planned_end_date?.split('T')[0] || ''}
            onChange={(e) => setFormData({ ...formData, planned_end_date: e.target.value })}
            InputLabelProps={{ shrink: true }}
          />
        </Grid>

        <Grid item xs={12} md={4}>
          <TextField
            fullWidth
            label="Due Date"
            type="date"
            value={formData.due_date?.split('T')[0] || ''}
            onChange={(e) => setFormData({ ...formData, due_date: e.target.value })}
            InputLabelProps={{ shrink: true }}
          />
        </Grid>

        {/* Additional Information */}
        <Grid item xs={12}>
          <TextField
            fullWidth
            label="Warehouse ID"
            value={formData.warehouse_id || ''}
            onChange={(e) => setFormData({ ...formData, warehouse_id: e.target.value })}
          />
        </Grid>

        <Grid item xs={12}>
          <TextField
            fullWidth
            label="Production Line ID"
            value={formData.production_line_id || ''}
            onChange={(e) => setFormData({ ...formData, production_line_id: e.target.value })}
          />
        </Grid>

        <Grid item xs={12}>
          <TextField
            fullWidth
            label="Sales Order ID"
            value={formData.sales_order_id || ''}
            onChange={(e) => setFormData({ ...formData, sales_order_id: e.target.value })}
          />
        </Grid>

        <Grid item xs={12}>
          <TextField
            fullWidth
            label="Notes"
            multiline
            rows={3}
            value={formData.notes || ''}
            onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
          />
        </Grid>

        {/* Material Requirements */}
        {materialRequirements.length > 0 && (
          <Grid item xs={12}>
            <Divider sx={{ my: 2 }} />
            <Typography variant="h6" gutterBottom>
              Material Requirements
            </Typography>
            {hasShortage && (
              <Alert severity="warning" sx={{ mb: 2 }}>
                Some materials are not available in sufficient quantities
              </Alert>
            )}
            <Card variant="outlined">
              <CardContent>
                <List dense>
                  {materialRequirements.map((req) => (
                    <ListItem key={req.id}>
                      <ListItemText
                        primary={`${req.product_name} (${req.sku})`}
                        secondary={
                          <>
                            Required: {req.required_quantity} {req.unit_of_measure} | 
                            Available: {req.available_quantity} {req.unit_of_measure}
                            {req.shortage > 0 && (
                              <span style={{ color: 'red' }}>
                                {' '}| Shortage: {req.shortage} {req.unit_of_measure}
                              </span>
                            )}
                          </>
                        }
                      />
                      <Chip
                        label={req.is_available ? 'Available' : 'Shortage'}
                        color={req.is_available ? 'success' : 'error'}
                        size="small"
                      />
                    </ListItem>
                  ))}
                </List>
              </CardContent>
            </Card>
          </Grid>
        )}

        {/* Actions */}
        <Grid item xs={12}>
          <Box display="flex" justifyContent="flex-end" gap={2}>
            <Button onClick={onCancel}>Cancel</Button>
            <Button
              type="submit"
              variant="contained"
              disabled={checkingMaterials}
            >
              {order ? 'Update' : 'Create'} Production Order
            </Button>
          </Box>
        </Grid>
      </Grid>
    </Box>
  );
}
