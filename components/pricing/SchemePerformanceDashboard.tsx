// @ts-nocheck
'use client';

/**
 * Scheme Performance Dashboard Component
 * 
 * Displays scheme performance metrics with charts and analytics
 * Shows: scheme-wise sales, customer usage, profitability impact
 * 
 * Requirements: 1.10
 */

import { useState, useEffect } from 'react';
import {
  Box,
  Card,
  CardContent,
  Typography,
  Grid,
  CircularProgress,
  Alert,
  Chip,
  LinearProgress,
  Tabs,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
} from '@mui/material';
import {
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  People as PeopleIcon,
  Receipt as ReceiptIcon,
  AttachMoney as MoneyIcon,
  Warning as WarningIcon,
} from '@mui/icons-material';

interface SchemePerformanceDashboardProps {
  schemeId: string;
  companyId: string;
  periodStart?: string;
  periodEnd?: string;
}

interface PerformanceData {
  scheme_id: string;
  scheme_code: string;
  scheme_name: string;
  scheme_type: string;
  total_discount_given: number;
  total_revenue: number;
  total_transactions: number;
  unique_customers: number;
  budget_limit?: number;
  budget_used: number;
  budget_utilization_percentage: number;
  roi_percentage: number;
  average_discount_per_transaction: number;
}

interface ProfitabilityData {
  gross_revenue: number;
  discount_amount: number;
  net_revenue: number;
  gross_margin: number;
  gross_margin_percentage: number;
  is_profitable: boolean;
  recommendations: string[];
}

