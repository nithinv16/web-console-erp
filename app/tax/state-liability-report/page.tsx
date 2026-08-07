// @ts-nocheck
'use client';

/**
 * State-wise Tax Liability Report Page
 * 
 * Displays comprehensive state-wise tax liability reports with:
 * - CGST, SGST, IGST, and cess breakdown per state
 * - Period-based filtering
 * - Monthly breakdown option
 * - Transaction-level drill-down
 * - Export to CSV
 */

import React, { useState } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  TextField,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Grid,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Chip,
  CircularProgress,
  Alert,
  Tabs,
  Tab,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  IconButton,
  Tooltip
} from '@mui/material';
import {
  Download as DownloadIcon,
  ExpandMore as ExpandMoreIcon,
  Refresh as RefreshIcon,
  Info as InfoIcon
} from '@mui/icons-material';

interface StateTaxLiability {
  state_code: string;
  state_name: string;
  cgst_amount: number;
  sgst_amount: number;
  igst_amount: number;
  cess_amount: number;
  total_tax_liability: number;
  intrastate_transaction_count: number;
  interstate_transaction_count: number;
  total_transaction_count: number;
  intrastate_taxable_amount: number;
  interstate_taxable_amount: number;
  total_taxable_amount: number;
}

interface MonthlyStateTaxLiability extends StateTaxLiability {
  month: string;
  year: number;
  month_name: string;
}

interface StateTaxLiabilityReport {
  report_date: string;
  start_date: string;
  end_date: string;
  summary: {
    total_cgst: number;
    total_sgst: number;
    total_igst: number;
    total_cess: number;
    total_tax_liability: number;
    total_taxable_amount: number;
    total_transactions: number;
    states_count: number;
  };
  state_liabilities: StateTaxLiability[];
  monthly_liabilities?: MonthlyStateTaxLiability[];
}

