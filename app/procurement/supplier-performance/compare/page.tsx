'use client';

import React, { Suspense, useState, useEffect } from 'react';
import {
  Container,
  Box,
  Typography,
  Paper,
  Grid,
  Card,
  CardContent,
  CircularProgress,
  Alert,
  Button,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Chip,
} from '@mui/material';
import { ArrowBack as BackIcon } from '@mui/icons-material';
import { useRouter, useSearchParams } from 'next/navigation';
import { supplierService, SupplierPerformanceData } from '@/lib/services/supplier';
import { Supplier } from '@/types/erp';
import { formatCurrency, formatNumber } from '@/lib/utils/formatting';

function SupplierComparisonPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const supplierIds = searchParams.get('ids')?.split(',') || [];

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [performance, setPerformance] = useState<Record<string, SupplierPerformanceData>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (supplierIds.length >= 2) {
      loadComparisonData();
    } else {
      setError('Please select at least 2 suppliers to compare');
      setLoading(false);
    }
  }, []);

  const loadComparisonData = async () => {
    try {
      setLoading(true);
      setError(null);

      const data = await supplierService.compareSuppliers(supplierIds);
      setSuppliers(data.suppliers);
      setPerformance(data.performance);
    } catch (err) {
      console.error('Error loading comparison data:', err);
      setError('Failed to load supplier comparison data');
    } finally {
      setLoading(false);
    }
  };

  const getBestValue = (metric: 'on_time_delivery_rate' | 'quality_rating' | 'average_lead_time' | 'price_competitiveness') => {
    if (suppliers.length === 0) return null;

    const values = suppliers.map(s => {
      const perf = performance[s.id];
      if (!perf) return null;
      return { supplierId: s.id, value: perf[metric] };
    }).filter(v => v !== null);

    if (values.length === 0) return null;

    if (metric === 'average_lead_time') {
      // Lower is better for lead time
      return values.reduce((min, curr) => 
        (curr!.value < min!.value) ? curr : min
      );
    } else {
      // Higher is better for other metrics
      return values.reduce((max, curr) => 
        (curr!.value > max!.value) ? curr : max
      );
    }
  };

  const isBestValue = (supplierId: string, metric: 'on_time_delivery_rate' | 'quality_rating' | 'average_lead_time' | 'price_competitiveness') => {
    const best = getBestValue(metric);
    return best?.supplierId === supplierId;
  };

  if (loading) {
    return (
      <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
        <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  if (error) {
    return (
      <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
        <Alert severity="error">{error}</Alert>
        <Button
          startIcon={<BackIcon />}
          onClick={() => router.back()}
          sx={{ mt: 2 }}
        >
          Back
        </Button>
      </Container>
    );
  }

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      <Box mb={3}>
        <Button
          startIcon={<BackIcon />}
          onClick={() => router.back()}
        >
          Back to Suppliers
        </Button>
      </Box>

      <Typography variant="h4" gutterBottom>
        Supplier Performance Comparison
      </Typography>
      <Typography variant="body2" color="text.secondary" gutterBottom>
        Comparing {suppliers.length} suppliers
      </Typography>

      {/* Comparison Cards */}
      <Grid container spacing={3} sx={{ mt: 2 }}>
        {suppliers.map((supplier) => {
          const perf = performance[supplier.id];
          if (!perf) return null;

          return (
            <Grid item xs={12} md={6} lg={4} key={supplier.id}>
              <Card>
                <CardContent>
                  <Typography variant="h6" gutterBottom>
                    {supplier.name}
                  </Typography>
                  <Typography variant="body2" color="text.secondary" gutterBottom>
                    {supplier.supplier_code}
                  </Typography>

                  <Box sx={{ mt: 2 }}>
                    <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                      <Typography variant="body2">On-Time Delivery</Typography>
                      <Box display="flex" alignItems="center" gap={1}>
                        <Typography variant="body1" fontWeight="bold">
                          {formatNumber(perf.on_time_delivery_rate, 1)}%
                        </Typography>
                        {isBestValue(supplier.id, 'on_time_delivery_rate') && (
                          <Chip label="Best" color="success" size="small" />
                        )}
                      </Box>
                    </Box>

                    <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                      <Typography variant="body2">Quality Rating</Typography>
                      <Box display="flex" alignItems="center" gap={1}>
                        <Typography variant="body1" fontWeight="bold">
                          {formatNumber(perf.quality_rating, 1)} / 5
                        </Typography>
                        {isBestValue(supplier.id, 'quality_rating') && (
                          <Chip label="Best" color="success" size="small" />
                        )}
                      </Box>
                    </Box>

                    <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                      <Typography variant="body2">Avg Lead Time</Typography>
                      <Box display="flex" alignItems="center" gap={1}>
                        <Typography variant="body1" fontWeight="bold">
                          {formatNumber(perf.average_lead_time, 0)} days
                        </Typography>
                        {isBestValue(supplier.id, 'average_lead_time') && (
                          <Chip label="Best" color="success" size="small" />
                        )}
                      </Box>
                    </Box>

                    <Box display="flex" justifyContent="space-between" alignItems="center" mb={1}>
                      <Typography variant="body2">Price Competitiveness</Typography>
                      <Box display="flex" alignItems="center" gap={1}>
                        <Typography variant="body1" fontWeight="bold">
                          {formatNumber(perf.price_competitiveness, 1)} / 5
                        </Typography>
                        {isBestValue(supplier.id, 'price_competitiveness') && (
                          <Chip label="Best" color="success" size="small" />
                        )}
                      </Box>
                    </Box>

                    <Box display="flex" justifyContent="space-between" alignItems="center" mt={2} pt={2} borderTop={1} borderColor="divider">
                      <Typography variant="body2">Total Orders</Typography>
                      <Typography variant="body1" fontWeight="bold">
                        {perf.total_orders}
                      </Typography>
                    </Box>

                    <Box display="flex" justifyContent="space-between" alignItems="center" mt={1}>
                      <Typography variant="body2">Total Value</Typography>
                      <Typography variant="body1" fontWeight="bold">
                        {formatCurrency(perf.total_value)}
                      </Typography>
                    </Box>
                  </Box>
                </CardContent>
              </Card>
            </Grid>
          );
        })}
      </Grid>

      {/* Detailed Comparison Table */}
      <Paper sx={{ mt: 4, p: 3 }}>
        <Typography variant="h6" gutterBottom>
          Detailed Comparison
        </Typography>
        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell>Metric</TableCell>
                {suppliers.map((supplier) => (
                  <TableCell key={supplier.id} align="right">
                    {supplier.name}
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              <TableRow>
                <TableCell>On-Time Delivery Rate</TableCell>
                {suppliers.map((supplier) => {
                  const perf = performance[supplier.id];
                  return (
                    <TableCell key={supplier.id} align="right">
                      <Box display="flex" justifyContent="flex-end" alignItems="center" gap={1}>
                        {formatNumber(perf?.on_time_delivery_rate || 0, 1)}%
                        {isBestValue(supplier.id, 'on_time_delivery_rate') && (
                          <Chip label="Best" color="success" size="small" />
                        )}
                      </Box>
                    </TableCell>
                  );
                })}
              </TableRow>
              <TableRow>
                <TableCell>Quality Rating</TableCell>
                {suppliers.map((supplier) => {
                  const perf = performance[supplier.id];
                  return (
                    <TableCell key={supplier.id} align="right">
                      <Box display="flex" justifyContent="flex-end" alignItems="center" gap={1}>
                        {formatNumber(perf?.quality_rating || 0, 1)} / 5
                        {isBestValue(supplier.id, 'quality_rating') && (
                          <Chip label="Best" color="success" size="small" />
                        )}
                      </Box>
                    </TableCell>
                  );
                })}
              </TableRow>
              <TableRow>
                <TableCell>Average Lead Time</TableCell>
                {suppliers.map((supplier) => {
                  const perf = performance[supplier.id];
                  return (
                    <TableCell key={supplier.id} align="right">
                      <Box display="flex" justifyContent="flex-end" alignItems="center" gap={1}>
                        {formatNumber(perf?.average_lead_time || 0, 0)} days
                        {isBestValue(supplier.id, 'average_lead_time') && (
                          <Chip label="Best" color="success" size="small" />
                        )}
                      </Box>
                    </TableCell>
                  );
                })}
              </TableRow>
              <TableRow>
                <TableCell>Price Competitiveness</TableCell>
                {suppliers.map((supplier) => {
                  const perf = performance[supplier.id];
                  return (
                    <TableCell key={supplier.id} align="right">
                      <Box display="flex" justifyContent="flex-end" alignItems="center" gap={1}>
                        {formatNumber(perf?.price_competitiveness || 0, 1)} / 5
                        {isBestValue(supplier.id, 'price_competitiveness') && (
                          <Chip label="Best" color="success" size="small" />
                        )}
                      </Box>
                    </TableCell>
                  );
                })}
              </TableRow>
              <TableRow>
                <TableCell>Total Orders</TableCell>
                {suppliers.map((supplier) => {
                  const perf = performance[supplier.id];
                  return (
                    <TableCell key={supplier.id} align="right">
                      {perf?.total_orders || 0}
                    </TableCell>
                  );
                })}
              </TableRow>
              <TableRow>
                <TableCell>Total Value</TableCell>
                {suppliers.map((supplier) => {
                  const perf = performance[supplier.id];
                  return (
                    <TableCell key={supplier.id} align="right">
                      {formatCurrency(perf?.total_value || 0)}
                    </TableCell>
                  );
                })}
              </TableRow>
              <TableRow>
                <TableCell>On-Time Deliveries</TableCell>
                {suppliers.map((supplier) => {
                  const perf = performance[supplier.id];
                  return (
                    <TableCell key={supplier.id} align="right">
                      {perf?.on_time_deliveries || 0}
                    </TableCell>
                  );
                })}
              </TableRow>
              <TableRow>
                <TableCell>Late Deliveries</TableCell>
                {suppliers.map((supplier) => {
                  const perf = performance[supplier.id];
                  return (
                    <TableCell key={supplier.id} align="right">
                      {perf?.late_deliveries || 0}
                    </TableCell>
                  );
                })}
              </TableRow>
              <TableRow>
                <TableCell>Quality Issues</TableCell>
                {suppliers.map((supplier) => {
                  const perf = performance[supplier.id];
                  return (
                    <TableCell key={supplier.id} align="right">
                      {perf?.quality_issues || 0}
                    </TableCell>
                  );
                })}
              </TableRow>
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
    </Container>
  );
}

/**
 * useSearchParams() forces a client-side bailout, which Next.js requires to sit
 * inside a Suspense boundary. Without it this route failed production
 * prerendering with "useSearchParams() should be wrapped in a suspense boundary".
 */
export default function SupplierComparisonPage() {
  return (
    <Suspense fallback={null}>
      <SupplierComparisonPageContent />
    </Suspense>
  );
}
