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
  Chip,
  IconButton,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  MenuItem,
  Grid,
  Tabs,
  Tab,
  Alert,
  CircularProgress
} from '@mui/material';
import {
  Add as AddIcon,
  Visibility as ViewIcon,
  Calculate as CalculateIcon,
  CheckCircle as ApproveIcon,
  Payment as PaymentIcon,
  Download as DownloadIcon,
  Refresh as RefreshIcon
} from '@mui/icons-material';
import { payrollService, type PayrollPeriod, type PayrollRecord } from '@/lib/services/payroll';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';

interface TabPanelProps {
  children?: React.ReactNode;
  index: number;
  value: number;
}

function TabPanel(props: TabPanelProps) {
  const { children, value, index, ...other } = props;
  return (
    <div role="tabpanel" hidden={value !== index} {...other}>
      {value === index && <Box sx={{ p: 3 }}>{children}</Box>}
    </div>
  );
}

export default function PayrollPage() {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [tabValue, setTabValue] = useState(0);
  const [periods, setPeriods] = useState<PayrollPeriod[]>([]);
  const [selectedPeriod, setSelectedPeriod] = useState<PayrollPeriod | null>(null);
  const [payrollRecords, setPayrollRecords] = useState<PayrollRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  
  // Dialog states
  const [periodDialogOpen, setPeriodDialogOpen] = useState(false);
  const [newPeriod, setNewPeriod] = useState({
    period_name: '',
    period_type: 'monthly' as const,
    start_date: '',
    end_date: '',
    payment_date: ''
  });

  useEffect(() => {
    if (sellerId) {
      loadPeriods();
    }
  }, [user]);

  useEffect(() => {
    if (selectedPeriod) {
      loadPayrollRecords();
    }
  }, [selectedPeriod]);

  const loadPeriods = async () => {
    if (!sellerId) return;
    
    try {
      setLoading(true);
      const data = await payrollService.getPayrollPeriods(sellerId);
      setPeriods(data || []);
      if (data && data.length > 0 && !selectedPeriod) {
        setSelectedPeriod(data[0]);
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const loadPayrollRecords = async () => {
    if (!selectedPeriod) return;
    
    try {
      setLoading(true);
      const data = await payrollService.getPayrollRecords(selectedPeriod.id);
      setPayrollRecords(data || []);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleCreatePeriod = async () => {
    try {
      setLoading(true);
      await payrollService.createPayrollPeriod({
        ...newPeriod,
        company_id: user!.company_id,
        status: 'draft'
      });
      setSuccess('Payroll period created successfully');
      setPeriodDialogOpen(false);
      setNewPeriod({
        period_name: '',
        period_type: 'monthly',
        start_date: '',
        end_date: '',
        payment_date: ''
      });
      loadPeriods();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleProcessPayroll = async () => {
    if (!selectedPeriod || !sellerId) return;
    
    try {
      setLoading(true);
      await payrollService.processPayrollPeriod(selectedPeriod.id, sellerId);
      setSuccess('Payroll processed successfully');
      loadPayrollRecords();
      loadPeriods();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleApproveRecord = async (recordId: string) => {
    if (!user?.id) return;
    
    try {
      setLoading(true);
      await payrollService.approvePayrollRecord(recordId, user.id);
      setSuccess('Payroll record approved');
      loadPayrollRecords();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const getStatusColor = (status: string) => {
    const colors: Record<string, any> = {
      draft: 'default',
      processing: 'info',
      calculated: 'warning',
      approved: 'success',
      paid: 'success',
      cancelled: 'error'
    };
    return colors[status] || 'default';
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR'
    }).format(amount);
  };

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">Payroll Management</Typography>
        <Button
          variant="contained"
          startIcon={<AddIcon />}
          onClick={() => setPeriodDialogOpen(true)}
        >
          New Payroll Period
        </Button>
      </Box>

      {error && (
        <Alert severity="error" onClose={() => setError(null)} sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      {success && (
        <Alert severity="success" onClose={() => setSuccess(null)} sx={{ mb: 2 }}>
          {success}
        </Alert>
      )}

      <Grid container spacing={3}>
        {/* Period Selection */}
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent>
              <Typography variant="h6" gutterBottom>
                Payroll Periods
              </Typography>
              {periods.map((period) => (
                <Card
                  key={period.id}
                  sx={{
                    mb: 1,
                    cursor: 'pointer',
                    bgcolor: selectedPeriod?.id === period.id ? 'action.selected' : 'background.paper'
                  }}
                  onClick={() => setSelectedPeriod(period)}
                >
                  <CardContent sx={{ py: 1 }}>
                    <Typography variant="subtitle2">{period.period_name}</Typography>
                    <Typography variant="caption" color="text.secondary">
                      {new Date(period.start_date).toLocaleDateString()} - {new Date(period.end_date).toLocaleDateString()}
                    </Typography>
                    <Box sx={{ mt: 0.5 }}>
                      <Chip label={period.status} size="small" color={getStatusColor(period.status)} />
                    </Box>
                  </CardContent>
                </Card>
              ))}
            </CardContent>
          </Card>
        </Grid>

        {/* Main Content */}
        <Grid item xs={12} md={9}>
          {selectedPeriod ? (
            <Card>
              <CardContent>
                <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
                  <Box>
                    <Typography variant="h6">{selectedPeriod.period_name}</Typography>
                    <Typography variant="body2" color="text.secondary">
                      {new Date(selectedPeriod.start_date).toLocaleDateString()} - {new Date(selectedPeriod.end_date).toLocaleDateString()}
                    </Typography>
                  </Box>
                  <Box>
                    {selectedPeriod.status === 'draft' && (
                      <Button
                        variant="contained"
                        startIcon={<CalculateIcon />}
                        onClick={handleProcessPayroll}
                        disabled={loading}
                      >
                        Process Payroll
                      </Button>
                    )}
                    <IconButton onClick={loadPayrollRecords} disabled={loading}>
                      <RefreshIcon />
                    </IconButton>
                  </Box>
                </Box>

                {/* Summary Cards */}
                <Grid container spacing={2} sx={{ mb: 3 }}>
                  <Grid item xs={12} sm={3}>
                    <Card variant="outlined">
                      <CardContent>
                        <Typography variant="caption" color="text.secondary">
                          Total Employees
                        </Typography>
                        <Typography variant="h6">
                          {selectedPeriod.total_employees}
                        </Typography>
                      </CardContent>
                    </Card>
                  </Grid>
                  <Grid item xs={12} sm={3}>
                    <Card variant="outlined">
                      <CardContent>
                        <Typography variant="caption" color="text.secondary">
                          Gross Salary
                        </Typography>
                        <Typography variant="h6">
                          {formatCurrency(selectedPeriod.total_gross_salary)}
                        </Typography>
                      </CardContent>
                    </Card>
                  </Grid>
                  <Grid item xs={12} sm={3}>
                    <Card variant="outlined">
                      <CardContent>
                        <Typography variant="caption" color="text.secondary">
                          Total Deductions
                        </Typography>
                        <Typography variant="h6">
                          {formatCurrency(selectedPeriod.total_deductions)}
                        </Typography>
                      </CardContent>
                    </Card>
                  </Grid>
                  <Grid item xs={12} sm={3}>
                    <Card variant="outlined">
                      <CardContent>
                        <Typography variant="caption" color="text.secondary">
                          Net Salary
                        </Typography>
                        <Typography variant="h6">
                          {formatCurrency(selectedPeriod.total_net_salary)}
                        </Typography>
                      </CardContent>
                    </Card>
                  </Grid>
                </Grid>

                {/* Payroll Records Table */}
                <TableContainer component={Paper} variant="outlined">
                  <Table size="small">
                    <TableHead>
                      <TableRow>
                        <TableCell>Employee</TableCell>
                        <TableCell>Department</TableCell>
                        <TableCell align="right">Gross Salary</TableCell>
                        <TableCell align="right">Deductions</TableCell>
                        <TableCell align="right">Net Salary</TableCell>
                        <TableCell>Status</TableCell>
                        <TableCell align="center">Actions</TableCell>
                      </TableRow>
                    </TableHead>
                    <TableBody>
                      {loading ? (
                        <TableRow>
                          <TableCell colSpan={7} align="center">
                            <CircularProgress size={24} />
                          </TableCell>
                        </TableRow>
                      ) : payrollRecords.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={7} align="center">
                            No payroll records found
                          </TableCell>
                        </TableRow>
                      ) : (
                        payrollRecords.map((record: any) => (
                          <TableRow key={record.id}>
                            <TableCell>
                              <Typography variant="body2">
                                {record.employee.first_name} {record.employee.last_name}
                              </Typography>
                              <Typography variant="caption" color="text.secondary">
                                {record.employee.employee_code}
                              </Typography>
                            </TableCell>
                            <TableCell>
                              {record.employee.department?.name || '-'}
                            </TableCell>
                            <TableCell align="right">
                              {formatCurrency(record.gross_salary)}
                            </TableCell>
                            <TableCell align="right">
                              {formatCurrency(record.total_deductions)}
                            </TableCell>
                            <TableCell align="right">
                              <Typography variant="body2" fontWeight="bold">
                                {formatCurrency(record.net_salary)}
                              </Typography>
                            </TableCell>
                            <TableCell>
                              <Chip
                                label={record.status}
                                size="small"
                                color={getStatusColor(record.status)}
                              />
                            </TableCell>
                            <TableCell align="center">
                              <IconButton size="small" title="View Payslip">
                                <ViewIcon fontSize="small" />
                              </IconButton>
                              {record.status === 'calculated' && (
                                <IconButton
                                  size="small"
                                  title="Approve"
                                  onClick={() => handleApproveRecord(record.id)}
                                >
                                  <ApproveIcon fontSize="small" />
                                </IconButton>
                              )}
                              {record.status === 'approved' && (
                                <IconButton size="small" title="Mark as Paid">
                                  <PaymentIcon fontSize="small" />
                                </IconButton>
                              )}
                              <IconButton size="small" title="Download Payslip">
                                <DownloadIcon fontSize="small" />
                              </IconButton>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </TableContainer>
              </CardContent>
            </Card>
          ) : (
            <Card>
              <CardContent>
                <Typography variant="body1" color="text.secondary" align="center">
                  Select a payroll period to view details
                </Typography>
              </CardContent>
            </Card>
          )}
        </Grid>
      </Grid>

      {/* Create Period Dialog */}
      <Dialog open={periodDialogOpen} onClose={() => setPeriodDialogOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Create Payroll Period</DialogTitle>
        <DialogContent>
          <Grid container spacing={2} sx={{ mt: 1 }}>
            <Grid item xs={12}>
              <TextField
                fullWidth
                label="Period Name"
                value={newPeriod.period_name}
                onChange={(e) => setNewPeriod({ ...newPeriod, period_name: e.target.value })}
                placeholder="e.g., January 2024"
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                select
                label="Period Type"
                value={newPeriod.period_type}
                onChange={(e) => setNewPeriod({ ...newPeriod, period_type: e.target.value as any })}
              >
                <MenuItem value="monthly">Monthly</MenuItem>
                <MenuItem value="bi_weekly">Bi-Weekly</MenuItem>
                <MenuItem value="weekly">Weekly</MenuItem>
                <MenuItem value="quarterly">Quarterly</MenuItem>
              </TextField>
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                type="date"
                label="Start Date"
                value={newPeriod.start_date}
                onChange={(e) => setNewPeriod({ ...newPeriod, start_date: e.target.value })}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12} sm={6}>
              <TextField
                fullWidth
                type="date"
                label="End Date"
                value={newPeriod.end_date}
                onChange={(e) => setNewPeriod({ ...newPeriod, end_date: e.target.value })}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12}>
              <TextField
                fullWidth
                type="date"
                label="Payment Date"
                value={newPeriod.payment_date}
                onChange={(e) => setNewPeriod({ ...newPeriod, payment_date: e.target.value })}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setPeriodDialogOpen(false)}>Cancel</Button>
          <Button
            variant="contained"
            onClick={handleCreatePeriod}
            disabled={loading || !newPeriod.period_name || !newPeriod.start_date || !newPeriod.end_date}
          >
            Create Period
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
