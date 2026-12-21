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
  Alert,
  AlertTitle,
  Grid,
  TextField,
  MenuItem,
  Tabs,
  Tab,
  List,
  ListItem,
  ListItemText,
  Divider,
  CircularProgress,
} from '@mui/material';
import {
  Lock as LockIcon,
  LockOpen as LockOpenIcon,
  Add as AddIcon,
  Refresh as RefreshIcon,
  CheckCircle as CheckCircleIcon,
  Warning as WarningIcon,
  Error as ErrorIcon,
  Info as InfoIcon,
} from '@mui/icons-material';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';
import { periodClosingService, type FiscalPeriod, type ClosingValidation, type PeriodSummary } from '@/lib/services/period-closing';
import { toast } from 'react-hot-toast';

export default function PeriodClosingPage() {
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [periods, setPeriods] = useState<FiscalPeriod[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [selectedPeriodType, setSelectedPeriodType] = useState<'monthly' | 'quarterly' | 'yearly'>('monthly');
  const [tabValue, setTabValue] = useState(0);
  
  // Dialog states
  const [generateDialogOpen, setGenerateDialogOpen] = useState(false);
  const [closeDialogOpen, setCloseDialogOpen] = useState(false);
  const [selectedPeriod, setSelectedPeriod] = useState<FiscalPeriod | null>(null);
  const [validation, setValidation] = useState<ClosingValidation | null>(null);
  const [periodSummary, setPeriodSummary] = useState<PeriodSummary | null>(null);
  const [validating, setValidating] = useState(false);

  const companyId = sellerId;

  useEffect(() => {
    if (companyId) {
      loadPeriods();
    }
  }, [companyId, selectedYear, selectedPeriodType]);

  const loadPeriods = async () => {
    if (!companyId) return;

    setLoading(true);
    try {
      const { data, error } = await periodClosingService.getFiscalPeriods(companyId, {
        year: selectedYear,
        period_type: selectedPeriodType,
      });

      if (error) throw error;
      setPeriods(data || []);
    } catch (error) {
      console.error('Error loading periods:', error);
      toast.error('Failed to load fiscal periods');
    } finally {
      setLoading(false);
    }
  };

  const handleGenerateFiscalYear = async () => {
    if (!companyId) return;

    try {
      const { data, error } = await periodClosingService.generateFiscalYear(
        companyId,
        selectedYear,
        '04-01' // April 1st start (Indian fiscal year)
      );

      if (error) throw error;

      toast.success(`Generated fiscal year ${selectedYear}`);
      setGenerateDialogOpen(false);
      loadPeriods();
    } catch (error: any) {
      console.error('Error generating fiscal year:', error);
      toast.error(error.message || 'Failed to generate fiscal year');
    }
  };

  const handleOpenCloseDialog = async (period: FiscalPeriod) => {
    setSelectedPeriod(period);
    setValidating(true);
    setCloseDialogOpen(true);

    try {
      // Validate period
      const { data: validationData, error: validationError } = 
        await periodClosingService.validatePeriodClosing(period.id);

      if (validationError) throw validationError;
      setValidation(validationData);

      // Get period summary
      const { data: summaryData, error: summaryError } = 
        await periodClosingService.getPeriodSummary(period.id);

      if (summaryError) throw summaryError;
      setPeriodSummary(summaryData);
    } catch (error) {
      console.error('Error validating period:', error);
      toast.error('Failed to validate period');
    } finally {
      setValidating(false);
    }
  };

  const handleClosePeriod = async (force: boolean = false) => {
    if (!selectedPeriod || !user) return;

    try {
      const { success, error } = await periodClosingService.closePeriod(
        selectedPeriod.id,
        user.id,
        force
      );

      if (error) throw error;

      if (success) {
        toast.success('Period closed successfully');
        setCloseDialogOpen(false);
        loadPeriods();
      }
    } catch (error: any) {
      console.error('Error closing period:', error);
      toast.error(error.message || 'Failed to close period');
    }
  };

  const handleReopenPeriod = async (period: FiscalPeriod) => {
    if (!window.confirm(`Are you sure you want to reopen ${period.period_name}?`)) {
      return;
    }

    try {
      const { success, error } = await periodClosingService.reopenPeriod(period.id);

      if (error) throw error;

      if (success) {
        toast.success('Period reopened successfully');
        loadPeriods();
      }
    } catch (error: any) {
      console.error('Error reopening period:', error);
      toast.error(error.message || 'Failed to reopen period');
    }
  };

  const handleLockPeriod = async (period: FiscalPeriod) => {
    if (!window.confirm(
      `Are you sure you want to permanently lock ${period.period_name}? This action cannot be undone.`
    )) {
      return;
    }

    try {
      const { success, error } = await periodClosingService.lockPeriod(period.id);

      if (error) throw error;

      if (success) {
        toast.success('Period locked successfully');
        loadPeriods();
      }
    } catch (error: any) {
      console.error('Error locking period:', error);
      toast.error(error.message || 'Failed to lock period');
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'open':
        return 'success';
      case 'closed':
        return 'warning';
      case 'locked':
        return 'error';
      default:
        return 'default';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'open':
        return <LockOpenIcon fontSize="small" />;
      case 'closed':
        return <CheckCircleIcon fontSize="small" />;
      case 'locked':
        return <LockIcon fontSize="small" />;
      default:
        return undefined;
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2,
    }).format(amount);
  };

  return (
    <Box sx={{ p: 3 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4">Period Closing</Typography>
        <Box sx={{ display: 'flex', gap: 2 }}>
          <Button
            variant="outlined"
            startIcon={<RefreshIcon />}
            onClick={loadPeriods}
          >
            Refresh
          </Button>
          <Button
            variant="contained"
            startIcon={<AddIcon />}
            onClick={() => setGenerateDialogOpen(true)}
          >
            Generate Fiscal Year
          </Button>
        </Box>
      </Box>

      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} md={4}>
              <TextField
                select
                fullWidth
                label="Fiscal Year"
                value={selectedYear}
                onChange={(e) => setSelectedYear(Number(e.target.value))}
              >
                {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 2 + i).map((year) => (
                  <MenuItem key={year} value={year}>
                    FY {year}
                  </MenuItem>
                ))}
              </TextField>
            </Grid>
            <Grid item xs={12} md={8}>
              <Tabs value={tabValue} onChange={(_, v) => setTabValue(v)}>
                <Tab 
                  label="Monthly" 
                  onClick={() => setSelectedPeriodType('monthly')}
                />
                <Tab 
                  label="Quarterly" 
                  onClick={() => setSelectedPeriodType('quarterly')}
                />
                <Tab 
                  label="Yearly" 
                  onClick={() => setSelectedPeriodType('yearly')}
                />
              </Tabs>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {loading ? (
        <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
          <CircularProgress />
        </Box>
      ) : periods.length === 0 ? (
        <Alert severity="info">
          <AlertTitle>No Periods Found</AlertTitle>
          Generate fiscal periods for {selectedYear} to get started.
        </Alert>
      ) : (
        <TableContainer component={Paper}>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Period</TableCell>
                <TableCell>Start Date</TableCell>
                <TableCell>End Date</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Closed By</TableCell>
                <TableCell>Closed At</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {periods.map((period) => (
                <TableRow key={period.id}>
                  <TableCell>
                    <Typography variant="body2" fontWeight="medium">
                      {period.period_name}
                    </Typography>
                  </TableCell>
                  <TableCell>
                    {new Date(period.start_date).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    {new Date(period.end_date).toLocaleDateString()}
                  </TableCell>
                  <TableCell>
                    <Chip
                      icon={getStatusIcon(period.status)}
                      label={period.status.toUpperCase()}
                      color={getStatusColor(period.status)}
                      size="small"
                    />
                  </TableCell>
                  <TableCell>
                    {period.closed_by ? 'User' : '-'}
                  </TableCell>
                  <TableCell>
                    {period.closed_at
                      ? new Date(period.closed_at).toLocaleString()
                      : '-'}
                  </TableCell>
                  <TableCell align="right">
                    {period.status === 'open' && (
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => handleOpenCloseDialog(period)}
                      >
                        Close Period
                      </Button>
                    )}
                    {period.status === 'closed' && (
                      <>
                        <Button
                          size="small"
                          variant="outlined"
                          onClick={() => handleReopenPeriod(period)}
                          sx={{ mr: 1 }}
                        >
                          Reopen
                        </Button>
                        <IconButton
                          size="small"
                          color="error"
                          onClick={() => handleLockPeriod(period)}
                          title="Lock Period"
                        >
                          <LockIcon fontSize="small" />
                        </IconButton>
                      </>
                    )}
                    {period.status === 'locked' && (
                      <Chip label="Locked" size="small" color="error" />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      {/* Generate Fiscal Year Dialog */}
      <Dialog open={generateDialogOpen} onClose={() => setGenerateDialogOpen(false)}>
        <DialogTitle>Generate Fiscal Year</DialogTitle>
        <DialogContent>
          <Alert severity="info" sx={{ mb: 2 }}>
            This will create monthly, quarterly, and yearly periods for FY {selectedYear}.
          </Alert>
          <Typography variant="body2" color="text.secondary">
            Fiscal year will start from April 1, {selectedYear} and end on March 31, {selectedYear + 1}.
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setGenerateDialogOpen(false)}>Cancel</Button>
          <Button onClick={handleGenerateFiscalYear} variant="contained">
            Generate
          </Button>
        </DialogActions>
      </Dialog>

      {/* Close Period Dialog */}
      <Dialog 
        open={closeDialogOpen} 
        onClose={() => setCloseDialogOpen(false)}
        maxWidth="md"
        fullWidth
      >
        <DialogTitle>
          Close Period: {selectedPeriod?.period_name}
        </DialogTitle>
        <DialogContent>
          {validating ? (
            <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
              <CircularProgress />
            </Box>
          ) : (
            <>
              {/* Period Summary */}
              {periodSummary && (
                <Card sx={{ mb: 2 }}>
                  <CardContent>
                    <Typography variant="h6" gutterBottom>
                      Period Summary
                    </Typography>
                    <Grid container spacing={2}>
                      <Grid item xs={6}>
                        <Typography variant="body2" color="text.secondary">
                          Total Revenue
                        </Typography>
                        <Typography variant="h6" color="success.main">
                          {formatCurrency(periodSummary.total_revenue)}
                        </Typography>
                      </Grid>
                      <Grid item xs={6}>
                        <Typography variant="body2" color="text.secondary">
                          Total Expenses
                        </Typography>
                        <Typography variant="h6" color="error.main">
                          {formatCurrency(periodSummary.total_expenses)}
                        </Typography>
                      </Grid>
                      <Grid item xs={12}>
                        <Divider sx={{ my: 1 }} />
                      </Grid>
                      <Grid item xs={6}>
                        <Typography variant="body2" color="text.secondary">
                          Net Income
                        </Typography>
                        <Typography variant="h6">
                          {formatCurrency(periodSummary.net_income)}
                        </Typography>
                      </Grid>
                      <Grid item xs={6}>
                        <Typography variant="body2" color="text.secondary">
                          Total Assets
                        </Typography>
                        <Typography variant="h6">
                          {formatCurrency(periodSummary.total_assets)}
                        </Typography>
                      </Grid>
                    </Grid>
                  </CardContent>
                </Card>
              )}

              {/* Validation Results */}
              {validation && (
                <>
                  {validation.errors.length > 0 && (
                    <Alert severity="error" sx={{ mb: 2 }} icon={<ErrorIcon />}>
                      <AlertTitle>Validation Errors</AlertTitle>
                      <List dense>
                        {validation.errors.map((error, index) => (
                          <ListItem key={index}>
                            <ListItemText primary={error} />
                          </ListItem>
                        ))}
                      </List>
                    </Alert>
                  )}

                  {validation.warnings.length > 0 && (
                    <Alert severity="warning" sx={{ mb: 2 }} icon={<WarningIcon />}>
                      <AlertTitle>Warnings</AlertTitle>
                      <List dense>
                        {validation.warnings.map((warning, index) => (
                          <ListItem key={index}>
                            <ListItemText primary={warning} />
                          </ListItem>
                        ))}
                      </List>
                    </Alert>
                  )}

                  {validation.is_valid && validation.warnings.length === 0 && (
                    <Alert severity="success" icon={<CheckCircleIcon />}>
                      Period is ready to be closed. All validations passed.
                    </Alert>
                  )}
                </>
              )}
            </>
          )}
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setCloseDialogOpen(false)}>Cancel</Button>
          {validation && !validation.is_valid && (
            <Button
              onClick={() => handleClosePeriod(true)}
              variant="outlined"
              color="warning"
            >
              Force Close
            </Button>
          )}
          <Button
            onClick={() => handleClosePeriod(false)}
            variant="contained"
            disabled={validation ? !validation.is_valid : true}
          >
            Close Period
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
}
