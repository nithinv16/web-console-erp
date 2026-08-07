'use client';

/**
 * Scheme Configuration Wizard Component
 * 
 * Step-by-step wizard for creating and editing schemes
 * Supports: flat_discount, percentage, buy_x_get_y, volume_slab, value_slab
 * 
 * Requirements: 1.4, 1.5, 1.6
 */

import { useState } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Button,
  Stepper,
  Step,
  StepLabel,
  TextField,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  FormControlLabel,
  Checkbox,
  Box,
  Typography,
  Alert,
  IconButton,
  InputAdornment,
  Chip,
  Autocomplete,
} from '@mui/material';
import { Add as AddIcon, Delete as DeleteIcon } from '@mui/icons-material';
import type { Scheme, SchemeType, SchemeRules } from '@/lib/services/scheme-engine';

interface SchemeWizardProps {
  open: boolean;
  onClose: () => void;
  onSave: (scheme: Partial<Scheme>) => Promise<void>;
  initialData?: Partial<Scheme>;
  companyId: string;
}

const steps = ['Basic Info', 'Scheme Type & Rules', 'Applicability', 'Budget & Priority'];

const schemeTypes: { value: SchemeType; label: string; description: string }[] = [
  { value: 'flat_discount', label: 'Flat Discount', description: 'Fixed amount off (e.g., ₹100 off)' },
  { value: 'percentage', label: 'Percentage Discount', description: 'Percentage off (e.g., 10% off)' },
  { value: 'buy_x_get_y', label: 'Buy X Get Y', description: 'Buy X items, get Y free' },
  { value: 'volume_slab', label: 'Volume Slab', description: 'Discount based on quantity purchased' },
  { value: 'value_slab', label: 'Value Slab', description: 'Discount based on purchase value' },
];