export default function StateTaxLiabilityReportPage() {
  // State
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');
  const [groupBy, setGroupBy] = useState<string>('state');
  const [report, setReport] = useState<StateTaxLiabilityReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState(0);

  // Set default dates (current month)
  React.useEffect(() => {
    const now = new Date();
    const firstDay = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDay = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    
    setStartDate(firstDay.toISOString().split('T')[0]);
    setEndDate(lastDay.toISOString().split('T')[0]);
  }, []);

  // Generate report
  const handleGenerateReport = async () => {
    if (!startDate || !endDate) {
      setError('Please select start and end dates');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        group_by: groupBy,
        include_transaction_details: 'false'
      });

      const response = await fetch(`/api/tax/state-liability-report?${params}`);
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || 'Failed to generate report');
      }

      const data = await response.json();
      setReport(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to generate report');
    } finally {
      setLoading(false);
    }
  };

  // Export to CSV
  const handleExportCSV = async () => {
    if (!startDate || !endDate) {
      setError('Please select start and end dates');
      return;
    }

    try {
      const params = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        group_by: groupBy,
        format: 'csv'
      });

      const response = await fetch(`/api/tax/state-liability-report?${params}`);
      
      if (!response.ok) {
        throw new Error('Failed to export report');
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `state-tax-liability-${startDate}-to-${endDate}.csv`;
      document.body.appendChild(a);
      a.click();
      window.URL.revokeObjectURL(url);
      document.body.removeChild(a);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export report');
    }
  };

  // Format currency
  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      minimumFractionDigits: 2
    }).format(amount);
  };

  // Format number
  const formatNumber = (num: number) => {
    return new Intl.NumberFormat('en-IN').format(num);
  };

  return (
    <Box sx={{ p: 3 }}>
      {/* Header */}
      <Box sx={{ mb: 3, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography variant="h4" component="h1">
          State-wise Tax Liability Report
        </Typography>
        <Tooltip title="This report shows CGST, SGST, IGST, and cess payable to each state">
          <IconButton size="small">
            <InfoIcon />
          </IconButton>
        </Tooltip>
      </Box>

      {/* Filters */}
      <Card sx={{ mb: 3 }}>
        <CardContent>
          <Grid container spacing={2} alignItems="center">
            <Grid item xs={12} sm={3}>
              <TextField
                fullWidth
                label="Start Date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12} sm={3}>
              <TextField
                fullWidth
                label="End Date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                InputLabelProps={{ shrink: true }}
              />
            </Grid>
            <Grid item xs={12} sm={3}>
              <FormControl fullWidth>
                <InputLabel>Group By</InputLabel>
                <Select
                  value={groupBy}
                  label="Group By"
                  onChange={(e) => setGroupBy(e.target.value)}
                >
                  <MenuItem value="state">State</MenuItem>
                  <MenuItem value="month">Month</MenuItem>
                  <MenuItem value="state_and_month">State & Month</MenuItem>
                </Select>
              </FormControl>
            </Grid>
            <Grid item xs={12} sm={3}>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button
                  fullWidth
                  variant="contained"
                  onClick={handleGenerateReport}
                  disabled={loading}
                  startIcon={loading ? <CircularProgress size={20} /> : <RefreshIcon />}
                >
                  {loading ? 'Generating...' : 'Generate'}
                </Button>
                {report && (
                  <Button
                    variant="outlined"
                    onClick={handleExportCSV}
                    startIcon={<DownloadIcon />}
                  >
                    CSV
                  </Button>
                )}
              </Box>
            </Grid>
          </Grid>
        </CardContent>
      </Card>

      {/* Error */}
      {error && (
        <Alert severity="error" sx={{ mb: 3 }} onClose={() => setError(null)}>
          {error}
        </Alert>
      )}

      {/* Report */}
      {report && (
        <>
          {/* Summary Cards */}
          <Grid container spacing={2} sx={{ mb: 3 }}>
            <Grid item xs={12} sm={6} md={3}>
              <Card>
                <CardContent>
                  <Typography color="textSecondary" gutterBottom>
                    Total CGST
                  </Typography>
                  <Typography variant="h5">
                    {formatCurrency(report.summary.total_cgst)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <Card>
                <CardContent>
                  <Typography color="textSecondary" gutterBottom>
                    Total SGST
                  </Typography>
                  <Typography variant="h5">
                    {formatCurrency(report.summary.total_sgst)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <Card>
                <CardContent>
                  <Typography color="textSecondary" gutterBottom>
                    Total IGST
                  </Typography>
                  <Typography variant="h5">
                    {formatCurrency(report.summary.total_igst)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
            <Grid item xs={12} sm={6} md={3}>
              <Card>
                <CardContent>
                  <Typography color="textSecondary" gutterBottom>
                    Total Tax Liability
                  </Typography>
                  <Typography variant="h5" color="primary">
                    {formatCurrency(report.summary.total_tax_liability)}
                  </Typography>
                </CardContent>
              </Card>
            </Grid>
          </Grid>

          {/* Additional Summary Info */}
          <Card sx={{ mb: 3 }}>
            <CardContent>
              <Grid container spacing={2}>
                <Grid item xs={12} sm={4}>
                  <Typography variant="body2" color="textSecondary">
                    Total Cess
                  </Typography>
                  <Typography variant="h6">
                    {formatCurrency(report.summary.total_cess)}
                  </Typography>
                </Grid>
                <Grid item xs={12} sm={4}>
                  <Typography variant="body2" color="textSecondary">
                    Total Taxable Amount
                  </Typography>
                  <Typography variant="h6">
                    {formatCurrency(report.summary.total_taxable_amount)}
                  </Typography>
                </Grid>
                <Grid item xs={12} sm={2}>
                  <Typography variant="body2" color="textSecondary">
                    Total Transactions
                  </Typography>
                  <Typography variant="h6">
                    {formatNumber(report.summary.total_transactions)}
                  </Typography>
                </Grid>
                <Grid item xs={12} sm={2}>
                  <Typography variant="body2" color="textSecondary">
                    States Covered
                  </Typography>
                  <Typography variant="h6">
                    {report.summary.states_count}
                  </Typography>
                </Grid>
              </Grid>
            </CardContent>
          </Card>

          {/* Tabs for different views */}
          <Card>
            <Tabs value={activeTab} onChange={(e, v) => setActiveTab(v)}>
              <Tab label="State-wise Breakdown" />
              {report.monthly_liabilities && <Tab label="Monthly Breakdown" />}
            </Tabs>

            {/* State-wise Breakdown */}
            {activeTab === 0 && (
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>State</TableCell>
                      <TableCell align="right">CGST</TableCell>
                      <TableCell align="right">SGST</TableCell>
                      <TableCell align="right">IGST</TableCell>
                      <TableCell align="right">Cess</TableCell>
                      <TableCell align="right">Total Tax</TableCell>
                      <TableCell align="right">Transactions</TableCell>
                      <TableCell align="right">Taxable Amount</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {report.state_liabilities.map((state) => (
                      <TableRow key={state.state_code} hover>
                        <TableCell>
                          <Box>
                            <Typography variant="body2" fontWeight="medium">
                              {state.state_name}
                            </Typography>
                            <Typography variant="caption" color="textSecondary">
                              {state.state_code}
                            </Typography>
                          </Box>
                        </TableCell>
                        <TableCell align="right">
                          {formatCurrency(state.cgst_amount)}
                        </TableCell>
                        <TableCell align="right">
                          {formatCurrency(state.sgst_amount)}
                        </TableCell>
                        <TableCell align="right">
                          {formatCurrency(state.igst_amount)}
                        </TableCell>
                        <TableCell align="right">
                          {formatCurrency(state.cess_amount)}
                        </TableCell>
                        <TableCell align="right">
                          <Typography fontWeight="medium">
                            {formatCurrency(state.total_tax_liability)}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Box>
                            <Typography variant="body2">
                              {formatNumber(state.total_transaction_count)}
                            </Typography>
                            <Typography variant="caption" color="textSecondary">
                              {state.intrastate_transaction_count} intra / {state.interstate_transaction_count} inter
                            </Typography>
                          </Box>
                        </TableCell>
                        <TableCell align="right">
                          {formatCurrency(state.total_taxable_amount)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}

            {/* Monthly Breakdown */}
            {activeTab === 1 && report.monthly_liabilities && (
              <TableContainer>
                <Table>
                  <TableHead>
                    <TableRow>
                      <TableCell>Month</TableCell>
                      <TableCell>State</TableCell>
                      <TableCell align="right">CGST</TableCell>
                      <TableCell align="right">SGST</TableCell>
                      <TableCell align="right">IGST</TableCell>
                      <TableCell align="right">Cess</TableCell>
                      <TableCell align="right">Total Tax</TableCell>
                      <TableCell align="right">Transactions</TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {report.monthly_liabilities.map((item, index) => (
                      <TableRow key={`${item.state_code}-${item.month}`} hover>
                        <TableCell>
                          <Typography variant="body2">
                            {item.month_name} {item.year}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Box>
                            <Typography variant="body2" fontWeight="medium">
                              {item.state_name}
                            </Typography>
                            <Typography variant="caption" color="textSecondary">
                              {item.state_code}
                            </Typography>
                          </Box>
                        </TableCell>
                        <TableCell align="right">
                          {formatCurrency(item.cgst_amount)}
                        </TableCell>
                        <TableCell align="right">
                          {formatCurrency(item.sgst_amount)}
                        </TableCell>
                        <TableCell align="right">
                          {formatCurrency(item.igst_amount)}
                        </TableCell>
                        <TableCell align="right">
                          {formatCurrency(item.cess_amount)}
                        </TableCell>
                        <TableCell align="right">
                          <Typography fontWeight="medium">
                            {formatCurrency(item.total_tax_liability)}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          {formatNumber(item.total_transaction_count)}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            )}
          </Card>
        </>
      )}

      {/* Empty State */}
      {!report && !loading && (
        <Card>
          <CardContent sx={{ textAlign: 'center', py: 8 }}>
            <Typography variant="h6" color="textSecondary" gutterBottom>
              No Report Generated
            </Typography>
            <Typography variant="body2" color="textSecondary" sx={{ mb: 2 }}>
              Select a date range and click Generate to view the state-wise tax liability report
            </Typography>
          </CardContent>
        </Card>
      )}
    </Box>
  );
}