export default function SchemePerformanceDashboard({
  schemeId,
  companyId,
  periodStart,
  periodEnd,
}: SchemePerformanceDashboardProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [performance, setPerformance] = useState<PerformanceData | null>(null);
  const [profitability, setProfitability] = useState<ProfitabilityData | null>(null);
  const [activeTab, setActiveTab] = useState(0);

  // Default to last 30 days if not specified
  const defaultPeriodEnd = periodEnd || new Date().toISOString().split('T')[0];
  const defaultPeriodStart = periodStart || new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

  useEffect(() => {
    fetchPerformanceData();
  }, [schemeId, defaultPeriodStart, defaultPeriodEnd]);

  const fetchPerformanceData = async () => {
    setLoading(true);
    setError(null);

    try {
      // Fetch performance report
      const perfResponse = await fetch(
        `/api/schemes/performance?scheme_id=${schemeId}&company_id=${companyId}&period_start=${defaultPeriodStart}&period_end=${defaultPeriodEnd}`
      );
      
      if (!perfResponse.ok) throw new Error('Failed to fetch performance data');
      const perfData = await perfResponse.json();
      setPerformance(perfData);

      // Fetch profitability report
      const profResponse = await fetch(
        `/api/schemes/profitability?scheme_id=${schemeId}&company_id=${companyId}&period_start=${defaultPeriodStart}&period_end=${defaultPeriodEnd}`
      );
      
      if (profResponse.ok) {
        const profData = await profResponse.json();
        setProfitability(profData);
      }
    } catch (err: any) {
      setError(err.message || 'Failed to load performance data');
    } finally {
      setLoading(false);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(amount);
  };

  const formatPercentage = (value: number) => {
    return `${value.toFixed(2)}%`;
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 400 }}>
        <CircularProgress />
      </Box>
    );
  }

  if (error) {
    return (
      <Alert severity="error" sx={{ mb: 2 }}>
        {error}
      </Alert>
    );
  }

  if (!performance) {
    return (
      <Alert severity="info">
        No performance data available for this scheme
      </Alert>
    );
  }

  return (
    <Box>
      {/* Header */}
      <Box sx={{ mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          {performance.scheme_name} ({performance.scheme_code})
        </Typography>
        <Typography variant="body2" color="text.secondary">
          Performance from {defaultPeriodStart} to {defaultPeriodEnd}
        </Typography>
      </Box>

      {/* Key Metrics Cards */}
      <Grid container spacing={2} sx={{ mb: 3 }}>
        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <MoneyIcon color="primary" sx={{ mr: 1 }} />
                <Typography variant="body2" color="text.secondary">
                  Total Revenue
                </Typography>
              </Box>
              <Typography variant="h5">
                {formatCurrency(performance.total_revenue)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Discount: {formatCurrency(performance.total_discount_given)}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <ReceiptIcon color="primary" sx={{ mr: 1 }} />
                <Typography variant="body2" color="text.secondary">
                  Transactions
                </Typography>
              </Box>
              <Typography variant="h5">
                {performance.total_transactions}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Avg: {formatCurrency(performance.average_discount_per_transaction)}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                <PeopleIcon color="primary" sx={{ mr: 1 }} />
                <Typography variant="body2" color="text.secondary">
                  Unique Customers
                </Typography>
              </Box>
              <Typography variant="h5">
                {performance.unique_customers}
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        <Grid item xs={12} sm={6} md={3}>
          <Card>
            <CardContent>
              <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
                {performance.roi_percentage >= 0 ? (
                  <TrendingUpIcon color="success" sx={{ mr: 1 }} />
                ) : (
                  <TrendingDownIcon color="error" sx={{ mr: 1 }} />
                )}
                <Typography variant="body2" color="text.secondary">
                  ROI
                </Typography>
              </Box>
              <Typography 
                variant="h5"
                color={performance.roi_percentage >= 0 ? 'success.main' : 'error.main'}
              >
                {formatPercentage(performance.roi_percentage)}
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Budget Utilization */}
      {performance.budget_limit && (
        <Card sx={{ mb: 3 }}>
          <CardContent>
            <Typography variant="subtitle2" gutterBottom>
              Budget Utilization
            </Typography>
            <Box sx={{ display: 'flex', alignItems: 'center', mb: 1 }}>
              <Box sx={{ flexGrow: 1, mr: 2 }}>
                <LinearProgress
                  variant="determinate"
                  value={Math.min(performance.budget_utilization_percentage, 100)}
                  color={
                    performance.budget_utilization_percentage > 90
                      ? 'error'
                      : performance.budget_utilization_percentage > 70
                      ? 'warning'
                      : 'primary'
                  }
                  sx={{ height: 10, borderRadius: 5 }}
                />
              </Box>
              <Typography variant="body2" color="text.secondary">
                {formatPercentage(performance.budget_utilization_percentage)}
              </Typography>
            </Box>
            <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
              <Typography variant="caption" color="text.secondary">
                Used: {formatCurrency(performance.budget_used)}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                Limit: {formatCurrency(performance.budget_limit)}
              </Typography>
            </Box>
          </CardContent>
        </Card>
      )}

      {/* Tabs for detailed views */}
      <Card>
        <Tabs value={activeTab} onChange={(_, v) => setActiveTab(v)}>
          <Tab label="Overview" />
          <Tab label="Profitability" />
          <Tab label="Recommendations" />
        </Tabs>

        <CardContent>
          {/* Overview Tab */}
          {activeTab === 0 && (
            <TableContainer>
              <Table size="small">
                <TableBody>
                  <TableRow>
                    <TableCell><strong>Scheme Type</strong></TableCell>
                    <TableCell>
                      <Chip label={performance.scheme_type} size="small" />
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell><strong>Status</strong></TableCell>
                    <TableCell>
                      <Chip
                        label={performance.is_active ? 'Active' : 'Inactive'}
                        color={performance.is_active ? 'success' : 'default'}
                        size="small"
                      />
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell><strong>Period</strong></TableCell>
                    <TableCell>
                      {performance.start_date} to {performance.end_date}
                    </TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell><strong>Total Discount Given</strong></TableCell>
                    <TableCell>{formatCurrency(performance.total_discount_given)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell><strong>Total Revenue</strong></TableCell>
                    <TableCell>{formatCurrency(performance.total_revenue)}</TableCell>
                  </TableRow>
                  <TableRow>
                    <TableCell><strong>Net Revenue</strong></TableCell>
                    <TableCell>
                      {formatCurrency(performance.total_revenue - performance.total_discount_given)}
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </TableContainer>
          )}

          {/* Profitability Tab */}
          {activeTab === 1 && profitability && (
            <Box>
              <Grid container spacing={2}>
                <Grid item xs={12} md={6}>
                  <Typography variant="subtitle2" gutterBottom>
                    Revenue Analysis
                  </Typography>
                  <TableContainer component={Paper} variant="outlined">
                    <Table size="small">
                      <TableBody>
                        <TableRow>
                          <TableCell>Gross Revenue</TableCell>
                          <TableCell align="right">
                            {formatCurrency(profitability.gross_revenue)}
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell>Discount Amount</TableCell>
                          <TableCell align="right" sx={{ color: 'error.main' }}>
                            -{formatCurrency(profitability.discount_amount)}
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell><strong>Net Revenue</strong></TableCell>
                          <TableCell align="right">
                            <strong>{formatCurrency(profitability.net_revenue)}</strong>
                          </TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Grid>

                <Grid item xs={12} md={6}>
                  <Typography variant="subtitle2" gutterBottom>
                    Margin Analysis
                  </Typography>
                  <TableContainer component={Paper} variant="outlined">
                    <Table size="small">
                      <TableBody>
                        <TableRow>
                          <TableCell>Gross Margin</TableCell>
                          <TableCell align="right">
                            {formatCurrency(profitability.gross_margin)}
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell>Margin %</TableCell>
                          <TableCell align="right">
                            {formatPercentage(profitability.gross_margin_percentage)}
                          </TableCell>
                        </TableRow>
                        <TableRow>
                          <TableCell><strong>Profitable</strong></TableCell>
                          <TableCell align="right">
                            <Chip
                              label={profitability.is_profitable ? 'Yes' : 'No'}
                              color={profitability.is_profitable ? 'success' : 'error'}
                              size="small"
                            />
                          </TableCell>
                        </TableRow>
                      </TableBody>
                    </Table>
                  </TableContainer>
                </Grid>
              </Grid>
            </Box>
          )}

          {/* Recommendations Tab */}
          {activeTab === 2 && profitability && (
            <Box>
              {profitability.recommendations.length > 0 ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                  {profitability.recommendations.map((rec, index) => (
                    <Alert
                      key={index}
                      severity={rec.startsWith('⚠️') ? 'warning' : 'success'}
                      icon={rec.startsWith('⚠️') ? <WarningIcon /> : <TrendingUpIcon />}
                    >
                      {rec}
                    </Alert>
                  ))}
                </Box>
              ) : (
                <Alert severity="info">
                  No specific recommendations at this time. Scheme is performing as expected.
                </Alert>
              )}
            </Box>
          )}
        </CardContent>
      </Card>
    </Box>
  );
}