export default function SchemeWizard({
  open,
  onClose,
  onSave,
  initialData,
  companyId,
}: SchemeWizardProps) {
  const [activeStep, setActiveStep] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Form state
  const [formData, setFormData] = useState<Partial<Scheme>>({
    company_id: companyId,
    code: '',
    name: '',
    description: '',
    scheme_type: 'percentage',
    start_date: new Date().toISOString().split('T')[0],
    end_date: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0],
    priority: 1,
    can_stack: false,
    rules: {},
    applicable_products: [],
    applicable_customers: [],
    applicable_customer_types: [],
    budget_limit: undefined,
    ...initialData,
  });

  const [volumeSlabs, setVolumeSlabs] = useState<Array<{
    min_quantity: number;
    max_quantity?: number;
    discount_percentage?: number;
    discount_amount?: number;
  }>>(formData.rules?.volume_slabs || [{ min_quantity: 0 }]);

  const [valueSlabs, setValueSlabs] = useState<Array<{
    min_value: number;
    max_value?: number;
    discount_percentage?: number;
    discount_amount?: number;
  }>>(formData.rules?.value_slabs || [{ min_value: 0 }]);

  const handleNext = () => {
    if (validateStep(activeStep)) {
      setActiveStep((prev) => prev + 1);
      setError(null);
    }
  };

  const handleBack = () => {
    setActiveStep((prev) => prev - 1);
    setError(null);
  };

  const validateStep = (step: number): boolean => {
    switch (step) {
      case 0: // Basic Info
        if (!formData.code || !formData.name || !formData.start_date || !formData.end_date) {
          setError('Please fill in all required fields');
          return false;
        }
        if (new Date(formData.end_date!) < new Date(formData.start_date!)) {
          setError('End date must be after start date');
          return false;
        }
        break;
      case 1: // Scheme Type & Rules
        if (!validateRules()) {
          return false;
        }
        break;
    }
    return true;
  };

  const validateRules = (): boolean => {
    const rules = formData.rules || {};
    
    switch (formData.scheme_type) {
      case 'flat_discount':
        if (!rules.flat_amount || rules.flat_amount <= 0) {
          setError('Please enter a valid discount amount');
          return false;
        }
        break;
      case 'percentage':
        if (!rules.percentage || rules.percentage <= 0 || rules.percentage > 100) {
          setError('Please enter a valid percentage (1-100)');
          return false;
        }
        break;
      case 'buy_x_get_y':
        if (!rules.buy_quantity || !rules.get_quantity) {
          setError('Please enter buy and get quantities');
          return false;
        }
        break;
      case 'volume_slab':
        if (volumeSlabs.length === 0) {
          setError('Please add at least one volume slab');
          return false;
        }
        break;
      case 'value_slab':
        if (valueSlabs.length === 0) {
          setError('Please add at least one value slab');
          return false;
        }
        break;
    }
    return true;
  };

  const handleSave = async () => {
    if (!validateStep(activeStep)) return;

    setLoading(true);
    setError(null);

    try {
      // Prepare rules based on scheme type
      let rules: SchemeRules = { ...formData.rules };
      
      if (formData.scheme_type === 'volume_slab') {
        rules.volume_slabs = volumeSlabs;
      } else if (formData.scheme_type === 'value_slab') {
        rules.value_slabs = valueSlabs;
      }

      await onSave({
        ...formData,
        rules,
      });
      
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save scheme');
    } finally {
      setLoading(false);
    }
  };

  const renderStepContent = (step: number) => {
    switch (step) {
      case 0:
        return renderBasicInfo();
      case 1:
        return renderSchemeTypeAndRules();
      case 2:
        return renderApplicability();
      case 3:
        return renderBudgetAndPriority();
      default:
        return null;
    }
  };

  const renderBasicInfo = () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 2 }}>
      <TextField
        label="Scheme Code"
        value={formData.code}
        onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
        required
        fullWidth
        helperText="Unique identifier for the scheme"
      />
      <TextField
        label="Scheme Name"
        value={formData.name}
        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
        required
        fullWidth
      />
      <TextField
        label="Description"
        value={formData.description}
        onChange={(e) => setFormData({ ...formData, description: e.target.value })}
        multiline
        rows={3}
        fullWidth
      />
      <Box sx={{ display: 'flex', gap: 2 }}>
        <TextField
          label="Start Date"
          type="date"
          value={formData.start_date}
          onChange={(e) => setFormData({ ...formData, start_date: e.target.value })}
          required
          fullWidth
          InputLabelProps={{ shrink: true }}
        />
        <TextField
          label="End Date"
          type="date"
          value={formData.end_date}
          onChange={(e) => setFormData({ ...formData, end_date: e.target.value })}
          required
          fullWidth
          InputLabelProps={{ shrink: true }}
        />
      </Box>
    </Box>
  );

  const renderSchemeTypeAndRules = () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 2 }}>
      <FormControl fullWidth>
        <InputLabel>Scheme Type</InputLabel>
        <Select
          value={formData.scheme_type}
          onChange={(e) => setFormData({ ...formData, scheme_type: e.target.value as SchemeType, rules: {} })}
          label="Scheme Type"
        >
          {schemeTypes.map((type) => (
            <MenuItem key={type.value} value={type.value}>
              <Box>
                <Typography variant="body1">{type.label}</Typography>
                <Typography variant="caption" color="text.secondary">
                  {type.description}
                </Typography>
              </Box>
            </MenuItem>
          ))}
        </Select>
      </FormControl>

      {formData.scheme_type === 'flat_discount' && (
        <TextField
          label="Discount Amount (₹)"
          type="number"
          value={formData.rules?.flat_amount || ''}
          onChange={(e) => setFormData({
            ...formData,
            rules: { ...formData.rules, flat_amount: parseFloat(e.target.value) }
          })}
          required
          fullWidth
          InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
        />
      )}

      {formData.scheme_type === 'percentage' && (
        <>
          <TextField
            label="Discount Percentage"
            type="number"
            value={formData.rules?.percentage || ''}
            onChange={(e) => setFormData({
              ...formData,
              rules: { ...formData.rules, percentage: parseFloat(e.target.value) }
            })}
            required
            fullWidth
            InputProps={{ endAdornment: <InputAdornment position="end">%</InputAdornment> }}
            inputProps={{ min: 0, max: 100, step: 0.1 }}
          />
          <TextField
            label="Maximum Discount Amount (Optional)"
            type="number"
            value={formData.rules?.max_discount_amount || ''}
            onChange={(e) => setFormData({
              ...formData,
              rules: { ...formData.rules, max_discount_amount: parseFloat(e.target.value) || undefined }
            })}
            fullWidth
            InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
          />
        </>
      )}

      {formData.scheme_type === 'buy_x_get_y' && (
        <Box sx={{ display: 'flex', gap: 2 }}>
          <TextField
            label="Buy Quantity"
            type="number"
            value={formData.rules?.buy_quantity || ''}
            onChange={(e) => setFormData({
              ...formData,
              rules: { ...formData.rules, buy_quantity: parseInt(e.target.value) }
            })}
            required
            fullWidth
            inputProps={{ min: 1 }}
          />
          <TextField
            label="Get Quantity Free"
            type="number"
            value={formData.rules?.get_quantity || ''}
            onChange={(e) => setFormData({
              ...formData,
              rules: { ...formData.rules, get_quantity: parseInt(e.target.value) }
            })}
            required
            fullWidth
            inputProps={{ min: 1 }}
          />
        </Box>
      )}

      {formData.scheme_type === 'volume_slab' && (
        <Box>
          <Typography variant="subtitle2" gutterBottom>Volume Slabs</Typography>
          {volumeSlabs.map((slab, index) => (
            <Box key={index} sx={{ display: 'flex', gap: 1, mb: 1, alignItems: 'center' }}>
              <TextField
                label="Min Qty"
                type="number"
                value={slab.min_quantity}
                onChange={(e) => {
                  const newSlabs = [...volumeSlabs];
                  newSlabs[index].min_quantity = parseInt(e.target.value);
                  setVolumeSlabs(newSlabs);
                }}
                size="small"
                sx={{ width: 100 }}
              />
              <TextField
                label="Max Qty"
                type="number"
                value={slab.max_quantity || ''}
                onChange={(e) => {
                  const newSlabs = [...volumeSlabs];
                  newSlabs[index].max_quantity = parseInt(e.target.value) || undefined;
                  setVolumeSlabs(newSlabs);
                }}
                size="small"
                sx={{ width: 100 }}
              />
              <TextField
                label="Discount %"
                type="number"
                value={slab.discount_percentage || ''}
                onChange={(e) => {
                  const newSlabs = [...volumeSlabs];
                  newSlabs[index].discount_percentage = parseFloat(e.target.value) || undefined;
                  setVolumeSlabs(newSlabs);
                }}
                size="small"
                sx={{ width: 120 }}
              />
              <IconButton
                onClick={() => setVolumeSlabs(volumeSlabs.filter((_, i) => i !== index))}
                size="small"
                color="error"
              >
                <DeleteIcon />
              </IconButton>
            </Box>
          ))}
          <Button
            startIcon={<AddIcon />}
            onClick={() => setVolumeSlabs([...volumeSlabs, { min_quantity: 0 }])}
            size="small"
          >
            Add Slab
          </Button>
        </Box>
      )}

      {formData.scheme_type === 'value_slab' && (
        <Box>
          <Typography variant="subtitle2" gutterBottom>Value Slabs</Typography>
          {valueSlabs.map((slab, index) => (
            <Box key={index} sx={{ display: 'flex', gap: 1, mb: 1, alignItems: 'center' }}>
              <TextField
                label="Min Value (₹)"
                type="number"
                value={slab.min_value}
                onChange={(e) => {
                  const newSlabs = [...valueSlabs];
                  newSlabs[index].min_value = parseFloat(e.target.value);
                  setValueSlabs(newSlabs);
                }}
                size="small"
                sx={{ width: 120 }}
              />
              <TextField
                label="Max Value (₹)"
                type="number"
                value={slab.max_value || ''}
                onChange={(e) => {
                  const newSlabs = [...valueSlabs];
                  newSlabs[index].max_value = parseFloat(e.target.value) || undefined;
                  setValueSlabs(newSlabs);
                }}
                size="small"
                sx={{ width: 120 }}
              />
              <TextField
                label="Discount %"
                type="number"
                value={slab.discount_percentage || ''}
                onChange={(e) => {
                  const newSlabs = [...valueSlabs];
                  newSlabs[index].discount_percentage = parseFloat(e.target.value) || undefined;
                  setValueSlabs(newSlabs);
                }}
                size="small"
                sx={{ width: 120 }}
              />
              <IconButton
                onClick={() => setValueSlabs(valueSlabs.filter((_, i) => i !== index))}
                size="small"
                color="error"
              >
                <DeleteIcon />
              </IconButton>
            </Box>
          ))}
          <Button
            startIcon={<AddIcon />}
            onClick={() => setValueSlabs([...valueSlabs, { min_value: 0 }])}
            size="small"
          >
            Add Slab
          </Button>
        </Box>
      )}
    </Box>
  );

  const renderApplicability = () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 2 }}>
      <Typography variant="body2" color="text.secondary">
        Leave fields empty to apply scheme to all products/customers
      </Typography>
      
      <TextField
        label="Applicable Products (comma-separated IDs)"
        value={formData.applicable_products?.join(', ') || ''}
        onChange={(e) => setFormData({
          ...formData,
          applicable_products: e.target.value.split(',').map(s => s.trim()).filter(Boolean)
        })}
        fullWidth
        multiline
        rows={2}
        helperText="Leave empty to apply to all products"
      />
      
      <TextField
        label="Applicable Customers (comma-separated IDs)"
        value={formData.applicable_customers?.join(', ') || ''}
        onChange={(e) => setFormData({
          ...formData,
          applicable_customers: e.target.value.split(',').map(s => s.trim()).filter(Boolean)
        })}
        fullWidth
        multiline
        rows={2}
        helperText="Leave empty to apply to all customers"
      />
      
      <FormControl fullWidth>
        <InputLabel>Customer Types</InputLabel>
        <Select
          multiple
          value={formData.applicable_customer_types || []}
          onChange={(e) => setFormData({
            ...formData,
            applicable_customer_types: e.target.value as string[]
          })}
          label="Customer Types"
          renderValue={(selected) => (
            <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.5 }}>
              {(selected as string[]).map((value) => (
                <Chip key={value} label={value} size="small" />
              ))}
            </Box>
          )}
        >
          <MenuItem value="B2B">B2B</MenuItem>
          <MenuItem value="B2C">B2C</MenuItem>
          <MenuItem value="Retail">Retail</MenuItem>
          <MenuItem value="Wholesale">Wholesale</MenuItem>
          <MenuItem value="Distributor">Distributor</MenuItem>
        </Select>
      </FormControl>
    </Box>
  );

  const renderBudgetAndPriority = () => (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2, mt: 2 }}>
      <TextField
        label="Budget Limit (Optional)"
        type="number"
        value={formData.budget_limit || ''}
        onChange={(e) => setFormData({
          ...formData,
          budget_limit: parseFloat(e.target.value) || undefined
        })}
        fullWidth
        InputProps={{ startAdornment: <InputAdornment position="start">₹</InputAdornment> }}
        helperText="Maximum total discount amount for this scheme"
      />
      
      <TextField
        label="Priority"
        type="number"
        value={formData.priority}
        onChange={(e) => setFormData({
          ...formData,
          priority: parseInt(e.target.value) || 1
        })}
        fullWidth
        inputProps={{ min: 1, max: 100 }}
        helperText="Higher priority schemes are applied first (1-100)"
      />
      
      <FormControlLabel
        control={
          <Checkbox
            checked={formData.can_stack || false}
            onChange={(e) => setFormData({ ...formData, can_stack: e.target.checked })}
          />
        }
        label="Allow stacking with other schemes"
      />
    </Box>
  );

  return (
    <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
      <DialogTitle>
        {initialData?.id ? 'Edit Scheme' : 'Create New Scheme'}
      </DialogTitle>
      <DialogContent>
        <Stepper activeStep={activeStep} sx={{ pt: 2, pb: 3 }}>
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

        {renderStepContent(activeStep)}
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
          <Button onClick={handleSave} variant="contained" disabled={loading}>
            {loading ? 'Saving...' : 'Save Scheme'}
          </Button>
        )}
      </DialogActions>
    </Dialog>
  );
}
