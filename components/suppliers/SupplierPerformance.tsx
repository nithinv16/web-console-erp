'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Paper,
  Typography,
  Grid,
  Card,
  CardContent,
  CircularProgress,
  Alert,
  Select,
  MenuItem,
  FormControl,
  InputLabel,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
  LinearProgress,
} from '@mui/material';
import {
  TrendingUp as TrendingUpIcon,
  TrendingDown as TrendingDownIcon,
  CheckCircle as CheckIcon,
  Warning as WarningIcon,
  Star as StarIcon,
} from '@mui/icons-material';
import { supplierService, SupplierPerformanceData } from '@/lib/services/supplier';
import { Supplier } from '@/types/erp';
import { formatCurrency, formatNumber } from '@/lib/utils/formatting';

interface SupplierPerformanceProps {
  supplierId: string;
  companyId: string;
}

export default function SupplierPerformance({ supplierId, companyId }: SupplierPerformanceProps) {
  const [supplier, setSupplier] = useState<Supplier | null>(null);
  const [performance, setPerformance] = useState<SupplierPerformanceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [periodMonths, setPeriodMonths] = useState(12);

  useEffect(() => {
    loadData();
  }, [supplierId, periodMonths]);

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [supplierData, performanceData] = await Promise.all([
        supplierService.getSupplierById(supplierId),
        supplierService.getSupplierPerformance(supplierId, periodMonths),
      ]);

      setSupplier(supplierData);
      setPerformance(performanceData);
    } catch (err) {
      console.error('Error loading supplier performance:', err);
      setError('Failed to load supplier performance data');
    } finally {
      setLoading(false);
    }
  };

  const getPerformanceColor = (value: number, threshold: number = 80): 'success' | 'warning' | 'error' => {
    if (value >= threshold) return 'success';
    if (value >= threshold * 0.7) return 'warning';
    return 'error';
  };

  const getRatingStars = (rating: number) => {
    return Array.from({ length: 5 }, (_, i) => (
      <StarIcon
        key={i}
        sx={{
          color: i < rating ? '#FFD700' : '#E0E0E0',
          fontSize: 20,
        }}
      />
    ));
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  if (error || !supplier || !performance) {
    return (
      <Alert severity="error">
        {error || 'Failed to load supplier performance data'}
      </Alert>
    );
  }

  return (
    <Box>
      {/* Header */}
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Box>
          <Typography variant="h5" gutterBottom>
            Supplier Performance Dashboard
          </Typography>
          <Typography variant="body2" color="text.secondary">
            {supplier.name} ({supplier.supplier_code})
          </Typography>
        </Box>
        <FormControl sx={{ minWidth: 200 }}>
          <InputLabel>Period</InputLabel>
          <Select
            value={periodMonths}
            label="Period"
            onChange={(e) => setPeriodMonths(Number(e.target.value))}
          >
            <MenuItem value={3}>Last 3 Months</MenuItem>
            <MenuItem value={6}>Last 6 Months</MenuItem>
            <MenuItem value={12}>Last 12 Months</MenuItem>
            <MenuItem value={24}>Last 24 Months</MenuItem>
          </Select>
        </FormControl>
      </Box>

      {/* Key Metrics Cards */}
      <Grid container spacing={3} mb={3}>
        {/* On-Time Delivery Rate */}
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent>
              <Typography color="text.secondary" gutterBottom variant="body2">
                On-Time Delivery Rate
              </Typography>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Typography variant="h4">
                  {formatNumber(performance.on_time_delivery_rate, 1)}%
                </Typography>
                {performance.on_time_delivery_rate >= 80 ? (
                  <TrendingUpIcon color="success" />
                ) : (
                  <TrendingDownIcon color="error" />
                )}
              </Box>
              <LinearProgress
                variant="determinate"
                value={Math.min(performance.on_time_delivery_rate, 100)}
                color={getPerformanceColor(performance.on_time_delivery_rate)}
                sx={{ mt: 2 }}
              />
              <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>
                {performance.on_time_deliveries} on-time / {performance.total_orders} total
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* Quality Rating */}
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent>
              <Typography color="text.secondary" gutterBottom variant="body2">
                Quality Rating
              </Typography>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Typography variant="h4">
                  {formatNumber(performance.quality_rating, 1)}
                </Typography>
                <Box display="flex">
                  {getRatingStars(Math.round(performance.quality_rating))}
                </Box>
              </Box>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 2, display: 'block' }}>
                {performance.quality_issues} quality issues reported
              </Typography>
            </CardContent>
          </Card>
        </Grid>

        {/* Average Lead Time */}
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent>
              <Typography color="text.secondary" gutterBottom variant="body2">
                Average Lead Time
              </Typography>
              <Box display="flex" alignItems="center" justifyContent="space-between">
                <Typography variant="h4">
                  {formatNumber(performance.average_lead_time, 0)}
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  days
                </Typography>
              </Box>
              <Chip
                label={performance.average_lead_time <= 7 ? 'Fast' : performance.average_lead_time <= 14 ? 'Average' : 'Slow'}
                color={performance.average_lead_time <= 7 ? 'success' : performance.average_lead_time <= 14 ? 'warning' : 'error'}
                size="small"
                sx={{ mt: 2 }}
              />
            </CardContent>
          </Card>
        </Grid>

        {/* Total Order Value */}
        <Grid item xs={12} md={3}>
          <Card>
            <CardContent>
              <Typography color="text.secondary" gutterBottom variant="body2">
                Total Order Value
              </Typography>
              <Typography variant="h4">
                {formatCurrency(performance.total_value)}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ mt: 2, display: 'block' }}>
                {performance.total_orders} orders placed
              </Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Detailed Performance Table */}
      <Paper sx={{ p: 3 }}>
        <Typography variant="h6" gutterBottom>
          Performance Details
        </Typography>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Metric</TableCell>
                <TableCell align="right">Value</TableCell>
                <TableCell align="right">Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableCell>On-Time Deliveries</TableCell>
                <TableCell align="right">{performance.on_time_deliveries}</TableCell>
                <TableCell align="right">
                  <Chip
                    icon={<CheckIcon />}
                    label="Good"
                    color="success"
                    size="small"
                  />
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Late Deliveries</TableCell>
                <TableCell align="right">{performance.late_deliveries}</TableCell>
                <TableCell align="right">
                  {performance.late_deliveries > 0 ? (
                    <Chip
                      icon={<WarningIcon />}
                      label="Needs Attention"
                      color="warning"
                      size="small"
                    />
                  ) : (
                    <Chip
                      icon={<CheckIcon />}
                      label="Excellent"
                      color="success"
                      size="small"
                    />
                  )}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Quality Issues</TableCell>
                <TableCell align="right">{performance.quality_issues}</TableCell>
                <TableCell align="right">
                  {performance.quality_issues === 0 ? (
                    <Chip
                      icon={<CheckIcon />}
                      label="Excellent"
                      color="success"
                      size="small"
                    />
                  ) : (
                    <Chip
                      icon={<WarningIcon />}
                      label="Monitor"
                      color="warning"
                      size="small"
                    />
                  )}
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Price Competitiveness</TableCell>
                <TableCell align="right">{formatNumber(performance.price_competitiveness, 1)} / 5.0</TableCell>
                <TableCell align="right">
                  <Chip
                    label={performance.price_competitiveness >= 4 ? 'Competitive' : 'Average'}
                    color={performance.price_competitiveness >= 4 ? 'success' : 'warning'}
                    size="small"
                  />
                </TableCell>
              </TableRow>
              <TableRow>
                <TableCell>Average Order Value</TableCell>
                <TableCell align="right">
                  {formatCurrency(performance.total_orders > 0 ? performance.total_value / performance.total_orders : 0)}
                </TableCell>
                <TableCell align="right">-</TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      {/* Supplier Status */}
      <Paper sx={{ p: 3, mt: 3 }}>
        <Typography variant="h6" gutterBottom>
          Supplier Information
        </Typography>
        <Grid container spacing={2}>
          <Grid item xs={12} md={6}>
            <Typography variant="body2" color="text.secondary">
              Status
            </Typography>
            <Chip
              label={supplier.status}
              color={supplier.status === 'active' ? 'success' : supplier.status === 'inactive' ? 'default' : 'error'}
              sx={{ mt: 1 }}
            />
          </Grid>
          <Grid item xs={12} md={6}>
            <Typography variant="body2" color="text.secondary">
              Payment Terms
            </Typography>
            <Typography variant="body1" sx={{ mt: 1 }}>
              {supplier.payment_terms || 'Not specified'}
            </Typography>
          </Grid>
          <Grid item xs={12} md={6}>
            <Typography variant="body2" color="text.secondary">
              Credit Limit
            </Typography>
            <Typography variant="body1" sx={{ mt: 1 }}>
              {supplier.credit_limit ? formatCurrency(supplier.credit_limit) : 'Not set'}
            </Typography>
          </Grid>
          <Grid item xs={12} md={6}>
            <Typography variant="body2" color="text.secondary">
              Overall Rating
            </Typography>
            <Box display="flex" alignItems="center" sx={{ mt: 1 }}>
              {getRatingStars(supplier.rating || 0)}
              <Typography variant="body2" sx={{ ml: 1 }}>
                ({supplier.rating || 0}/5)
              </Typography>
            </Box>
          </Grid>
        </Grid>
      </Paper>
    </Box>
  );
}
