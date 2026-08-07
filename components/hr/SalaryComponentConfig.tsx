'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  Grid,
  Chip,
  Switch,
  FormControlLabel
} from '@mui/material';
import {
  Add as AddIcon,
  Edit as EditIcon,
  Delete as DeleteIcon
} from '@mui/icons-material';
import { payrollService, type PayrollComponent } from '@/lib/services/payroll';

interface SalaryComponentConfigProps {
  companyId: string;
}

export default function SalaryComponentConfig({ companyId }: SalaryComponentConfigProps) {
  const [components, setComponents] = useState<PayrollComponent[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingComponent, setEditingComponent] = useState<PayrollComponent | null>(null);
  const [formData, setFormData] = useState<{
    component_code: string;
    component_name: string;
    component_type: 'earning' | 'deduction' | 'employer_contribution';
    category: string;
    calculation_type: 'fixed' | 'percentage' | 'formula';
    calculation_value: number;
    is_taxable: boolean;
    is_statutory: boolean;
    affects_gross: boolean;
    affects_net: boolean;
    display_order: number;
  }>({
    component_code: '',
    component_name: '',
    component_type: 'earning',
    category: '',
    calculation_type: 'fixed',
    calculation_value: 0,
    is_taxable: true,
    is_statutory: false,
    affects_gross: true,
    affects_net: true,
    display_order: 0
  });

  useEffect(() => {
    loadComponents();
  }, [companyId]);

  const loadComponents = async () => {
    try {
      const data = await payrollService.getPayrollComponents(companyId);
      setComponents(data || []);
    } catch (error) {
      console.error('Error loading components:', error);
    }
  };

  const handleOpenDialog = (component?: PayrollComponent) => {
    if (component) {
      setEditingComponent(component);
      setFormData({
        component_code: component.component_code,
        component_name: component.component_name,
        component_type: component.component_type,
        category: component.category || '',
        calculation_type: component.calculation_type,
        calculation_value: component.calculation_value || 0,
        is_taxable: component.is_taxable,
        is_statutory: component.is_statutory,
        affects_gross: component.affects_gross,
        affects_net: component.affects_net,
        display_order: component.display_order
      });
    } else {
      setEditingComponent(null);
      setFormData({
        component_code: '',
        component_name: '',
        component_type: 'earning',
        category: '',
        calculation_type: 'fixed',
        calculation_value: 0,
        is_taxable: true,
        is_statutory: false,
        affects_gross: true,
        affects_net: true,
        display_order: components.length
      });
    }
    setDialogOpen(true);
  };

  const handleSave = async () => {
    try {
      if (editingComponent) {
        await payrollService.updatePayrollComponent(editingComponent.id, formData);
      } else {
        await payrollService.createPayrollComponent({
          ...formData,
          company_id: companyId,
          is_active: true
        });
      }
      setDialogOpen(false);
      loadComponents();
    } catch (error) {
      console.error('Error saving component:', error);
    }
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h6">Salary Components</Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => handleOpenDialog()}
        >
          Add Component
        </Button>
      </Box>

      <TableContainer component={Paper}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Code</TableCell>
              <TableCell>Name</TableCell>
              <TableCell>Type</TableCell>
              <TableCell>Calculation</TableCell>
              <TableCell>Taxable</TableCell>
              <TableCell>Statutory</TableCell>
              <TableCell align="center">Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {components.map((component) => (
              <TableRow key={component.id}>
                <TableCell>{component.component_code}</TableCell>
                <TableCell>{component.component_name}</TableCell>
                <TableCell>
                  <Chip
                    label={component.component_type}
                    size="small"
                    color={component.component_type === 'earning' ? 'success' : 'error'}
                  />
                </TableCell>
                <TableCell>
                  {component.calculation_type === 'fixed' ? 'Fixed' : 'Percentage'}
                  {component.calculation_value && ` (${component.calculation_value})`}
                </TableCell>
                <TableCell>
                  {component.is_taxable ? 'Yes' : 'No'}
                </TableCell>
                <TableCell>
                  {component.is_statutory ? 'Yes' : 'No'}
                </TableCell>
                <TableCell align="center">
                  <IconButton size="small" onClick={() => handleOpenDialog(component)}>
                    <EditIcon fontSize="small" />
                  </IconButton>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={dialogOpen} onClose={() => setDialogOpen(false)} maxWidth="md" fullWidth>
        <DialogTitle>
          {editingComponent ? 'Edit Component' : 'Add Component'}
        </DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Component Code"
                value={formData.component_code}
                onChange={(e) => setFormData({ ...formData, component_code: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Component Name"
                value={formData.component_name}
                onChange={(e) => setFormData({ ...formData, component_name: e.target.value })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                select
                label="Component Type"
                value={formData.component_type}
                onChange={(e) => setFormData({ ...formData, component_type: e.target.value as any })}
              >
                <MenuItem value="earning">Earning</MenuItem>
                <MenuItem value="deduction">Deduction</MenuItem>
                <MenuItem value="employer_contribution">Employer Contribution</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                label="Category"
                value={formData.category}
                onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                placeholder="e.g., basic, allowance, statutory"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                select
                label="Calculation Type"
                value={formData.calculation_type}
                onChange={(e) => setFormData({ ...formData, calculation_type: e.target.value as any })}
              >
                <MenuItem value="fixed">Fixed Amount</MenuItem>
                <MenuItem value="percentage">Percentage</MenuItem>
                <MenuItem value="formula">Formula</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                type="number"
                label="Calculation Value"
                value={formData.calculation_value}
                onChange={(e) => setFormData({ ...formData, calculation_value: parseFloat(e.target.value) })}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.is_taxable}
                    onChange={(e) => setFormData({ ...formData, is_taxable: e.target.checked })}
                  />
                }
                label="Taxable"
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <FormControlLabel
                control={
                  <Switch
                    checked={formData.is_statutory}
                    onChange={(e) => setFormData({ ...formData, is_statutory: e.target.checked })}
                  />
                }
                label="Statutory"
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={handleSave}>
            Save
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
