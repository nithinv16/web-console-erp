'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Button,
  Card,
  CardContent,
  Checkbox,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  FormControl,
  FormControlLabel,
  Grid,
  IconButton,
  InputLabel,
  MenuItem,
  Select,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
  Paper,
  Chip,
} from '@mui/material';
import {
  Add as AddIcon,
  Delete as DeleteIcon,
  CheckCircle as CheckCircleIcon,
  Cancel as CancelIcon,
} from '@mui/icons-material';
import {
  qualityService,
  QualityCheck,
  QualityCheckResult,
  QualityCheckTemplate,
  QualityCheckItem,
} from '@/lib/services/quality';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';

interface QualityCheckFormProps {
  check: QualityCheck | null;
  onSave: () => void;
  onCancel: () => void;
}

export default function QualityCheckForm({
  check,
  onSave,
  onCancel,
}: QualityCheckFormProps) {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [loading, setLoading] = useState(false);
  const [templates, setTemplates] = useState<QualityCheckTemplate[]>([]);
  const [checkItems, setCheckItems] = useState<QualityCheckItem[]>([]);
  const [checkResults, setCheckResults] = useState<Partial<QualityCheckResult>[]>([]);
  
  const [formData, setFormData] = useState({
    check_type: check?.check_type || 'in_process',
    template_id: check?.template_id || '',
    product_id: check?.product_id || '',
    batch_number: check?.batch_number || '',
    serial_number: check?.serial_number || '',
    quantity_inspected: check?.quantity_inspected || 0,
    quantity_passed: check?.quantity_passed || 0,
    quantity_failed: check?.quantity_failed || 0,
    inspector_name: check?.inspector_name || user?.email || '',
    inspection_date: check?.inspection_date 
      ? new Date(check.inspection_date).toISOString().split('T')[0]
      : new Date().toISOString().split('T')[0],
    status: check?.status || 'pending',
    overall_result: check?.overall_result || undefined,
    notes: check?.notes || '',
  });

  useEffect(() => {
    if (sellerId) {
      loadTemplates();
    }
    if (check?.id) {
      loadCheckResults();
    }
  }, [user, check]);

  useEffect(() => {
    if (formData.template_id) {
      loadTemplateItems(formData.template_id);
    }
  }, [formData.template_id]);

  const loadTemplates = async () => {
    if (!sellerId) return;

    try {
      const { data } = await qualityService.getQualityCheckTemplates(
        sellerId,
        { is_active: true }
      );
      setTemplates(data || []);
    } catch (error) {
      console.error('Error loading templates:', error);
    }
  };

  const loadTemplateItems = async (templateId: string) => {
    try {
      const { data } = await qualityService.getQualityCheckItems(templateId);
      setCheckItems(data || []);
      
      // Initialize check results if new check
      if (!check?.id && data) {
        const initialResults = data.map(item => ({
          check_item_id: item.id,
          check_point: item.check_point,
          measurement_type: item.measurement_type,
          result_status: 'na' as const,
          checked_at: new Date().toISOString(),
          checked_by: user?.id,
        }));
        setCheckResults(initialResults);
      }
    } catch (error) {
      console.error('Error loading template items:', error);
    }
  };

  const loadCheckResults = async () => {
    if (!check?.id) return;

    try {
      const { data } = await qualityService.getQualityCheckResults(check.id);
      setCheckResults(data || []);
    } catch (error) {
      console.error('Error loading check results:', error);
    }
  };

  const handleInputChange = (field: string, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleResultChange = (index: number, field: string, value: any) => {
    setCheckResults(prev => {
      const updated = [...prev];
      updated[index] = { ...updated[index], [field]: value };
      
      // Auto-calculate pass/fail for numeric measurements
      if (field === 'numeric_value' && checkItems[index]) {
        const item = checkItems[index];
        const numValue = parseFloat(value);
        
        if (item.tolerance_min !== null && item.tolerance_min !== undefined && 
            item.tolerance_max !== null && item.tolerance_max !== undefined) {
          const isWithinSpec = numValue >= item.tolerance_min && numValue <= item.tolerance_max;
          updated[index].is_within_spec = isWithinSpec;
          updated[index].result_status = isWithinSpec ? 'passed' : 'failed';
          updated[index].deviation = Math.abs(numValue - ((item.tolerance_min + item.tolerance_max) / 2));
        }
      }
      
      return updated;
    });
  };

  const calculateTotals = () => {
    const passed = checkResults.filter(r => r.result_status === 'passed').length;
    const failed = checkResults.filter(r => r.result_status === 'failed').length;
    const total = checkResults.length;
    
    return { passed, failed, total };
  };

  const handleSubmit = async () => {
    if (!sellerId) return;

    setLoading(true);
    try {
      const totals = calculateTotals();
      
      const checkData = {
        ...formData,
        company_id: sellerId,
        check_number: check?.check_number || '',
        inspector_id: sellerId,
        quantity_passed: totals.passed,
        quantity_failed: totals.failed,
      };

      let checkId = check?.id;

      if (check?.id) {
        // Update existing check
        await qualityService.updateQualityCheck(check.id, checkData);
      } else {
        // Create new check
        const { data: newCheck } = await qualityService.createQualityCheck(checkData);
        checkId = newCheck?.id;
      }

      // Save check results
      if (checkId) {
        for (const result of checkResults) {
          if (result.id) {
            await qualityService.updateQualityCheckResult(result.id, result);
          } else {
            await qualityService.createQualityCheckResult({
              ...result,
              quality_check_id: checkId,
            } as any);
          }
        }
      }

      onSave();
    } catch (error) {
      console.error('Error saving quality check:', error);
      alert('Failed to save quality check');
    } finally {
      setLoading(false);
    }
  };

  const handleComplete = async (result: 'passed' | 'failed' | 'conditional') => {
    if (!check?.id) return;

    setLoading(true);
    try {
      await qualityService.completeQualityCheck(check.id, result);
      onSave();
    } catch (error) {
      console.error('Error completing quality check:', error);
      alert('Failed to complete quality check');
    } finally {
      setLoading(false);
    }
  };

  const isViewMode = check?.status === 'completed';

  return (
    <>
      <DialogTitle>
        {check ? `Quality Check: ${check.check_number}` : 'New Quality Check'}
        {check?.overall_result && (
          <Chip
            label={check.overall_result}
            color={
              check.overall_result === 'passed' ? 'success' :
              check.overall_result === 'failed' ? 'error' : 'warning'
            }
            size="small"
            sx={{ ml: 2 }}
          />
        )}
      </DialogTitle>
      <DialogContent dividers>
        <Grid container spacing={3}>
          {/* Basic Information */}
          <Grid item xs={12}>
            <Typography variant="h6" gutterBottom>
              Basic Information
            </Typography>
          </Grid>

          <Grid item xs={12} sm={6}>
            <FormControl fullWidth>
              <InputLabel>Check Type</InputLabel>
              <Select
                value={formData.check_type}
                onChange={(e) => handleInputChange('check_type', e.target.value)}
                disabled={isViewMode}
              >
                <MenuItem value="incoming">Incoming Inspection</MenuItem>
                <MenuItem value="in_process">In-Process Inspection</MenuItem>
                <MenuItem value="final">Final Inspection</MenuItem>
                <MenuItem value="random">Random Inspection</MenuItem>
              </Select>
            </FormControl>
          </Grid>

          <Grid item xs={12} sm={6}>
            <FormControl fullWidth>
              <InputLabel>Template</InputLabel>
              <Select
                value={formData.template_id}
                onChange={(e) => handleInputChange('template_id', e.target.value)}
                disabled={isViewMode}
              >
                <MenuItem value="">None</MenuItem>
                {templates.map((template) => (
                  <MenuItem key={template.id} value={template.id}>
                    {template.template_name}
                  </MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Batch Number"
              value={formData.batch_number}
              onChange={(e) => handleInputChange('batch_number', e.target.value)}
              disabled={isViewMode}
            />
          </Grid>

          <Grid item xs={12} sm={6}>
            <TextField
              fullWidth
              label="Serial Number"
              value={formData.serial_number}
              onChange={(e) => handleInputChange('serial_number', e.target.value)}
              disabled={isViewMode}
            />
          </Grid>

          <Grid item xs={12} sm={4}>
            <TextField
              fullWidth
              type="number"
              label="Quantity Inspected"
              value={formData.quantity_inspected}
              onChange={(e) => handleInputChange('quantity_inspected', parseFloat(e.target.value))}
              disabled={isViewMode}
            />
          </Grid>

          <Grid item xs={12} sm={4}>
            <TextField
              fullWidth
              label="Inspector"
              value={formData.inspector_name}
              onChange={(e) => handleInputChange('inspector_name', e.target.value)}
              disabled={isViewMode}
            />
          </Grid>

          <Grid item xs={12} sm={4}>
            <TextField
              fullWidth
              type="date"
              label="Inspection Date"
              value={formData.inspection_date}
              onChange={(e) => handleInputChange('inspection_date', e.target.value)}
              disabled={isViewMode}
              InputLabelProps={{ shrink: true }}
            />
          </Grid>

          {/* Inspection Checklist */}
          {checkItems.length > 0 && (
            <>
              <Grid item xs={12}>
                <Divider sx={{ my: 2 }} />
                <Typography variant="h6" gutterBottom>
                  Inspection Checklist
                </Typography>
              </Grid>

              <Grid item xs={12}>
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Check Point</TableCell>
                        <TableCell>Type</TableCell>
                        <TableCell>Specification</TableCell>
                        <TableCell>Result</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell>Notes</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {checkItems.map((item, index) => (
                        <TableRow key={item.id}>
                          <TableCell>
                            <Typography variant="body2" fontWeight="medium">
                              {item.check_point}
                              {item.is_critical && (
                                <Chip label="Critical" size="small" color="error" sx={{ ml: 1 }} />
                              )}
                            </Typography>
                            {item.description && (
                              <Typography variant="caption" color="text.secondary">
                                {item.description}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            <Chip label={item.measurement_type} size="small" />
                          </TableCell>
                          <TableCell>
                            {item.specification || '-'}
                            {item.tolerance_min !== null && item.tolerance_max !== null && (
                              <Typography variant="caption" display="block">
                                {item.tolerance_min} - {item.tolerance_max} {item.unit_of_measure}
                              </Typography>
                            )}
                          </TableCell>
                          <TableCell>
                            {item.measurement_type === 'pass_fail' ? (
                              <FormControl size="small" fullWidth>
                                <Select
                                  value={checkResults[index]?.result_status || 'na'}
                                  onChange={(e) => handleResultChange(index, 'result_status', e.target.value)}
                                  disabled={isViewMode}
                                >
                                  <MenuItem value="na">N/A</MenuItem>
                                  <MenuItem value="passed">Passed</MenuItem>
                                  <MenuItem value="failed">Failed</MenuItem>
                                </Select>
                              </FormControl>
                            ) : item.measurement_type === 'numeric' || item.measurement_type === 'measurement' ? (
                              <TextField
                                size="small"
                                type="number"
                                value={checkResults[index]?.numeric_value || ''}
                                onChange={(e) => handleResultChange(index, 'numeric_value', e.target.value)}
                                disabled={isViewMode}
                                fullWidth
                              />
                            ) : (
                              <TextField
                                size="small"
                                value={checkResults[index]?.result_value || ''}
                                onChange={(e) => handleResultChange(index, 'result_value', e.target.value)}
                                disabled={isViewMode}
                                fullWidth
                              />
                            )}
                          </TableCell>
                          <TableCell>
                            {checkResults[index]?.result_status === 'passed' && (
                              <Chip icon={<CheckCircleIcon />} label="Pass" color="success" size="small" />
                            )}
                            {checkResults[index]?.result_status === 'failed' && (
                              <Chip icon={<CancelIcon />} label="Fail" color="error" size="small" />
                            )}
                          </TableCell>
                          <TableCell>
                            <TextField
                              size="small"
                              value={checkResults[index]?.notes || ''}
                              onChange={(e) => handleResultChange(index, 'notes', e.target.value)}
                              disabled={isViewMode}
                              placeholder="Notes..."
                              fullWidth
                            />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableContainer>
              </Grid>
            </>
          )}

          {/* Summary */}
          <Grid item xs={12}>
            <Divider sx={{ my: 2 }} />
            <Typography variant="h6" gutterBottom>
              Summary
            </Typography>
          </Grid>

          <Grid item xs={12} sm={4}>
            <Card variant="outlined">
              <CardContent>
                <Typography color="text.secondary" gutterBottom>
                  Total Checks
                </Typography>
                <Typography variant="h4">
                  {calculateTotals().total}
                </Typography>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} sm={4}>
            <Card variant="outlined" sx={{ borderColor: 'success.main' }}>
              <CardContent>
                <Typography color="text.secondary" gutterBottom>
                  Passed
                </Typography>
                <Typography variant="h4" color="success.main">
                  {calculateTotals().passed}
                </Typography>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12} sm={4}>
            <Card variant="outlined" sx={{ borderColor: 'error.main' }}>
              <CardContent>
                <Typography color="text.secondary" gutterBottom>
                  Failed
                </Typography>
                <Typography variant="h4" color="error.main">
                  {calculateTotals().failed}
                </Typography>
              </CardContent>
            </Card>
          </Grid>

          <Grid item xs={12}>
            <TextField
              fullWidth
              multiline
              rows={3}
              label="Notes"
              value={formData.notes}
              onChange={(e) => handleInputChange('notes', e.target.value)}
              disabled={isViewMode}
            />
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions>
        <Button onClick={onCancel}>
          {isViewMode ? 'Close' : 'Cancel'}
        </Button>
        {!isViewMode && (
          <>
            <Button
              onClick={handleSubmit}
              variant="contained"
              disabled={loading}
            >
              Save
            </Button>
            {check?.id && check.status !== 'completed' && (
              <>
                <Button
                  onClick={() => handleComplete('passed')}
                  variant="contained"
                  color="success"
                  disabled={loading}
                  startIcon={<CheckCircleIcon />}
                >
                  Complete as Passed
                </Button>
                <Button
                  onClick={() => handleComplete('failed')}
                  variant="contained"
                  color="error"
                  disabled={loading}
                  startIcon={<CancelIcon />}
                >
                  Complete as Failed
                </Button>
              </>
            )}
          </>
        )}
      </DialogActions>
    </>
  );
}
