'use client';

import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Grid,
  TextField,
  Typography,
  Box,
  Alert,
  Stepper,
  Step,
  StepLabel,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  Card,
  CardContent,
  Checkbox,
  FormControlLabel,
  Divider,
} from '@mui/material';
import {
  CheckCircle as CheckCircleIcon,
  Warning as WarningIcon,
  Error as ErrorIcon,
} from '@mui/icons-material';
import { useAuth } from '@/contexts/AuthContext';
import {
  productionCompletionService,
  type MaterialConsumptionValidation,
  type ProductionCost,
  type ProductionCompletionSummary,
} from '@/lib/services/production-completion';
import { type ProductionOrder } from '@/lib/services/production';
import { formatCurrency } from '@/lib/utils/formatting';

interface ProductionCompletionDialogProps {
  open: boolean;
  workOrder: ProductionOrder;
  onClose: () => void;
  onComplete: () => void;
}

const steps = ['Receipt Details', 'Material Validation', 'Cost Review', 'Complete'];

export default function ProductionCompletionDialog({
  open,
  workOrder,
  onClose,
  onComplete,
}: ProductionCompletionDialogProps) {
  const { user } = useAuth();
  const [activeStep, setActiveStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  
  // Form state
  const [formData, setFormData] = useState({
    quantity_received: workOrder.quantity_produced,
    quantity_accepted: workOrder.quantity_produced,
    quantity_rejected: 0,
    warehouse_id: workOrder.warehouse_id || '',
    batch_number: '',
    serial_numbers: [] as string[],
    quality_checked: false,
    quality_check_notes: '',
    notes: '',
  });
  
  // Validation and cost data
  const [materialValidation, setMaterialValidation] = useState<MaterialConsumptionValidation[]>([]);
  const [productionCost, setProductionCost] = useState<ProductionCost | null>(null);
  const [completionSummary, setCompletionSummary] = useState<ProductionCompletionSummary | null>(null);

  useEffect(() => {
    if (open) {
      setActiveStep(0);
      setFormData({
        quantity_received: workOrder.quantity_produced,
        quantity_accepted: workOrder.quantity_produced,
        quantity_rejected: 0,
        warehouse_id: workOrder.warehouse_id || '',
        batch_number: '',
        serial_numbers: [],
        quality_checked: false,
        quality_check_notes: '',
        notes: '',
      });
      setMaterialValidation([]);
      setProductionCost(null);
      setCompletionSummary(null);
      setError('');
    }
  }, [open, workOrder]);

  const handleNext = async () => {
    setError('');
    
    if (activeStep === 0) {
      // Validate receipt details
      if (!formData.warehouse_id) {
        setError('Please select a warehouse');
        return;
      }
      if (formData.quantity_received !== formData.quantity_accepted + formData.quantity_rejected) {
        setError('Accepted + Rejected must equal Received quantity');
        return;
      }
    } else if (activeStep === 1) {
      // Load material validation
      try {
        setLoading(true);
        const { data, error: validationError } = await productionCompletionService.validateMaterialConsumption(
          workOrder.id,
          formData.quantity_accepted
        );
        
        if (validationError) throw validationError;
        
        setMaterialValidation(data || []);
      } catch (err) {
        console.error('Error validating materials:', err);
        setError('Failed to validate material consumption');
        return;
      } finally {
        setLoading(false);
      }
    } else if (activeStep === 2) {
      // Load production cost
      try {
        setLoading(true);
        const { data, error: costError } = await productionCompletionService.calculateProductionCost(
          workOrder.id
        );
        
        if (costError) throw costError;
        
        setProductionCost(data);
      } catch (err) {
        console.error('Error calculating cost:', err);
        setError('Failed to calculate production cost');
        return;
      } finally {
        setLoading(false);
      }
    }
    
    setActiveStep((prev) => prev + 1);
  };

  const handleBack = () => {
    setActiveStep((prev) => prev - 1);
  };

  const handleComplete = async () => {
    try {
      setLoading(true);
      setError('');
      
      const { data, error: completionError } = await productionCompletionService.completeProduction(
        workOrder.id,
        {
          ...formData,
          received_by: user?.id || '',
        }
      );
      
      if (completionError) throw completionError;
      
      setCompletionSummary(data);
      onComplete();
      onClose();
    } catch (err: any) {
      console.error('Error completing production:', err);
      setError(err.message || 'Failed to complete production');
    } finally {
      setLoading(false);
    }
  };

  const hasValidationIssues = materialValidation.some(v => !v.is_within_tolerance);

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>Complete Production - {workOrder.work_order_number}</DialogTitle>
      <DialogContent>
        <Box sx={{ pt: 2 }}>
          <Stepper activeStep={activeStep} sx={{ mb: 4 }}>
            {steps.map((label) => (
              <Step key={label}>
                <StepLabel>{label}</StepLabel>
              </Step>
            ))}
          </Stepper>

          {error && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {error}
            </Alert>
          )}

          {/* Step 0: Receipt Details */}
          {activeStep === 0 && (
            <Grid container spacing={2}>
              <Grid item xs={12}>
                <Typography variant="h6" gutterBottom>
                  Finished Goods Receipt
                </Typography>
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth
                  label="Quantity Received"
                  type="number"
                  value={formData.quantity_received}
                  onChange={(e) => setFormData({ ...formData, quantity_received: parseFloat(e.target.value) })}
                  required
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth
                  label="Quantity Accepted"
                  type="number"
                  value={formData.quantity_accepted}
                  onChange={(e) => setFormData({ ...formData, quantity_accepted: parseFloat(e.target.value) })}
                  required
                />
              </Grid>
              <Grid item xs={12} md={4}>
                <TextField
                  fullWidth
                  label="Quantity Rejected"
                  type="number"
                  value={formData.quantity_rejected}
                  onChange={(e) => setFormData({ ...formData, quantity_rejected: parseFloat(e.target.value) })}
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Warehouse ID"
                  value={formData.warehouse_id}
                  onChange={(e) => setFormData({ ...formData, warehouse_id: e.target.value })}
                  required
                />
              </Grid>
              <Grid item xs={12} md={6}>
                <TextField
                  fullWidth
                  label="Batch Number"
                  value={formData.batch_number}
                  onChange={(e) => setFormData({ ...formData, batch_number: e.target.value })}
                />
              </Grid>
              <Grid item xs={12}>
                <FormControlLabel
                  control={
                    <Checkbox
                      checked={formData.quality_checked}
                      onChange={(e) => setFormData({ ...formData, quality_checked: e.target.checked })}
                    />
                  }
                  label="Quality Check Completed"
                />
              </Grid>
              {formData.quality_checked && (
                <Grid item xs={12}>
                  <TextField
                    fullWidth
                    label="Quality Check Notes"
                    multiline
                    rows={2}
                    value={formData.quality_check_notes}
                    onChange={(e) => setFormData({ ...formData, quality_check_notes: e.target.value })}
                  />
                </Grid>
              )}
              <Grid item xs={12}>
                <TextField
                  fullWidth
                  label="Notes"
                  multiline
                  rows={2}
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                />
              </Grid>
            </Grid>
          )}

          {/* Step 1: Material Validation */}
          {activeStep === 1 && (
            <Box>
              <Typography variant="h6" gutterBottom>
                Material Consumption Validation
              </Typography>
              {hasValidationIssues && (
                <Alert severity="warning" sx={{ mb: 2 }}>
                  Some materials have consumption variances outside tolerance
                </Alert>
              )}
              <TableContainer>
                <Table size="small">
                  <TableHead>
                    <TableRow>
                      <TableCell>Material</TableCell>
                      <TableCell align="right">Expected</TableCell>
                      <TableCell align="right">Actual</TableCell>
                      <TableCell align="right">Variance</TableCell>
                      <TableCell align="center">Status</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {materialValidation.map((v) => (
                      <TableRow key={v.product_id}>
                        <TableCell>
                          {v.product_name}
                          <br />
                          <Typography variant="caption" color="text.secondary">
                            {v.sku}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          {v.expected_quantity.toFixed(2)} {v.unit_of_measure}
                        </TableCell>
                        <TableCell align="right">
                          {v.actual_quantity.toFixed(2)} {v.unit_of_measure}
                        </TableCell>
                        <TableCell align="right">
                          {v.variance.toFixed(2)} ({v.variance_percentage.toFixed(1)}%)
                        </TableCell>
                        <TableCell align="center">
                          {v.is_within_tolerance ? (
                            <CheckCircleIcon color="success" />
                          ) : (
                            <WarningIcon color="warning" />
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                    {materialValidation.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} align="center">
                          No material validation data available
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </TableContainer>
            </Box>
          )}

          {/* Step 2: Cost Review */}
          {activeStep === 2 && productionCost && (
            <Box>
              <Typography variant="h6" gutterBottom>
                Production Cost Summary
              </Typography>
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <Card variant="outlined">
                    <CardContent>
                      <Typography variant="body2" color="text.secondary">
                        Material Cost
                      </Typography>
                      <Typography variant="h6">
                        {formatCurrency(productionCost.material_cost)}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} md={6}>
                  <Card variant="outlined">
                    <CardContent>
                      <Typography variant="body2" color="text.secondary">
                        Labor Cost
                      </Typography>
                      <Typography variant="h6">
                        {formatCurrency(productionCost.labor_cost)}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} md={6}>
                  <Card variant="outlined">
                    <CardContent>
                      <Typography variant="body2" color="text.secondary">
                        Overhead Cost
                      </Typography>
                      <Typography variant="h6">
                        {formatCurrency(productionCost.overhead_cost)}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} md={6}>
                  <Card variant="outlined">
                    <CardContent>
                      <Typography variant="body2" color="text.secondary">
                        Scrap Cost
                      </Typography>
                      <Typography variant="h6">
                        {formatCurrency(productionCost.scrap_cost)}
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12}>
                  <Divider sx={{ my: 2 }} />
                </Grid>
                <Grid item xs={12} md={6}>
                  <Card variant="outlined" sx={{ bgcolor: 'primary.light' }}>
                    <CardContent>
                      <Typography variant="body2" color="text.secondary">
                        Total Cost
                      </Typography>
                      <Typography variant="h5">
                        {formatCurrency(productionCost.total_cost)}
                      </Typography>
                      <Typography variant="caption">
                        {formatCurrency(productionCost.cost_per_unit)} per unit
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
                <Grid item xs={12} md={6}>
                  <Card variant="outlined">
                    <CardContent>
                      <Typography variant="body2" color="text.secondary">
                        Cost Variance
                      </Typography>
                      <Typography
                        variant="h6"
                        color={productionCost.cost_variance > 0 ? 'error' : 'success'}
                      >
                        {formatCurrency(productionCost.cost_variance)}
                      </Typography>
                      <Typography variant="caption">
                        {productionCost.cost_variance_percentage.toFixed(1)}% vs estimated
                      </Typography>
                    </CardContent>
                  </Card>
                </Grid>
              </Grid>
            </Box>
          )}

          {/* Step 3: Complete */}
          {activeStep === 3 && (
            <Box textAlign="center" py={4}>
              <CheckCircleIcon color="success" sx={{ fontSize: 64, mb: 2 }} />
              <Typography variant="h6" gutterBottom>
                Ready to Complete Production
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Click Complete to finalize the production order and update inventory
              </Typography>
            </Box>
          )}
        </Box>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} disabled={loading}>
          Cancel
        </Button>
        {activeStep > 0 && (
          <Button onClick={handleBack} disabled={loading}>
            Back
          </Button>
        )}
        {activeStep < steps.length - 1 ? (
          <Button onClick={handleNext} variant="contained" disabled={loading}>
            Next
          </Button>
        ) : (
          <Button onClick={handleComplete} variant="contained" color="success" disabled={loading}>
            Complete Production
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
