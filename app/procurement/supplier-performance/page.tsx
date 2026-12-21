'use client';

import React, { useState, useEffect } from 'react';
import {
  Box,
  Container,
  Typography,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Button,
  CircularProgress,
  Alert,
  Chip,
  IconButton,
  TextField,
  InputAdornment,
} from '@mui/material';
import {
  Visibility as ViewIcon,
  Search as SearchIcon,
  Compare as CompareIcon,
} from '@mui/icons-material';
import { useRouter } from 'next/navigation';
import { supplierService } from '@/lib/services/supplier';
import { Supplier } from '@/types/erp';
import { formatCurrency, formatNumber } from '@/lib/utils/formatting';
import { useAuth } from '@/contexts/AuthContext';
import { useSellerScope } from '@/hooks/useSellerScope';

export default function SupplierPerformancePage() {
  const router = useRouter();
  const { user } = useAuth();
  // Seller-scoped tenant: profiles has no company_id, so gating on user.company_id
  // never passed and the page spun forever.
  const { sellerId } = useSellerScope();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSuppliers, setSelectedSuppliers] = useState<string[]>([]);

  useEffect(() => {
    if (sellerId) {
      loadSuppliers();
    }
  }, [user]);

  const loadSuppliers = async () => {
    if (!sellerId) return;

    try {
      setLoading(true);
      setError(null);

      const data = await supplierService.getSuppliers(sellerId, {
        status: 'active',
      });

      setSuppliers(data);
    } catch (err) {
      console.error('Error loading suppliers:', err);
      setError('Failed to load suppliers');
    } finally {
      setLoading(false);
    }
  };

  const handleViewPerformance = (supplierId: string) => {
    router.push(`/procurement/supplier-performance/${supplierId}`);
  };

  const handleCompareSuppliers = () => {
    if (selectedSuppliers.length < 2) {
      alert('Please select at least 2 suppliers to compare');
      return;
    }
    router.push(`/procurement/supplier-performance/compare?ids=${selectedSuppliers.join(',')}`);
  };

  const toggleSupplierSelection = (supplierId: string) => {
    setSelectedSuppliers(prev =>
      prev.includes(supplierId)
        ? prev.filter(id => id !== supplierId)
        : [...prev, supplierId]
    );
  };

  const filteredSuppliers = suppliers.filter(supplier =>
    supplier.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    supplier.supplier_code.toLowerCase().includes(searchTerm.toLowerCase())
  );

  if (loading) {
    return (
      <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
        <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
          <CircularProgress />
        </Box>
      </Container>
    );
  }

  return (
    <Container maxWidth="xl" sx={{ mt: 4, mb: 4 }}>
      <Box display="flex" justifyContent="space-between" alignItems="center" mb={3}>
        <Typography variant="h4">
          Supplier Performance Tracking
        </Typography>
        <Button
          variant="contained"
          startIcon={<CompareIcon />}
          onClick={handleCompareSuppliers}
          disabled={selectedSuppliers.length < 2}
        >
          Compare Selected ({selectedSuppliers.length})
        </Button>
      </Box>

      {error && (
        <Alert severity="error" sx={{ mb: 3 }}>
          {error}
        </Alert>
      )}

      <Paper sx={{ p: 3 }}>
        <Box mb={3}>
          <TextField
            fullWidth
            placeholder="Search suppliers by name or code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon />
                </InputAdornment>
              ),
            }}
          />
        </Box>

        <TableContainer>
          <Table>
            <TableHead>
              <TableRow>
                <TableCell padding="checkbox">
                  <Typography variant="caption">Select</Typography>
                </TableCell>
                <TableCell>Supplier Code</TableCell>
                <TableCell>Supplier Name</TableCell>
                <TableCell>Status</TableCell>
                <TableCell>Rating</TableCell>
                <TableCell>Payment Terms</TableCell>
                <TableCell>Credit Limit</TableCell>
                <TableCell align="right">Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredSuppliers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} align="center">
                    <Typography variant="body2" color="text.secondary">
                      No suppliers found
                    </Typography>
                  </TableCell>
                </TableRow>
              ) : (
                filteredSuppliers.map((supplier) => (
                  <TableRow
                    key={supplier.id}
                    hover
                    selected={selectedSuppliers.includes(supplier.id)}
                  >
                    <TableCell padding="checkbox">
                      <input
                        type="checkbox"
                        checked={selectedSuppliers.includes(supplier.id)}
                        onChange={() => toggleSupplierSelection(supplier.id)}
                      />
                    </TableCell>
                    <TableCell>{supplier.supplier_code}</TableCell>
                    <TableCell>{supplier.name}</TableCell>
                    <TableCell>
                      <Chip
                        label={supplier.status}
                        color={
                          supplier.status === 'active'
                            ? 'success'
                            : supplier.status === 'inactive'
                            ? 'default'
                            : 'error'
                        }
                        size="small"
                      />
                    </TableCell>
                    <TableCell>
                      {supplier.rating ? `${formatNumber(supplier.rating, 1)} / 5.0` : 'Not rated'}
                    </TableCell>
                    <TableCell>{supplier.payment_terms || '-'}</TableCell>
                    <TableCell>
                      {supplier.credit_limit ? formatCurrency(supplier.credit_limit) : '-'}
                    </TableCell>
                    <TableCell align="right">
                      <IconButton
                        size="small"
                        onClick={() => handleViewPerformance(supplier.id)}
                        title="View Performance"
                      >
                        <ViewIcon />
                      </IconButton>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
    </Container>
  );
}
